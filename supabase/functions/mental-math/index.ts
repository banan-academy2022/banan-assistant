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
    const openOf = async () => {
      if (!st.class_id) return [1]
      const { data } = await db.from('mm_class').select('open').eq('class_id', st.class_id).maybeSingle()
      const o = ((data?.open ?? [1]) as number[]).filter((n) => n >= 1 && n <= MAX)
      return o.length ? o : [1]
    }

    if (b.action === 'get') {
      const p = await load()
      const { data: recent } = await db.from('mm_sessions').select('stage, correct, total, avg_ms, passed, stars, created_at').eq('student_id', sid).order('created_at', { ascending: false }).limit(5)
      return json({ stage: p.stage, stars: p.stars, open: await openOf(), recent: recent ?? [] })
    }

    if (b.action === 'finish') {
      const p = await load()
      const stage = Math.round(Number(b.stage))
      if (!(stage >= 1 && stage <= MAX)) throw new UserError('درجة غير معروفة.')
      if (!(await openOf()).includes(stage)) throw new UserError('هذه الدرجة مقفلة، تفتحها المعلمة.')
      const qs = Array.isArray(b.qs) ? (b.qs as Record<string, unknown>[]).slice(0, 30) : []
      if (qs.length < 10) throw new UserError('الجولة غير مكتملة.')
      let correct = 0, ms = 0
      for (const x of qs) {
        const op = String(x.op), a = Number(x.a), bb = Number(x.b), given = Number(x.given)
        if (!OPS.includes(op) || !Number.isFinite(a) || !Number.isFinite(bb)) continue
        if (Number.isFinite(given) && given === compute(op, a, bb)) correct++
        ms += Math.min(120_000, Math.max(300, Number(x.ms) || 120_000))
      }
      const total = qs.length, avg = Math.round(ms / total)
      const t = TARGET[stage - 1] * 1000
      const passed = correct / total >= 0.9 && avg <= t * 2.5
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
