// الحساب الذهني للطلاب: الدرجات المفتوحة يختارها المعلم لكل صف، والطالب يتدرّب على أي درجة مفتوحة ويجمع نجومها.
// الأسئلة يولّدها موقع الطالب؛ هنا نعيد حساب كل إجابة بأنفسنا ولا نثق بما يرسله الجهاز.
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
class UserError extends Error {}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

// ثوانٍ للسؤال لكل درجة (١–١٨) — مطابقة لـ src/features/mental/stages.ts
const TARGET = [4, 4, 4, 5, 5, 5, 7, 9, 7, 4, 4, 5, 5, 6, 10, 5, 10, 15]
const MAX = TARGET.length
const OPS = ['+', '-', '×', '÷', 'ضعف', 'نصف']
function compute(op: string, a: number, b: number) {
  switch (op) {
    case '+': return a + b
    case '-': return a - b
    case '×': return a * b
    case '÷': return b ? a / b : NaN
    case 'ضعف': return a * 2
    case 'نصف': return a / 2
  }
  return NaN
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    if (!jwt) throw new UserError('سجّل الدخول أولًا.')
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: u } = await db.auth.getUser(jwt)
    if (!u?.user) throw new UserError('انتهت الجلسة، سجّل الدخول من جديد.')
    const { data: acc } = await db.from('student_accounts').select('student_id').eq('user_id', u.user.id).maybeSingle()
    if (!acc) throw new UserError('هذا الحساب ليس حساب طالب.')
    const { data: st } = await db.from('students').select('id, status, class_id').eq('id', acc.student_id).single()
    if (!st || st.status !== 'active') throw new UserError('الحساب غير مفعّل.')
    const sid = st.id as number
    const b = await req.json()

    const load = async () => {
      const { data } = await db.from('mm_progress').select('stage, stars').eq('student_id', sid).maybeSingle()
      return data ?? { stage: 1, stars: {} as Record<string, number> }
    }
    // إعدادات الصف: الدرجات المفتوحة، طول الجولة، ونسبة الإتقان
    const classCfg = async () => {
      const { data } = st.class_id ? await db.from('mm_class').select('open, round_size, pass_pct').eq('class_id', st.class_id).maybeSingle() : { data: null }
      const o = ((data?.open ?? [1]) as number[]).filter((n) => n >= 1 && n <= MAX)
      return { open: o.length ? o : [1], size: Number(data?.round_size ?? 20), pass: Number(data?.pass_pct ?? 90) }
    }
    // مهام المعلمة النشطة لهذا الطالب، مع عدد الجولات المنجزة لكل مهمة منذ إنشائها
    const tasksOf = async () => {
      if (!st.class_id) return []
      const { data: ts } = await db.from('mm_tasks').select('id, stage, rounds, min_stars, student_ids, due_at, note, created_at').eq('class_id', st.class_id).eq('active', true).order('created_at')
      const mine = (ts ?? []).filter((t) => (!t.student_ids || (t.student_ids as number[]).includes(sid)) && (!t.due_at || new Date(t.due_at).getTime() > Date.now()))
      if (!mine.length) return []
      const since = mine.reduce((a, t) => (t.created_at < a ? t.created_at : a), mine[0].created_at)
      const { data: ss } = await db.from('mm_sessions').select('stage, stars, created_at').eq('student_id', sid).gte('created_at', since)
      return mine.map((t) => ({ id: t.id, stage: t.stage, rounds: t.rounds, minStars: t.min_stars, dueAt: t.due_at, note: t.note,
        done: Math.min(t.rounds, (ss ?? []).filter((x) => x.stage === t.stage && x.created_at >= t.created_at && x.stars >= t.min_stars).length) }))
    }

    if (b.action === 'get') {
      const p = await load()
      const { data: recent } = await db.from('mm_sessions').select('stage, correct, total, avg_ms, passed, stars, created_at').eq('student_id', sid).order('created_at', { ascending: false }).limit(5)
      const cfg = await classCfg()
      return json({ stage: p.stage, stars: p.stars, open: cfg.open, size: cfg.size, pass: cfg.pass, tasks: await tasksOf(), recent: recent ?? [] })
    }

    if (b.action === 'finish') {
      const p = await load()
      const stage = Math.round(Number(b.stage))
      if (!(stage >= 1 && stage <= MAX)) throw new UserError('درجة غير معروفة.')
      const cfg = await classCfg()
      if (!cfg.open.includes(stage) && !(await tasksOf()).some((t) => t.stage === stage)) throw new UserError('هذه الدرجة مقفلة، تفتحها المعلمة.')
      const qs = Array.isArray(b.qs) ? (b.qs as Record<string, unknown>[]).slice(0, 30) : []
      if (qs.length < Math.min(10, cfg.size)) throw new UserError('الجولة غير مكتملة.')
      let correct = 0, ms = 0
      for (const x of qs) {
        const op = String(x.op), a = Number(x.a), bb = Number(x.b), given = Number(x.given)
        if (!OPS.includes(op) || !Number.isFinite(a) || !Number.isFinite(bb)) continue
        if (Number.isFinite(given) && given === compute(op, a, bb)) correct++
        ms += Math.min(120_000, Math.max(300, Number(x.ms) || 120_000))
      }
      const total = qs.length, avg = Math.round(ms / total)
      const t = TARGET[stage - 1] * 1000
      const passed = correct / total >= cfg.pass / 100 && avg <= t * 2.5
      const stars = !passed ? 0 : avg <= t ? 3 : avg <= t * 1.6 ? 2 : 1
      await db.from('mm_sessions').insert({ student_id: sid, stage, correct, total, avg_ms: avg, passed, stars })
      const st2 = { ...(p.stars as Record<string, number>) }
      if (stars > (st2[String(stage)] ?? 0)) st2[String(stage)] = stars
      // stage = أعلى درجة أتقنها + ١ (للتقارير)
      const next = passed ? Math.max(p.stage, Math.min(MAX + 1, stage + 1)) : p.stage
      await db.from('mm_progress').upsert({ student_id: sid, stage: next, stars: st2, updated_at: new Date().toISOString() })
      return json({ correct, total, avgMs: avg, passed, stars, stage: next, up: passed && !((p.stars as Record<string, number>)[String(stage)] > 0) })
    }
    throw new UserError('طلب غير معروف.')
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'حدث خطأ، أعد المحاولة.'
    if (!(e instanceof UserError)) console.error(e)
    return json({ error: msg }, 400)
  }
})
