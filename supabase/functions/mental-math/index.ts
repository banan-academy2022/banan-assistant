// الحساب الذهني للطلاب: الدرجات المفتوحة يختارها المعلم لكل صف، والطالب يتدرّب على أي درجة مفتوحة ويجمع نجومها.
// الأسئلة يولّدها موقع الطالب؛ هنا نعيد حساب كل إجابة بأنفسنا ولا نثق بما يرسله الجهاز.
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
// حساب المعاينة: تفتحه الإدارة لترى صفحة الصف كما يراها طلابه. غير مفعّل، فلا يدخل القوائم ولا العلامات
const PREVIEW = /^طالب افتراضي/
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
function openFor(classOpen: number[], st: Record<string, number>, seq = false) {
  if (seq) return classOpen // وضع التسلسل: لا يفتح إلا ما فتحته الإدارة
  const s = new Set([1, ...classOpen])
  for (let lv = 1; lv <= LEVELS; lv++) {
    const ns = stagesOf(lv)
    if (lv > 1 && Number(st['g' + (lv - 1)] ?? 0) > 0) s.add(ns[0])
    for (let k = 1; k < ns.length; k++) if (s.has(ns[k - 1]) && starOf(st, ns[k - 1]) >= 3) s.add(ns[k])
  }
  return [...s].sort((a, b) => a - b)
}
const TITLES = ['الجمع ضمن ١٠', 'الطرح ضمن ١٠', 'تكوين العشرة', 'الطرح ضمن ٢٠', 'جمع العشرات وطرحها', 'منزلتان ± منزلة', 'منزلتان ± منزلة مع حمل', 'منزلتان ± منزلتان', 'المضاعفات والأنصاف',
  'الضرب ٢، ٥، ١٠', 'الضرب ٣، ٤، ٦', 'الضرب ٧، ٨، ٩', 'القسمة', 'المئات والعشرات', 'ثلاث منازل ± منزلتين', 'الضرب في ١٠ و١٠٠', 'منزلتان × منزلة', 'مسائل كلامية']
/** حدود الجدية: محاولات فاشلة بنفس الدرجة باليوم، ومحاولات اختبار العبور باليوم */
const DAY_FAILS = 3, DAY_GATE = 2
/** حسابات التدريب t01–t07: بلا حد يومي للمحاولات */
const TRAIN = /^تدريب تجريبي/

// ✖️➗ رحلة الضرب والقسمة (المستوى ٣) — مطابقة لـ src/features/mental/times.ts
const TT_ORDER = [2, 10, 5, 3, 4, 11, 9, 6, 8, 7, 12]
const TT_SIZE = [10, 15, 20, 20] // تعلّم، تدريب، مراجعة، إتقان (الحد الأدنى للأسئلة)
const TT_PASS = [100, 90, 90, 95]
const TT_OPEN_SECS = 30
const ttSecs = (grade: number | null | undefined) => ((grade ?? 99) <= 4 ? 4 : 3)
const ttCode = (op: string, skip: boolean, step: number, t: number) => (op === 'd' ? 2000 : 1000) + (skip ? 400 : step * 100) + t
// deno-lint-ignore no-explicit-any
type TT = { op?: 'x' | 'd'; st?: number; step?: number; skip?: string[]; miss?: Record<string, number>; done?: boolean; [k: string]: any }
const localDay = (iso: string | Date) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Hebron' })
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
    const { data: st } = await db.from('students').select('id, status, full_name, class_id').eq('id', acc.student_id).single()
    if (!st || (st.status !== 'active' && !PREVIEW.test(st.full_name))) throw new UserError('الحساب غير مفعّل.')
    const sid = st.id as number, free = TRAIN.test(st.full_name), MAX_FAILS = free ? 999 : DAY_FAILS, MAX_GATE = free ? 999 : DAY_GATE
    const b = await req.json()

    const load = async () => {
      const { data } = await db.from('mm_progress').select('stage, stars').eq('student_id', sid).maybeSingle()
      return data ?? { stage: 1, stars: {} as Record<string, number> }
    }
    // إعدادات الصف: الدرجات المفتوحة، طول الجولة، ونسبة الإتقان
    const classCfg = async () => {
      const { data } = st.class_id ? await db.from('mm_class').select('open, round_size, pass_pct').eq('class_id', st.class_id).maybeSingle() : { data: null }
      // الدرجات المفتوحة للصف + المفتوحة للطالب شخصيًا
      const { data: q } = await db.rpc('track_steps', { p_student: sid, p_track: 'mental' }).maybeSingle() as { data: { seq: boolean; steps: string[] } | null }
      if (q?.seq) return { seq: true, open: q.steps.map(Number).sort((a, b) => a - b), size: Number(data?.round_size ?? 20), pass: Number(data?.pass_pct ?? 90) }
      const { data: me } = await db.from('mm_progress').select('open_extra').eq('student_id', sid).maybeSingle()
      const o = [...new Set([...((data?.open ?? [1]) as number[]), ...((me?.open_extra ?? []) as number[])])].filter((n) => n >= 1 && n <= MAX)
      return { seq: false, open: o.length ? o : [1], size: Number(data?.round_size ?? 20), pass: Number(data?.pass_pct ?? 90) }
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

    // جولات اليوم: الفاشلة لكل درجة، ومحاولات اختبار العبور لكل مستوى
    const today = async (skip?: number) => {
      const { data: raw } = await db.from('mm_sessions').select('id, stage, passed, created_at, status, answered').eq('student_id', sid).gte('created_at', new Date(Date.now() - 40 * 3600_000).toISOString())
      // الجولة المفتوحة أو المتروكة بتنحسب فاشلة بس إذا جاوب فيها سؤال
      const data = (raw ?? []).filter((x) => x.id !== skip && (x.status === 'done' || x.answered))
      const d0 = localDay(new Date()), fails: Record<string, number> = {}, gate: Record<string, number> = {}
      for (const x of data ?? []) {
        if (localDay(x.created_at) !== d0) continue
        if (x.stage > 100) gate[String(x.stage - 100)] = (gate[String(x.stage - 100)] ?? 0) + 1
        else if (!x.passed) fails[String(x.stage)] = (fails[String(x.stage)] ?? 0) + 1
      }
      return { fails, gate }
    }
    // تنبيه لمعلمات الرياضيات بالصف (والإدارة تشوفه بالتقرير)
    const alertTeachers = async (title: string, body: string) => {
      if (!st.class_id) return
      const { data: subs } = await db.from('subjects').select('id, name')
      const math = (subs ?? []).filter((x) => /رياض|حساب/.test(x.name)).map((x) => x.id)
      if (!math.length) return
      const { data: ta } = await db.from('teaching_assignments').select('teacher_id').eq('class_id', st.class_id).in('subject_id', math).is('end_date', null)
      const ids = [...new Set((ta ?? []).map((x) => x.teacher_id))]
      if (ids.length) await db.from('alerts').insert(ids.map((t) => ({ target_user: t, kind: 'warn', title, body })))
    }
    const studentName = async () => (await db.from('students').select('full_name').eq('id', sid).single()).data?.full_name ?? 'طالب'
    // إعدادات رحلة الضرب: ثواني الإتقان حسب صف الطالب، واختبار التخطّي (للصف كله أو لطلاب محددين)
    const ttCfg = async () => {
      const { data: cl } = st.class_id ? await db.from('classes').select('grade_level').eq('id', st.class_id).maybeSingle() : { data: null }
      const { data: mc } = st.class_id ? await db.from('mm_class').select('tt_skip, tt_skip_students').eq('class_id', st.class_id).maybeSingle() : { data: null }
      return { secs: ttSecs(cl?.grade_level), skip: !!mc?.tt_skip || ((mc?.tt_skip_students ?? []) as number[]).includes(sid) }
    }
    const ttFailsToday = async (code: number) => {
      if (free) return 0
      const { data } = await db.from('mm_sessions').select('created_at, passed').eq('student_id', sid).eq('stage', code).gte('created_at', new Date(Date.now() - 40 * 3600_000).toISOString())
      const d0 = localDay(new Date())
      return (data ?? []).filter((x) => !x.passed && localDay(x.created_at) === d0).length
    }

    if (b.action === 'get') {
      const p = await load()
      const { data: recent } = await db.from('mm_sessions').select('stage, correct, total, avg_ms, passed, stars, created_at').eq('student_id', sid).order('created_at', { ascending: false }).limit(5)
      const cfg = await classCfg()
      const ttc = await ttCfg()
      const tt0 = ((await db.from('mm_progress').select('tt').eq('student_id', sid).maybeSingle()).data?.tt ?? {}) as TT
      const op = tt0.op ?? 'x', stN = tt0.st ?? 0
      return json({ stage: p.stage, stars: p.stars, open: openFor(cfg.open, p.stars as Record<string, number>, cfg.seq), seq: cfg.seq, size: cfg.size, pass: cfg.pass, tasks: await tasksOf(), recent: recent ?? [], today: await today(), maxFails: MAX_FAILS, maxGate: MAX_GATE,
        tt: tt0, ttSecs: ttc.secs, ttSkip: ttc.skip && !(tt0.skip ?? []).includes(op + TT_ORDER[stN]) && !tt0.done, ttFails: await ttFailsToday(ttCode(op, false, 3, TT_ORDER[stN])) })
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

    // بداية جولة نجوم: تنسجّل فورًا، فالطلوع بنصها (بعد ما يجاوب) بينحسب محاولة
    if (b.action === 'start') {
      const p = await load()
      const st0 = { ...(p.stars as Record<string, number>) }
      const stage = Math.round(Number(b.stage)), tier = Math.round(Number(b.tier) || 1)
      if (!(stage >= 1 && stage <= MAX) || !(tier >= 1 && tier <= 3)) throw new UserError('درجة غير معروفة.')
      const cfg = await classCfg()
      if (!openFor(cfg.open, st0, cfg.seq).includes(stage) && !(await tasksOf()).some((t) => t.stage === stage)) throw new UserError('هذه الدرجة مقفلة.')
      if (tier > starOf(st0, stage) + 1) throw new UserError('خذ النجمة السابقة أولًا.')
      const t0 = await today()
      const used = t0.fails[String(stage)] ?? 0
      if (used >= MAX_FAILS) throw new UserError('حاولت ٣ مرات اليوم في هذه الدرجة. راجع الطريقة الذكية، وعُد غدًا بتركيز 💪')
      // جولات مفتوحة قديمة بدون إجابات: نسكّرها
      await db.from('mm_sessions').update({ status: 'abandoned' }).eq('student_id', sid).eq('status', 'open')
      const { data, error } = await db.from('mm_sessions').insert({ student_id: sid, stage, correct: 0, total: 0, avg_ms: 0, passed: false, stars: 0, status: 'open', answered: false }).select('id').single()
      if (error) throw error
      return json({ session: data.id, left: MAX_FAILS - used })
    }
    if (b.action === 'progress' || b.action === 'quit') {
      const id = Math.round(Number(b.session))
      const patch = b.action === 'progress' ? { answered: true } : { status: 'abandoned' }
      await db.from('mm_sessions').update(patch).eq('id', id).eq('student_id', sid).eq('status', 'open')
      return json({ ok: true })
    }

    if (b.action === 'finish') {
      const p = await load()
      const st0 = { ...(p.stars as Record<string, number>) }
      const stage = Math.round(Number(b.stage)), tier = Math.round(Number(b.tier) || 1)
      if (!(stage >= 1 && stage <= MAX)) throw new UserError('درجة غير معروفة.')
      if (!(tier >= 1 && tier <= 3)) throw new UserError('مستوى وقت غير معروف.')
      const cfg = await classCfg()
      if (!openFor(cfg.open, st0, cfg.seq).includes(stage) && !(await tasksOf()).some((t) => t.stage === stage)) throw new UserError('هذه الدرجة مقفلة.')
      if (tier > starOf(st0, stage) + 1) throw new UserError('خذ النجمة السابقة أولًا.')
      const sess = b.session ? Math.round(Number(b.session)) : 0
      const t0 = await today(sess || undefined)
      if (!sess && (t0.fails[String(stage)] ?? 0) >= MAX_FAILS) throw new UserError('حاولت ٣ مرات اليوم في هذه الدرجة. راجع الطريقة الذكية، وعُد غدًا بتركيز 💪')
      const g = grade(b.qs, tier, (n) => n >= 1 && n <= stage, stage)
      if (g.total < Math.min(10, cfg.size)) throw new UserError('الجولة غير مكتملة.')
      const passed = g.correct / g.total >= cfg.pass / 100
      const stars = passed ? tier : 0
      const row = { student_id: sid, stage, correct: g.correct, total: g.total, avg_ms: g.avg, passed, stars, status: 'done', answered: true }
      if (sess) {
        const { data: upd } = await db.from('mm_sessions').update(row).eq('id', sess).eq('student_id', sid).select('id')
        if (!upd?.length) await db.from('mm_sessions').insert(row)
      } else await db.from('mm_sessions').insert(row)
      const fails = (t0.fails[String(stage)] ?? 0) + (passed ? 0 : 1)
      if (!passed && fails === MAX_FAILS) {
        await alertTeachers('🧠 طالب متعثّر في الحساب الذهني', `لم ينجح ${await studentName()} ${MAX_FAILS} مرات اليوم في الدرجة ${stage} (${TITLES[stage - 1]})${tier > 1 ? ` بمستوى ${'⭐'.repeat(tier)}` : ''}. آخر دقة ${Math.round((g.correct / g.total) * 100)}٪. قد يحتاج إلى شرح قصير.`).catch(() => {})
      }
      const st2 = { ...st0 }
      if (stars > starOf(st2, stage)) st2[String(stage)] = stars
      // stage = أعلى درجة نجح فيها + ١ (للتقارير)
      const next = passed ? Math.max(p.stage, Math.min(MAX + 1, stage + 1)) : p.stage
      await db.from('mm_progress').upsert({ student_id: sid, stage: next, stars: st2, updated_at: new Date().toISOString() })
      return json({ correct: g.correct, total: g.total, avgMs: g.avg, passed, stars, tier, stage: next, up: passed && stars > starOf(st0, stage), best: st2, left: passed ? null : Math.max(0, MAX_FAILS - fails) })
    }

    // رحلة الضرب والقسمة: خطوة من محطة، أو اختبار تخطّي (فرصة وحدة لكل محطة)
    if (b.action === 'tt_finish') {
      const p = await load()
      const stars0 = { ...(p.stars as Record<string, number>) }
      const cfg = await classCfg()
      if (!openFor(cfg.open, stars0, cfg.seq).includes(10)) throw new UserError(cfg.seq ? 'لم تُفتح لك رحلة الضرب بعد.' : 'تُفتح رحلة الضرب بعد اختبار عبور المستوى الثاني.')
      const { data: row } = await db.from('mm_progress').select('tt').eq('student_id', sid).maybeSingle()
      const tt: TT = { ...((row?.tt ?? {}) as TT) }
      if (tt.done) throw new UserError('أنهيت الرحلة 🏆')
      const op = tt.op ?? 'x', stN = tt.st ?? 0, step = tt.step ?? 0, t = TT_ORDER[stN]
      const skip = b.mode === 'skip'
      if (Math.round(Number(b.st)) !== stN || String(b.op) !== op || (!skip && Math.round(Number(b.step)) !== step)) throw new UserError('تقدّمك تغيّر، افتح الرحلة من جديد.')
      const ttc = await ttCfg()
      if (skip && (!ttc.skip || (tt.skip ?? []).includes(op + t))) throw new UserError('اختبار التخطّي غير متاح لهذه المحطة.')
      const code = ttCode(op, skip, step, t)
      if (!skip && step === 3 && (await ttFailsToday(code)) >= MAX_FAILS) throw new UserError('حاولت ٣ مرات اليوم في اختبار الإتقان. عُد غدًا بتركيز 💪')
      const prev = TT_ORDER.slice(0, stN)
      const timed = skip || step === 3
      const limit = (timed ? ttc.secs : TT_OPEN_SECS) * 1000 + 1500
      const qs = Array.isArray(b.qs) ? (b.qs as Record<string, unknown>[]).slice(0, 60) : []
      const miss = { ...(tt.miss ?? {}) }
      let correct = 0, ms = 0
      const gotK = new Set<number>()
      for (const x of qs) {
        const o = String(x.op), a = Math.round(Number(x.a)), bb = Math.round(Number(x.b)), given = Number(x.given)
        const tm = Math.min(120_000, Math.max(300, Number(x.ms) || 120_000)); ms += tm
        // الحقيقة: الجدول والمضاعف
        const fop: 'x' | 'd' = o === '÷' ? 'd' : 'x'
        const cands: [number, number][] = o === '×' ? [[a, bb], [bb, a]] : o === '÷' && bb && a % bb === 0 ? [[bb, a / bb]] : []
        // الحقيقة لازم تكون من المسموح بهالخطوة (الضرب ممكن ينعرض ٣×٧ أو ٧×٣)
        const allowed = (tb: number) => (fop === op && tb === t) || (!skip && step === 2 && ((fop === op && prev.includes(tb)) || (op === 'd' && fop === 'x')))
        const hit = cands.find(([tb, k]) => TT_ORDER.includes(tb) && k >= 1 && k <= 10 && allowed(tb))
        if (!hit) continue
        const [ft, fk] = hit
        const mine = fop === op && ft === t
        const right = Number.isFinite(given) && given === (o === '×' ? a * bb : a / bb) && tm <= limit
        const key = `${ft}${fop}${fk}`
        if (right) { correct++; if (mine) gotK.add(fk); if ((step >= 2 || skip) && miss[key]) { miss[key] -= 1; if (miss[key] <= 0) delete miss[key] } }
        else miss[key] = (miss[key] ?? 0) + 1
      }
      const total = qs.length
      const need = skip ? 10 : TT_SIZE[step]
      if (total < need) throw new UserError('الجولة غير مكتملة.')
      let passed: boolean
      if (step === 0 && !skip) passed = gotK.size >= 10
      else if (skip) passed = correct === total && gotK.size >= 10
      else passed = (correct / total) * 100 >= TT_PASS[step]
      await db.from('mm_sessions').insert({ student_id: sid, stage: code, correct, total, avg_ms: total ? Math.round(ms / total) : 0, passed, stars: 0, status: 'done', answered: true })
      // التقدّم
      const next: TT = { ...tt, op, st: stN, step, miss }
      let moved = ''
      const nextStation = () => {
        if (stN + 1 < TT_ORDER.length) { next.st = stN + 1; next.step = 0; moved = 'station' }
        else if (op === 'x') { next.op = 'd'; next.st = 0; next.step = 0; moved = 'division' }
        else { next.done = true; moved = 'done' }
      }
      if (skip) {
        next.skip = [...(tt.skip ?? []), op + t]
        if (passed) nextStation()
      } else if (passed) {
        if (step === 3) nextStation()
        // أول محطة ضرب ما قبلها جداول: من التدريب للإتقان مباشرة
        else next.step = (step === 1 && op === 'x' && stN === 0 ? 3 : step + 1) as number
      } else if (step === 3) {
        next.step = op === 'x' && stN === 0 ? 1 : 2
        const f = (await ttFailsToday(code))
        if (f === MAX_FAILS) await alertTeachers('✖️ طالب متعثّر في رحلة الضرب', `لم ينجح ${await studentName()} ${MAX_FAILS} مرات اليوم في اختبار إتقان ${op === 'x' ? 'جدول ضرب' : 'قسمة على'} ${t}. آخر دقة ${Math.round((correct / Math.max(1, total)) * 100)}٪.`).catch(() => {})
      }
      const stars2 = { ...stars0 }
      if (next.done) stars2['g3'] = 1 // الرحلة بتفتح المستوى الرابع
      await db.from('mm_progress').upsert({ student_id: sid, stage: p.stage, stars: stars2, tt: next, updated_at: new Date().toISOString() })
      return json({ passed, correct, total, avgMs: total ? Math.round(ms / total) : 0, tt: next, moved, ttSkip: ttc.skip && !(next.skip ?? []).includes((next.op ?? 'x') + TT_ORDER[next.st ?? 0]) && !next.done, ttFails: step === 3 && !skip ? await ttFailsToday(code) : 0 })
    }

    // اختبار العبور: مخلوط من كل درجات المستوى، يُفتح بعد ⭐⭐⭐ في كل درجاته، والنجاح يفتح المستوى التالي
    if (b.action === 'gate') {
      const p = await load()
      const st0 = { ...(p.stars as Record<string, number>) }
      const lv = Math.round(Number(b.level))
      if (!(lv >= 1 && lv <= LEVELS)) throw new UserError('مستوى غير معروف.')
      if (!gateReady(st0, lv)) throw new UserError('اختبار العبور يُفتح بعد ⭐⭐⭐ في كل درجات المستوى.')
      const t0 = await today()
      if ((t0.gate[String(lv)] ?? 0) >= MAX_GATE) throw new UserError('لاختبار العبور محاولتان في اليوم. تدرّب اليوم وعُد غدًا 💪')
      const cfg = await classCfg()
      const g = grade(b.qs, 0, (n) => LEVEL_OF[n - 1] === lv)
      if (g.total < Math.min(10, cfg.size)) throw new UserError('الاختبار غير مكتمل.')
      const passed = g.correct / g.total >= cfg.pass / 100
      await db.from('mm_sessions').insert({ student_id: sid, stage: 100 + lv, correct: g.correct, total: g.total, avg_ms: g.avg, passed, stars: passed ? 3 : 0 })
      const st2 = { ...st0 }
      if (passed) st2['g' + lv] = 1
      const tries = (t0.gate[String(lv)] ?? 0) + 1
      if (!passed && tries === MAX_GATE) await alertTeachers('🏁 اختبار عبور الحساب الذهني', `لم ينجح ${await studentName()} في اختبار عبور المستوى ${lv} مرتين اليوم. آخر دقة ${Math.round((g.correct / g.total) * 100)}٪.`).catch(() => {})
      await db.from('mm_progress').upsert({ student_id: sid, stage: p.stage, stars: st2, updated_at: new Date().toISOString() })
      return json({ correct: g.correct, total: g.total, avgMs: g.avg, passed, stars: passed ? 3 : 0, gate: lv, stage: p.stage, up: passed && !st0['g' + lv], best: st2, left: passed ? null : Math.max(0, MAX_GATE - tries) })
    }
    throw new UserError('طلب غير معروف.')
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'حدث خطأ، أعد المحاولة.'
    if (!(e instanceof UserError)) console.error(e)
    return json({ error: msg }, 400)
  }
})
