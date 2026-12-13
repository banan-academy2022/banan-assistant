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
// ثوانٍ للسؤال لكل نجمة [تعلّم، إتقان، طلاقة] — مطابقة لـ TIER_SECS في stages.ts
const TIER_SECS: number[][] = [[10, 6, 4], [10, 6, 4], [12, 7, 5], [12, 8, 5], [10, 6, 4], [10, 7, 5], [15, 10, 7], [20, 13, 9], [15, 10, 7],
  [10, 6, 4], [12, 7, 5], [12, 8, 5], [12, 8, 5], [12, 8, 6], [25, 16, 10], [10, 7, 5], [25, 16, 10], [40, 25, 15]]
const LEVEL_OF = [1, 1, 1, 1, 2, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 4]
const LEVELS = 4
const qSecs = (stage: number, tier: number) => { const t = TIER_SECS[stage - 1] ?? [10, 6, 4]; return tier >= 1 && tier <= 3 ? t[tier - 1] : Math.round((t[1] + t[2]) / 2) }
const stagesOf = (lv: number) => LEVEL_OF.map((l, i) => (l === lv ? i + 1 : 0)).filter(Boolean)
const starOf = (st: Record<string, number>, n: number) => Number(st[String(n)] ?? 0)
const gateReady = (st: Record<string, number>, lv: number) => stagesOf(lv).every((n) => starOf(st, n) >= 3)
// مطابق لـ openFor في stages.ts: ⭐⭐⭐ تفتح الدرجة التالية في المستوى، والعبور يفتح أول درجة في المستوى التالي
function openFor(classOpen: number[], st: Record<string, number>) {
  const s = new Set([1, ...classOpen])
  for (let lv = 1; lv <= LEVELS; lv++) {
    const ns = stagesOf(lv)
    if (lv > 1 && Number(st['g' + (lv - 1)] ?? 0) > 0) s.add(ns[0])
    for (let k = 1; k < ns.length; k++) if (s.has(ns[k - 1]) && starOf(st, ns[k - 1]) >= 3) s.add(ns[k])
  }
  return [...s].sort((a, b) => a - b)
}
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
      return json({ stage: p.stage, stars: p.stars, open: openFor(cfg.open, p.stars as Record<string, number>), size: cfg.size, pass: cfg.pass, tasks: await tasksOf(), recent: recent ?? [] })
    }

    // تصحيح جولة: كل إجابة نعيد حسابها، والإجابة بعد انتهاء وقت سؤالها (مع هامش ثانية ونصف) تُحسب خطأ
    const grade = (raw: unknown, tier: number, okStage: (n: number) => boolean, fb = 0) => {
      const qs = Array.isArray(raw) ? (raw as Record<string, unknown>[]).slice(0, 30) : []
      let correct = 0, ms = 0
      for (const x of qs) {
        const op = String(x.op), a = Number(x.a), bb = Number(x.b), given = Number(x.given), sg = x.s == null ? fb : Math.round(Number(x.s))
        const t = Math.min(120_000, Math.max(300, Number(x.ms) || 120_000))
        ms += t
        if (!OPS.includes(op) || !Number.isFinite(a) || !Number.isFinite(bb) || !okStage(sg)) continue
        if (t > qSecs(sg, tier) * 1000 + 1500) continue
        if (Number.isFinite(given) && given === compute(op, a, bb)) correct++
      }
      return { qs, correct, total: qs.length, avg: qs.length ? Math.round(ms / qs.length) : 0 }
    }

    if (b.action === 'finish') {
      const p = await load()
      const st0 = { ...(p.stars as Record<string, number>) }
      const stage = Math.round(Number(b.stage)), tier = Math.round(Number(b.tier) || 1)
      if (!(stage >= 1 && stage <= MAX)) throw new UserError('درجة غير معروفة.')
      if (!(tier >= 1 && tier <= 3)) throw new UserError('مستوى وقت غير معروف.')
      const cfg = await classCfg()
      if (!openFor(cfg.open, st0).includes(stage) && !(await tasksOf()).some((t) => t.stage === stage)) throw new UserError('هذه الدرجة مقفلة.')
      if (tier > starOf(st0, stage) + 1) throw new UserError('خذ النجمة السابقة أولًا.')
      const g = grade(b.qs, tier, (n) => n >= 1 && n <= stage, stage)
      if (g.total < Math.min(10, cfg.size)) throw new UserError('الجولة غير مكتملة.')
      const passed = g.correct / g.total >= cfg.pass / 100
      const stars = passed ? tier : 0
      await db.from('mm_sessions').insert({ student_id: sid, stage, correct: g.correct, total: g.total, avg_ms: g.avg, passed, stars })
      const st2 = { ...st0 }
      if (stars > starOf(st2, stage)) st2[String(stage)] = stars
      // stage = أعلى درجة نجح فيها + ١ (للتقارير)
      const next = passed ? Math.max(p.stage, Math.min(MAX + 1, stage + 1)) : p.stage
      await db.from('mm_progress').upsert({ student_id: sid, stage: next, stars: st2, updated_at: new Date().toISOString() })
      return json({ correct: g.correct, total: g.total, avgMs: g.avg, passed, stars, tier, stage: next, up: passed && stars > starOf(st0, stage), best: st2 })
    }

    // اختبار العبور: مخلوط من كل درجات المستوى، يُفتح بعد ⭐⭐⭐ في كل درجاته، والنجاح يفتح المستوى التالي
    if (b.action === 'gate') {
      const p = await load()
      const st0 = { ...(p.stars as Record<string, number>) }
      const lv = Math.round(Number(b.level))
      if (!(lv >= 1 && lv <= LEVELS)) throw new UserError('مستوى غير معروف.')
      if (!gateReady(st0, lv)) throw new UserError('اختبار العبور يُفتح بعد ⭐⭐⭐ في كل درجات المستوى.')
      const cfg = await classCfg()
      const g = grade(b.qs, 0, (n) => LEVEL_OF[n - 1] === lv)
      if (g.total < Math.min(10, cfg.size)) throw new UserError('الاختبار غير مكتمل.')
      const passed = g.correct / g.total >= cfg.pass / 100
      await db.from('mm_sessions').insert({ student_id: sid, stage: 100 + lv, correct: g.correct, total: g.total, avg_ms: g.avg, passed, stars: passed ? 3 : 0 })
      const st2 = { ...st0 }
      if (passed) st2['g' + lv] = 1
      await db.from('mm_progress').upsert({ student_id: sid, stage: p.stage, stars: st2, updated_at: new Date().toISOString() })
      return json({ correct: g.correct, total: g.total, avgMs: g.avg, passed, stars: passed ? 3 : 0, gate: lv, stage: p.stage, up: passed && !st0['g' + lv], best: st2 })
    }
    throw new UserError('طلب غير معروف.')
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'حدث خطأ، أعد المحاولة.'
    if (!(e instanceof UserError)) console.error(e)
    return json({ error: msg }, 400)
  }
})
