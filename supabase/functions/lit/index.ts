// 🏆 لغتي المتقدمة: فهم المقروء، سرعة القراءة (صامتة وجهريّة مسجّلة)، الإملاء المتقدّم، طريق الكاتب والتعبير، ورحلة المهارات.
// مفتاح الإجابات (بصمات) يُقرأ من الموقع: litkey.json المولَّد من src/features/lit/bank.ts و journey.ts عبر scripts/gen-litkey.ts،
// ويُحفظ مؤقتًا ١٠ دقائق. الخادم يصحّح كلّ إجابة بنفسه.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { gemini, QuotaError } from './ai.ts'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
// حساب المعاينة: تفتحه الإدارة لترى صفحة الصف كما يراها طلابه. غير مفعّل، فلا يدخل القوائم ولا العلامات
const PREVIEW = /^طالب افتراضي/
class UserError extends Error {}
interface Key { K: Record<string, string | number>; COUNT: Record<string, number>; SKILL: Record<string, string>; SPEED_TEXT: Record<string, string>; WRITE_IDS: string[]; STEP_IDS: string[]; PRACT: Record<string, string[]>; REQ: Record<string, string>; MS: number; MM: number; J: { P: Record<string, number>; L: Record<string, number>; n: number; t: number; pp: number; tp: number; box: number[]; T?: Record<string, Record<string, string>> }; LV?: { S: Record<string, { p: string[][]; t: string[]; tasks?: string[]; task?: string; aloud?: { p: string; w: number; acc: number } }>; SEC: Record<string, string[]>; max: number; ps: number; pp: number; tp: number } }
const KEY_URL = Deno.env.get('LIT_KEY_URL') ?? 'https://banan-academy2022.github.io/banan-assistant/litkey.json'
let KEY: Key | null = null, keyAt = 0
async function loadKey(): Promise<Key> {
  if (KEY && Date.now() - keyAt < 10 * 60_000) return KEY
  try {
    const r = await fetch(`${KEY_URL}?t=${Math.floor(Date.now() / 60_000)}`, { signal: AbortSignal.timeout(8000) })
    if (r.ok) { KEY = await r.json(); keyAt = Date.now() }
  } catch (e) { console.error('litkey', String(e)) }
  if (!KEY) throw new UserError('تعذّر تحميل بنك الأسئلة، أعد المحاولة بعد قليل.')
  return KEY
}
const H = (x: string) => { let h = 0x811c9dc5; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 } return h.toString(36) }
const nf = (x: unknown) => String(x ?? '').normalize('NFC').trim()
/** تطبيع مرن للأجوبة المكتوبة (مطابق لـ NZ في journey.ts) */
const NZ = (s: unknown) => String(s ?? '').normalize('NFC').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\u0621-\u064A0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
const strip = (s: string) => String(s ?? '').normalize('NFC').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[.,،؛:!?؟«»"'()\-]/g, ' ').replace(/\s+/g, ' ').trim()
/** الخادم يكتفي بالصحّ/الخطأ؛ الموقع يعرض الجواب الصحيح من بنكه */
function judge(K: Key['K'], id: string, given: unknown): { ok: boolean } | null {
  const k = K[id]; if (k == null) return null
  if (typeof k === 'number') return { ok: given !== '' && given != null && Number(given) === k }
  const t = k.slice(0, 1), h = k.slice(2)
  if (t === 'e') return { ok: H(nf(given)) === h }
  if (t === 's') return { ok: !!strip(String(given ?? '')) && H(strip(String(given ?? ''))) === h }
  if (t === 'n') return { ok: h.split(',').includes(H(NZ(given))) }
  if (t === 'k') { const o = JSON.parse(h) as { m: number; kw: string[][] }; const x = NZ(given), n = x ? x.split(' ').length : 0; return { ok: n >= o.m && o.kw.every((g) => g.some((w) => x.includes(w))) } }
  return { ok: Array.isArray(given) && H(given.map(nf).join('\u0001')) === h }
}
const starsOf = (correct: number, total: number) => { const p = total ? (correct / total) * 100 : 0; return p >= 100 ? 3 : p >= 85 ? 2 : p >= 70 ? 1 : 0 }
const wordCount = (t: string) => String(t ?? '').split(/\s+/).filter((w) => /[\u0621-\u064A]/.test(w)).length
interface Timing { read?: number; write?: number; silent?: number; aloud?: number; q?: { spell?: number; ex?: number; read?: number }; open?: { days: number[]; from: string; to: string } | null; daily?: number }
/** الوقت الآن بتوقيت فلسطين: اليوم (٠=الأحد)، الدقيقة من بداية اليوم، والتاريخ */
function hebronNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Hebron', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map((p) => [p.type, p.value]))
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday)
  return { day, min: (Number(parts.hour) % 24) * 60 + Number(parts.minute), date: `${parts.year}-${parts.month}-${parts.day}` }
}
const toMin = (t: string) => { const [h, m] = String(t ?? '').split(':').map(Number); return (h || 0) * 60 + (m || 0) }
/** هل النشاط مفتوح الآن؟ grace: دقائق سماح بعد الإغلاق لإكمال ما بدأه الطالب */
function openNow(t: Timing, grace = 0) {
  const o = t.open; if (!o || !o.days?.length) return true
  const n = hebronNow()
  return o.days.includes(n.day) && n.min >= toMin(o.from) && n.min <= toMin(o.to) + grace
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const gradeOf = (name: string) => /خامس|الخامس|5/.test(name) ? 5 : /سادس|السادس|6/.test(name) ? 6 : /سابع|السابع|7/.test(name) ? 7 : null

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
    const { data: st } = await db.from('students').select('id, status, full_name, class_id, classes(name)').eq('id', acc.student_id).single()
    if (!st || (st.status !== 'active' && !PREVIEW.test(st.full_name))) throw new UserError('الحساب غير مفعّل.')
    const sid = st.id as number
    // deno-lint-ignore no-explicit-any
    const className = String((st as any).classes?.name ?? '')
    const b = await req.json()
    const KEYS = b.action === 'get' ? await loadKey().catch(() => ({ MS: 2, MM: 7 } as Key)) : await loadKey()
    const { K, COUNT, SKILL, SPEED_TEXT, STEP_IDS, WRITE_IDS, PRACT, REQ } = KEYS
    const MS = KEYS.MS ?? 2, MM = KEYS.MM ?? 7

    const cfgOf = async () => {
      const { data } = st.class_id ? await db.from('lit_class').select('device, grades, speed_target, tracks, ai_aloud, timing, reveal').eq('class_id', st.class_id).maybeSingle() : { data: null }
      const g = gradeOf(className)
      const grades = ((data?.grades as number[] | null)?.length ? data!.grades : g ? [g] : [5, 6, 7]) as number[]
      return { device: data?.device ?? 'tablet', grades, grade: g ?? grades[grades.length - 1], target: Number(data?.speed_target ?? 100), tracks: (data?.tracks ?? ['read', 'speed', 'vocab', 'spell', 'write']) as string[], aiAloud: !!data?.ai_aloud, timing: (data?.timing ?? {}) as Timing, junior: /ثالث|رابع/.test(className), reveal: { instant: data?.reveal?.instant !== false, score: data?.reveal?.score !== false, marks: data?.reveal?.marks !== false } }
    }
    // وضع التسلسل: أقسام المستويات التي فتحتها الإدارة لهذا الطالب (null: السلوك المعتاد)
    const stepsOf = async () => {
      const { data } = await db.rpc('track_steps', { p_student: sid, p_track: 'lit' }).maybeSingle() as { data: { seq: boolean; steps: string[] } | null }
      return data?.seq ? data.steps : null
    }
    if ((b.action === 'finish' || b.action === 'journey') && await stepsOf()) throw new UserError('هذا التدريب غير مفتوح لك الآن.')
    const load = async () => {
      const { data } = await db.from('lit_progress').select('*').eq('student_id', sid).maybeSingle()
      return data ?? { read: {}, skills: {}, spell: {}, ex: {}, steps: {}, speed: [], best_wpm: 0, day: {}, journey: {} }
    }

    /** ✍️ الانتقال في درجات التعبير: اختبار الإتقان + مهمّة كتابة صحّحتها المعلّمة بعلامة الإتقان */
    const promoteJ = (jr: Record<string, unknown>, pass: Set<string>) => {
      let ch = false
      for (const [sk, T] of Object.entries(KEYS.J?.T ?? {})) {
        const st = jr[sk] as { lv: number; placed: boolean; tp?: Record<string, boolean>; ups?: unknown[] } | undefined
        if (!st?.placed) continue
        while (T[String(st.lv)] && st.tp?.[String(st.lv)] && pass.has(T[String(st.lv)])) { st.ups = [...(st.ups ?? []), { n: st.lv, at: new Date().toISOString() }].slice(-30); st.lv++; ch = true }
      }
      return ch
    }
    /** 🏆 مستويات لغتي: ينتقل الطالب حين يتقن كلّ أقسام مستواه (ومهمّة الكتابة مصحّحة بعلامة الإتقان) */
    type LState = { lv: number; sec: Record<string, { b?: Record<string, number>; t?: boolean; lk?: Record<string, string> }>; ups?: { n: number; at: string }[] }
    type AlRow = { passage_id: string; status: string; wcpm: number | null; acc: number | null }
    const alOk = (a: { p: string; w: number; acc: number } | undefined, rows: AlRow[]) => !a || rows.some((r) => r.passage_id === a.p && (r.status === 'passed' || (r.status === 'reviewed' && Number(r.acc ?? 0) >= a.acc)) && Number(r.wcpm ?? 0) >= a.w)
    const promoteL = (jr: Record<string, unknown>, pass: Set<string>, als: AlRow[] = []) => {
      const LV = KEYS.LV; const L = jr.L as LState | undefined
      if (!LV || !L) return false
      let ch = false
      while (L.lv <= LV.max && (LV.SEC[String(L.lv)] ?? []).every((x) => { const S = LV.S[`${x}${L.lv}`]; const tasks = S?.tasks ?? (S?.task ? [S.task] : []); return L.sec?.[`${x}${L.lv}`]?.t && tasks.every((t) => pass.has(t)) && alOk(S?.aloud, als) })) {
        L.ups = [...(L.ups ?? []), { n: L.lv, at: new Date().toISOString() }].slice(-20); L.lv++; ch = true
      }
      return ch
    }
    const alRows = async () => { const { data } = await db.from('lit_aloud').select('passage_id, status, wcpm, acc').eq('student_id', sid).like('passage_id', 'p%'); return (data ?? []) as AlRow[] }
    const passSet = async () => {
      const { data } = await db.from('lit_writing').select('prompt_id').eq('student_id', sid).eq('status', 'reviewed').gte('mark', MM)
      return new Set((data ?? []).map((x) => x.prompt_id as string))
    }

    if (b.action === 'get') {
      const [cfg, p] = await Promise.all([cfgOf(), load()])
      const [{ data: ws }, { data: al }, { data: un }] = await Promise.all([
        db.from('lit_writing').select('id, prompt_id, blocks, status, scores, mark, feedback, words, created_at, reviewed_at').eq('student_id', sid).order('created_at', { ascending: false }).limit(40),
        db.from('lit_aloud').select('id, passage_id, secs, status, wcpm, acc, note, created_at, attempt').eq('student_id', sid).order('created_at', { ascending: false }).limit(10),
        db.from('lit_unlock').select('item').eq('student_id', sid).is('used_at', null),
      ])
      const n = hebronNow(), d = (p.day ?? {}) as { d?: string; s?: number }
      const used = d.d === n.date ? Number(d.s ?? 0) : 0
      const t = cfg.timing
      const time = { open: openNow(t), dailyLeft: t.daily ? Math.max(0, t.daily * 60 - used) : null, used }
      // إتقان الكتابة: علامة المعلّمة ٧ من ١٠ فأكثر. إن أخفت المعلّمة العلامات نُخفي الأرقام ونُبقي «أتقن/أعد الكتابة»
      if (p.journey && KEYS.J?.T) {
        const jr = JSON.parse(JSON.stringify(p.journey)) as Record<string, unknown>
        const ps0 = new Set((ws ?? []).filter((w) => w.status === 'reviewed' && Number(w.mark ?? 0) >= MM).map((w) => w.prompt_id as string))
        const chL = promoteL(jr, ps0, await alRows()), chJ = promoteJ(jr, ps0)
        if (chL || chJ) {
          p.journey = jr; await db.from('lit_progress').update({ journey: jr }).eq('student_id', sid)
        }
      }
      const wsOut = (ws ?? []).map((w) => ({ ...w, pass: w.status === 'reviewed' && Number(w.mark ?? 0) >= MM, ...(cfg.reveal.marks ? {} : { mark: null, scores: null }) }))
      return json({ cfg, steps: await stepsOf(), time, mm: MM, ms: MS, prog: { read: p.read, skills: p.skills, spell: p.spell, ex: p.ex, steps: p.steps, speed: p.speed, best: p.best_wpm, journey: p.journey ?? {} }, writings: wsOut, aloud: al ?? [], unlocks: (un ?? []).map((x) => x.item) })
    }

    /** قبل أيّ نشاط: أوقات الفتح والحدّ اليوميّ (مع سماح ١٥ دقيقة لإكمال ما بدأه)، ثمّ نضيف مدّته إلى رصيد اليوم */
    const guard = async () => {
      const cfg = await cfgOf(), t = cfg.timing
      if (!openNow(t, 15)) throw new UserError('النشاط مغلق الآن، يفتح في الوقت الذي حدّدته معلّمتك ⏰')
      const p = await load(), n = hebronNow(), d = (p.day ?? {}) as { d?: string; s?: number }
      const used = d.d === n.date ? Number(d.s ?? 0) : 0
      if (t.daily && used > t.daily * 60 + 15 * 60) throw new UserError('انتهى وقت تدريبك لليوم، أكمل غدًا 🌙')
      const dur = Math.min(3600, Math.max(0, Math.round(Number(b.dur) || 0)))
      return { day: { d: n.date, s: used + dur } }
    }

    if (b.action === 'finish') {
      const g = await guard()
      const track = String(b.track), item = String(b.item)
      const ans = (Array.isArray(b.ans) ? b.ans : []).slice(0, 40) as { id: string; given: unknown }[]
      const pre = track === 'read' ? 'r' : track === 'speed' ? 's' : track === 'spell' ? 'e' : track === 'ex' ? 'xv' : ''
      const src = item && pre.includes(item[0]) ? COUNT[item] : undefined
      if (!src) throw new UserError('تمرين غير معروف.')
      const seen = new Set<string>()
      const res: { id: string; ok: boolean }[] = []
      for (const a of ans) {
        const id = String(a.id); if (seen.has(id) || id.split('-')[0] !== item) continue
        const j = judge(K, id, a.given); if (!j) continue
        seen.add(id); res.push({ id, ...j })
      }
      const need = track === 'spell' ? Math.min(10, src) : src
      if (res.length < need) throw new UserError('الجولة غير مكتملة.')
      const correct = res.filter((r) => r.ok).length, total = res.length
      const stars = starsOf(correct, total)
      const p = await load()
      let wpm: number | null = null, secs: number | null = null, counted = false
      const upd: Record<string, unknown> = { student_id: sid, updated_at: new Date().toISOString(), day: g.day }
      if (track === 'speed') {
        const ms = Number(b.ms), words = wordCount(SPEED_TEXT[item])
        if (!(ms > 0)) throw new UserError('لم يُسجَّل وقت القراءة.')
        if (ms < words * 150) throw new UserError('قرأت بسرعة لا تُصدَّق 😄 اقرأ النصّ فعلًا ثمّ اضغط «انتهيت».')
        secs = Math.round(ms / 1000); wpm = Math.round(words / (ms / 60000))
        counted = correct / total >= 0.75 // لا تُحتسب السرعة إلّا مع الفهم
        if (counted) {
          upd.speed = [...((p.speed as unknown[]) ?? []), { id: item, wpm, acc: Math.round((correct / total) * 100), at: new Date().toISOString() }].slice(-40)
          upd.best_wpm = Math.max(Number(p.best_wpm ?? 0), wpm)
        }
      } else {
        const key = track === 'read' ? 'read' : track === 'spell' ? 'spell' : 'ex'
        const m = { ...((p as Record<string, Record<string, number>>)[key] ?? {}) }
        if (stars > (m[item] ?? 0)) m[item] = stars
        upd[key] = m
        if (track === 'read') {
          const sk = { ...((p.skills as Record<string, number[]>) ?? {}) }
          for (const r of res) { const s = SKILL[r.id]; if (!s) continue; const v = sk[s] ?? [0, 0]; sk[s] = [v[0] + (r.ok ? 1 : 0), v[1] + 1] }
          upd.skills = sk
        }
      }
      await db.from('lit_sessions').insert({ student_id: sid, track, item, correct, total, stars, wpm, secs,
        wrong: ans.filter((a) => res.find((r) => r.id === String(a.id) && !r.ok)).map((a) => ({ id: a.id, given: typeof a.given === 'string' ? a.given.slice(0, 200) : a.given })) })
      await db.from('lit_progress').upsert(upd)
      const passed = track === 'ex' ? stars >= MS : track === 'speed' ? counted : stars >= 1
      const rv = (await cfgOf()).reveal
      if (!rv.score) return json({ hidden: true, passed, res: [], correct: 0, total, stars: 0, wpm: null, secs, counted, best: 0 })
      return json({ correct, total, stars, passed, res, wpm, secs, counted, best: upd.best_wpm ?? p.best_wpm })
    }

    if (b.action === 'journey') {
      // 🧭 رحلة المهارات: تحديد المستوى، تدريب الدرجة، اختبار الإتقان، مراجعة الأخطاء — الخادم يصحّح ويقرّر الانتقال
      const g = await guard()
      const J = KEYS.J, sk = String(b.skill ?? ''), kind = String(b.kind ?? '')
      const L = J?.L?.[sk]; if (!L) throw new UserError('مهارة غير معروفة.')
      const today = hebronNow().date
      const addDays = (k: number) => new Date(Date.parse(today + 'T12:00:00Z') + k * 86400_000).toISOString().slice(0, 10)
      const p = await load()
      type St = { lv: number; placed: boolean; best: Record<string, number>; tp?: Record<string, boolean>; ups: { n: number; at: string }[] }
      const jr = { ...((p.journey as Record<string, unknown>) ?? {}) } as Record<string, unknown> & { bank?: Record<string, { b: number; due: string }>; days?: Record<string, number>; hist?: unknown[] }
      const st: St = { lv: 1, placed: false, best: {}, ups: [], ...((jr[sk] as St) ?? {}) }
      const bank = { ...(jr.bank ?? {}) }
      const ans = (Array.isArray(b.ans) ? b.ans : []).slice(0, 40) as { id: string; given: unknown }[]
      const seen = new Set<string>(), res: { id: string; ok: boolean }[] = []
      const okId = (id: string) => kind === 'review' ? !!bank[id] && bank[id].due <= today : new RegExp(`^j${sk}\\d+-\\d+$`).test(id)
      for (const a of ans) {
        const id = String(a.id); if (seen.has(id) || !okId(id)) continue
        const j = judge(K, id, a.given); if (!j) continue
        seen.add(id); res.push({ id, ...j })
      }
      const lvOf = (id: string) => Number(/^j[a-z](\d+)-/.exec(id)?.[1] ?? 0)
      const wrongToBank = () => { for (const r of res) if (!r.ok) bank[r.id] = { b: 0, due: addDays(1) } }
      let n = Number(b.level) || 0, passed = false, up = false
      const correct = res.filter((r) => r.ok).length, total = res.length, pct = total ? Math.round((correct / total) * 100) : 0
      if (kind === 'place') {
        if (st.placed) throw new UserError('حُدّد مستواك في هذه المهارة من قبل.')
        let lv = 1
        while (lv <= L) {
          const a0 = res.find((r) => r.id === `j${sk}${lv}-0`), a1 = res.find((r) => r.id === `j${sk}${lv}-1`)
          if (a0?.ok && a1?.ok) lv++; else break
        }
        if (lv <= L && !res.some((r) => lvOf(r.id) === lv)) throw new UserError('اختبار تحديد المستوى غير مكتمل.')
        st.lv = lv; st.placed = true; n = lv; passed = true
      } else if (kind === 'practice' || kind === 'test') {
        if (!st.placed) throw new UserError('أكمل اختبار تحديد المستوى أوّلًا.')
        const P = J.P[`${sk}${n}`]
        if (!P || n > Math.min(st.lv, L)) throw new UserError('هذه الدرجة لم تُفتح بعد.')
        if (res.some((r) => lvOf(r.id) !== n)) throw new UserError('أسئلة من درجة أخرى.')
        if (kind === 'practice') {
          if (total < Math.min(J.n, P) - 2) throw new UserError('التدريب غير مكتمل.')
          passed = pct >= J.pp
          st.best = { ...st.best, [n]: Math.max(st.best[n] ?? 0, pct) }
        } else {
          if (n !== st.lv) throw new UserError('اختبار الإتقان لدرجتك الحاليّة فقط.')
          if ((st.best[n] ?? 0) < J.pp) throw new UserError(`أتقن التدريب أوّلًا (${J.pp}٪ فأكثر) ثمّ ادخل الاختبار.`)
          if (total < Math.min(J.t, P)) throw new UserError('الاختبار غير مكتمل.')
          passed = pct >= J.tp
          const task = J.T?.[sk]?.[String(n)]
          if (passed && task) {
            // درجات التعبير: الاختبار يفتح مهمّة الكتابة، والانتقال بعد تصحيحها بعلامة الإتقان
            st.tp = { ...(st.tp ?? {}), [n]: true }
            const tmp = { [sk]: st } as Record<string, unknown>
            if (promoteJ(tmp, await passSet())) up = true
          } else if (passed) { st.lv = n + 1; st.ups = [...(st.ups ?? []), { n, at: new Date().toISOString() }].slice(-30); up = true }
          else st.best = { ...st.best, [n]: 0 } // بحزم: من يرسب في الاختبار يعود إلى التدريب
        }
        wrongToBank()
      } else if (kind === 'review') {
        if (!total) throw new UserError('لا أسئلة للمراجعة الآن.')
        for (const r of res) {
          const c = bank[r.id]; if (!c) continue
          if (!r.ok) bank[r.id] = { b: 0, due: addDays(1) }
          else if (c.b + 1 >= J.box.length) delete bank[r.id]
          else bank[r.id] = { b: c.b + 1, due: addDays(J.box[c.b + 1]) }
        }
        passed = pct >= J.pp
      } else throw new UserError('طلب غير معروف.')
      const days = { ...(jr.days ?? {}), [today]: ((jr.days ?? {})[today] ?? 0) + total }
      const keep = Object.keys(days).sort().slice(-60)
      const out = { ...jr, [sk]: st, bank, days: Object.fromEntries(keep.map((k) => [k, days[k]])), hist: [...((jr.hist as unknown[]) ?? []), { k: kind, s: sk, n, c: correct, t: total, at: new Date().toISOString() }].slice(-60) }
      await db.from('lit_progress').upsert({ student_id: sid, journey: out, day: g.day, updated_at: new Date().toISOString() })
      try { await db.from('lit_sessions').insert({ student_id: sid, track: 'journey', item: `${sk}${n}:${kind}`, correct, total, stars: passed ? 1 : 0, wrong: ans.filter((a) => res.find((r) => r.id === String(a.id) && !r.ok)).map((a) => ({ id: a.id, given: typeof a.given === 'string' ? a.given.slice(0, 200) : a.given })) }) } catch { /* سجلّ اختياريّ */ }
      const rv = (await cfgOf()).reveal
      const base = { lv: st.lv, placed: st.placed, up, passed, kind, n, tp: kind === 'test' && passed && !up && !!J.T?.[sk]?.[String(n)] }
      if (!rv.score && kind !== 'place') return json({ ...base, hidden: true, res: [], correct: 0, total, pct: null })
      return json({ ...base, correct, total, pct, res })
    }

    if (b.action === 'level') {
      // 🏆 مستويات لغتي: تدريب مجموعة، اختبار إتقان قسم، مراجعة الأخطاء
      const g = await guard()
      const LV = KEYS.LV; if (!LV) throw new UserError('المستويات غير متاحة الآن.')
      const kind = String(b.kind ?? ''), sec = String(b.sec ?? ''), n = Number(b.level) || 0
      const today = hebronNow().date
      const addDays = (k: number) => new Date(Date.parse(today + 'T12:00:00Z') + k * 86400_000).toISOString().slice(0, 10)
      const p = await load()
      const jr = JSON.parse(JSON.stringify(p.journey ?? {})) as Record<string, unknown> & { bank?: Record<string, { b: number; due: string }>; days?: Record<string, number>; hist?: unknown[] }
      const L = (jr.L as LState | undefined) ?? { lv: 1, sec: {} }; L.sec = L.sec ?? {}; jr.L = L
      const bank = { ...(jr.bank ?? {}) }
      const ans = (Array.isArray(b.ans) ? b.ans : []).slice(0, 40) as { id: string; given: unknown }[]
      const res: { id: string; ok: boolean }[] = [], seen = new Set<string>()
      for (const a of ans) { const id = String(a.id); if (seen.has(id) || !id.startsWith('l')) continue; const j = judge(K, id, a.given); if (!j) continue; seen.add(id); res.push({ id, ...j }) }
      const correct = res.filter((r) => r.ok).length, total = res.length, pct = total ? Math.round((correct / total) * 100) : 0
      const sameSet = (want: string[]) => want.length === res.length && want.every((id) => seen.has(id))
      let passed = false, up = false, secDone = false
      const key = `${sec}${n}`, S = LV.S[key], st: { b?: Record<string, number>; t?: boolean; lk?: Record<string, string> } = S ? (L.sec[key] = { b: {}, ...(L.sec[key] ?? {}) }) : { b: {} }
      if (kind === 'practice' || kind === 'test') {
        if (!S) throw new UserError('قسم غير معروف.')
        const open = await stepsOf()
        if (open && !open.includes(key)) throw new UserError('لم تُفتح لك هذه الخطوة بعد.')
        if (!open && n > L.lv) throw new UserError('هذا المستوى لم يُفتح بعد. أتقن أقسام مستواك أوّلًا.')
        if (kind === 'practice') {
          const k = Number(b.set); if (!S.p[k] || !sameSet(S.p[k])) throw new UserError('التدريب غير مكتمل.')
          // 🔒 من رسب في تدريب لا يعيده في اليوم نفسه (حتّى لا يصل إلى الإجابات بالاستبعاد) إلّا بإذن المعلّمة
          if (st.lk?.[k] === today) {
            const { data: un } = await db.from('lit_unlock').select('id').eq('student_id', sid).eq('item', `${key}:${k}`).is('used_at', null).order('created_at', { ascending: false }).limit(1)
            if (!un?.length) throw new UserError('رسبت في هذا التدريب اليوم. أعده غدًا، أو جرّب تدريبًا آخر، أو اطلب من معلّمتك أن تسمح لك بالإعادة.')
            await db.from('lit_unlock').update({ used_at: new Date().toISOString() }).eq('id', un[0].id)
          }
          passed = pct >= LV.pp; st.b = { ...st.b, [k]: Math.max(st.b?.[k] ?? 0, pct) }
          const lk = { ...(st.lk ?? {}) }; if (passed) delete lk[k]; else lk[k] = today; st.lk = lk
        } else {
          if (open ? n < L.lv || st.t : n !== L.lv) throw new UserError('اختبار الإتقان لمستواك الحاليّ فقط.')
          const good = Object.values(st.b ?? {}).filter((x) => x >= LV.pp).length
          if (good < Math.min(LV.ps, S.p.length)) throw new UserError(`انجح في ${Math.min(LV.ps, S.p.length)} تدريبات بنسبة ${LV.pp}٪ فأكثر أوّلًا.`)
          if (!sameSet(S.t)) throw new UserError('الاختبار غير مكتمل.')
          passed = pct >= LV.tp
          if (passed) st.t = true; else st.b = {} // بحزم: من لم يُتقن يعيد التدريب
        }
        for (const r of res) if (!r.ok) bank[r.id] = { b: 0, due: addDays(1) }
        secDone = !!st.t
      } else if (kind === 'review') {
        const ok = res.filter((r) => bank[r.id] && bank[r.id].due <= today); if (!ok.length) throw new UserError('لا أسئلة للمراجعة الآن.')
        const box = KEYS.J?.box ?? [1, 3, 7]
        for (const r of ok) { const c = bank[r.id]; if (!r.ok) bank[r.id] = { b: 0, due: addDays(1) }; else if (c.b + 1 >= box.length) delete bank[r.id]; else bank[r.id] = { b: c.b + 1, due: addDays(box[c.b + 1]) } }
        passed = pct >= LV.pp
      } else throw new UserError('طلب غير معروف.')
      jr.bank = bank
      if (kind === 'test' && passed) up = promoteL(jr, await passSet(), await alRows())
      const days = { ...(jr.days ?? {}), [today]: ((jr.days ?? {})[today] ?? 0) + total }
      jr.days = Object.fromEntries(Object.keys(days).sort().slice(-60).map((k) => [k, days[k]]))
      jr.hist = [...((jr.hist as unknown[]) ?? []), { k: kind, s: `L${sec}`, n, c: correct, t: total, set: b.set ?? null, at: new Date().toISOString() }].slice(-80)
      await db.from('lit_progress').upsert({ student_id: sid, journey: jr, day: g.day, updated_at: new Date().toISOString() })
      try { await db.from('lit_sessions').insert({ student_id: sid, track: 'journey', item: `L${key}:${kind}${b.set != null ? ':' + b.set : ''}`, correct, total, stars: passed ? 1 : 0, wrong: ans.filter((a) => res.find((r) => r.id === String(a.id) && !r.ok)).map((a) => ({ id: a.id, given: typeof a.given === 'string' ? a.given.slice(0, 200) : a.given })) }) } catch { /* اختياريّ */ }
      const base = { kind, sec, n, passed, up, secDone, task: !!(S?.tasks?.length || S?.task), aloud: !!S?.aloud, lv: L.lv, L }
      if (!(await cfgOf()).reveal.score) return json({ ...base, hidden: true, res: [], correct: 0, total, pct: null })
      return json({ ...base, correct, total, pct, res })
    }

    if (b.action === 'write') {
      const g = await guard()
      const pid = String(b.prompt)
      if (!WRITE_IDS.includes(pid)) throw new UserError('موضوع غير معروف.')
      const step = STEP_IDS.includes(pid)
      const prog = await load()
      const mastered = async (sidOf: string) => {
        const { data } = await db.from('lit_writing').select('mark').eq('student_id', sid).eq('prompt_id', sidOf).eq('status', 'reviewed').gte('mark', MM).limit(1)
        return !!data?.length
      }
      const jw = (prog.journey as Record<string, { lv: number; placed: boolean; tp?: Record<string, boolean> }> | null)?.w
      if (/^m\d+[a-z]?$/.test(pid)) {
        // 🏆 مهمّة كتابة المستوى: تُفتح بعد اجتياز اختبار إتقان ورشة الكتابة في المستوى
        const n = parseInt(pid.slice(1), 10), L = (prog.journey as Record<string, unknown> | null)?.L as LState | undefined
        if (!(L && (L.lv > n || L.sec?.[`w${n}`]?.t))) throw new UserError('اجتز اختبار إتقان ورشة الكتابة في هذا المستوى أوّلًا، ثمّ اكتب المهمّة.')
      } else if (step && jw?.placed) {
        // ✍️ التعبير خطوة بخطوة: مهمّة الدرجة تُفتح بعد اجتياز اختبار إتقانها
        const n = STEP_IDS.indexOf(pid) + 1
        if (!(n < jw.lv || jw.tp?.[String(n)])) throw new UserError('اجتز اختبار الإتقان في هذه الدرجة أوّلًا، ثمّ اكتب مهمّتها.')
      } else if (step) {
        const ix = STEP_IDS.indexOf(pid)
        if (ix > 0 && !(await mastered(STEP_IDS[ix - 1]))) throw new UserError('أتقن الخطوة السابقة أوّلًا (علامة ٧ من ١٠ فأكثر من معلّمتك).')
        if (!(PRACT?.[pid] ?? []).every((x) => Number((prog.ex as Record<string, number>)?.[x] ?? 0) >= MS)) throw new UserError('أتقن تدريب هذه الخطوة أوّلًا (نجمتان على الأقلّ).')
      } else if (REQ?.[pid] && !(jw?.placed && jw.lv > STEP_IDS.indexOf(REQ[pid]) + 1) && !(await mastered(REQ[pid]))) throw new UserError('هذا الموضوع يُفتح بعد إتقان خطوته في طريق الكاتب.')
      const { data: pend } = await db.from('lit_writing').select('id').eq('student_id', sid).eq('prompt_id', pid).eq('status', 'new').limit(1)
      if (pend?.length) throw new UserError('كتابتك السابقة عند معلّمتك، انتظر تصحيحها ثمّ أكمل.')
      const blocks = (Array.isArray(b.blocks) ? b.blocks : []).slice(0, 8).map((x: unknown) => String(x ?? '').trim().slice(0, 1500))
      const body = blocks.filter(Boolean).join(step ? '\n' : '\n\n')
      const words = wordCount(body)
      if (words < 8) throw new UserError('اكتب نصًّا أطول قليلًا قبل التسليم.')
      const since = new Date(Date.now() - 86400_000).toISOString()
      const { count } = await db.from('lit_writing').select('id', { count: 'exact', head: true }).eq('student_id', sid).gte('created_at', since)
      if ((count ?? 0) >= 15) throw new UserError('سلّمت كثيرًا اليوم، أكمل غدًا 🌙')
      const { data: w, error } = await db.from('lit_writing').insert({ student_id: sid, class_id: st.class_id, prompt_id: pid, blocks, body, words }).select('id').single()
      if (error) throw error
      const p = await load()
      await db.from('lit_progress').upsert({ student_id: sid, day: g.day, ...(step ? { steps: { ...(p.steps as Record<string, unknown>), [pid]: { sent: true, at: new Date().toISOString() } } } : {}), updated_at: new Date().toISOString() })
      return json({ id: w.id, words })
    }

    if (b.action === 'aloud_url') {
      const cfg0 = await cfgOf(); if (!openNow(cfg0.timing, 15)) throw new UserError('النشاط مغلق الآن، يفتح في الوقت الذي حدّدته معلّمتك ⏰')
      const P = SPEED_TEXT[String(b.passage)] ? { id: String(b.passage), text: SPEED_TEXT[String(b.passage)] } : null; if (!P) throw new UserError('نصّ غير معروف.')
      const ext = /mp4|m4a|aac/.test(String(b.mime)) ? 'm4a' : /ogg/.test(String(b.mime)) ? 'ogg' : 'webm'
      const path = `${sid}/${P.id}-${Date.now()}.${ext}`
      const { data, error } = await db.storage.from('lit-audio').createSignedUploadUrl(path)
      if (error) throw error
      return json({ path, token: data.token })
    }
    if (b.action === 'aloud_done') {
      const P = SPEED_TEXT[String(b.passage)] ? { id: String(b.passage), text: SPEED_TEXT[String(b.passage)] } : null; if (!P) throw new UserError('نصّ غير معروف.')
      const path = String(b.path), secs = Math.round(Number(b.secs))
      if (!path.startsWith(`${sid}/`)) throw new UserError('تسجيل غير صالح.')
      if (!(secs >= 5 && secs <= 900)) throw new UserError('مدّة التسجيل غير مناسبة.')
      const g = await guard(); await db.from('lit_progress').upsert({ student_id: sid, day: g.day, updated_at: new Date().toISOString() })
      await db.from('lit_aloud').insert({ student_id: sid, class_id: st.class_id, passage_id: P.id, path, secs })
      // تنظيف: تسجيلات هذا الطالب الأقدم من ٦٠ يومًا تُحذف
      const old = new Date(Date.now() - 60 * 86400_000).toISOString()
      const { data: olds } = await db.from('lit_aloud').select('id, path').eq('student_id', sid).lt('created_at', old).not('path', 'is', null)
      if (olds?.length) {
        await db.storage.from('lit-audio').remove(olds.map((o) => o.path as string))
        await db.from('lit_aloud').update({ path: null }).in('id', olds.map((o) => o.id))
      }
      return json({ ok: true })
    }
    if (b.action === 'aloud_check') {
      // 🤖 الذكاء يستمع إلى القراءة ويقارنها بالنصّ كلمة كلمة. لا يُرسل اسم الطالب، فقط الصوت والنصّ.
      const cfg = await cfgOf()
      const P = SPEED_TEXT[String(b.passage)] ? { id: String(b.passage), text: SPEED_TEXT[String(b.passage)] } : null; if (!P) throw new UserError('نصّ غير معروف.')
      const path = String(b.path), secs = Math.round(Number(b.secs)), limit = b.limit ? Math.round(Number(b.limit)) : null
      const attempt = Math.min(20, Math.max(1, Math.round(Number(b.attempt) || 1)))
      if (!path.startsWith(`${sid}/`)) throw new UserError('تسجيل غير صالح.')
      if (!(secs >= 5 && secs <= 900)) throw new UserError('مدّة التسجيل غير مناسبة.')
      const g = await guard(); await db.from('lit_progress').upsert({ student_id: sid, day: g.day, updated_at: new Date().toISOString() })
      const words = P.text.split(/\s+/).filter((w) => /[\u0621-\u064A]/.test(w))
      const base = { student_id: sid, class_id: st.class_id, passage_id: P.id, path, secs, attempt, limit_secs: limit }
      const toTeacher = async (why: string) => { await db.from('lit_aloud').insert({ ...base, status: 'new' }); return json({ fallback: true, why }) }
      if (!cfg.aiAloud) return await toTeacher('off')
      const { data: file, error: dErr } = await db.storage.from('lit-audio').download(path)
      if (dErr || !file) throw new UserError('لم يصل التسجيل كاملًا، أعد المحاولة.')
      const mime = (file.type || 'audio/webm').split(';')[0]
      const audio = encodeBase64(new Uint8Array(await file.arrayBuffer()))
      const prompt = `أنت معلّم لغة عربيّة يستمع إلى طالب في الصفّ ${cfg.grade} يقرأ نصًّا بصوت عالٍ. قارن قراءته بالنصّ الأصليّ كلمةً كلمة بدقّة وإنصاف.
النصّ الأصليّ مقسّمًا إلى كلمات مرقّمة (ابدأ من ٠):
${words.map((w, i) => `${i}:${w}`).join(' ')}
عُدّ خطأً: حذف كلمة، أو إبدالها بكلمة أخرى، أو قراءتها قراءة تغيّر بنيتها أو معناها (حرف ناقص أو زائد أو مبدَل). ولا تعدّ خطأً: اختلاف اللهجة الخفيف، أو التوقّف القصير، أو تصحيح الطالب نفسه فورًا، أو تحريك أواخر الكلمات بغير إعراب دقيق.
إن كان التسجيل صامتًا أو غير مفهوم أو لنصّ آخر فاجعل invalid = true.
أعد JSON فقط:
{"invalid":false,"errors":[{"i":رقم الكلمة,"word":"الكلمة في النصّ","said":"ما قاله الطالب أو (حذف)","type":"حذف|إبدال|نطق|إضافة"}],"skipped_lines":false,"fluency":"متقطّعة|مقبولة|سلسة","note":"ملاحظة قصيرة مشجّعة للطالب بالفصحى (جملة أو جملتان)"}`
      let r: Record<string, unknown>
      try { r = await gemini(prompt, { pro: false, timeout: 60_000, temperature: 0.1, parts: [{ inline_data: { mime_type: mime, data: audio } }] }) }
      catch (e) { console.error('aloud ai', e instanceof QuotaError ? 'quota' : String(e)); return await toTeacher('ai') }
      const errs = (Array.isArray(r.errors) ? r.errors : []).map((x: Record<string, unknown>) => ({ i: Math.round(Number(x.i)), word: String(x.word ?? '').slice(0, 40), said: String(x.said ?? '').slice(0, 60), type: String(x.type ?? '') }))
        .filter((x: { i: number }) => x.i >= 0 && x.i < words.length).slice(0, 60)
      const wrong = new Set(errs.filter((x: { type: string }) => x.type !== 'إضافة').map((x: { i: number }) => x.i)).size
      const acc = Math.round(((words.length - wrong) / words.length) * 100)
      const allowed = Math.max(2, Math.floor(words.length * 0.04)) // ٩٦٪ دقّة على الأقلّ
      const late = limit != null && secs > limit + 2
      const invalid = !!r.invalid
      const pass = !invalid && !late && wrong <= allowed
      const wcpm = Math.round((words.length - wrong) / (secs / 60))
      await db.from('lit_aloud').insert({ ...base, status: pass ? 'passed' : 'retry', errors: errs.map((x: { i: number }) => x.i), wcpm, acc,
        ai: { errors: errs, fluency: r.fluency ?? null, note: String(r.note ?? '').slice(0, 300), invalid, late, model: r._model ?? null } })
      if (!cfg.reveal.instant) return json({ pass, invalid, late, hidden: true, secs })
      return json({ pass, invalid, late, errors: errs, wrong, allowed, acc, wcpm, secs, fluency: r.fluency ?? null, note: String(r.note ?? '') })
    }
    throw new UserError('طلب غير معروف.')
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'حدث خطأ، أعد المحاولة.'
    if (!(e instanceof UserError)) console.error(e)
    return json({ error: msg }, 400)
  }
})
