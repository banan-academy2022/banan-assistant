/**
 * ✖️➗ رحلة الضرب والقسمة — المستوى ٣ من الحساب الذهني.
 * رحلتان ورا بعض: الضرب ثم القسمة. كل رحلة ١١ محطة (جدول)، وكل جدول من ×١ لـ×١٠.
 * كل محطة ٤ خطوات: تعلّم ← تدريب (الجدول لحاله) ← مراجعة مع الجداول اللي قبل (وقت مفتوح) ← إتقان (وقت لكل سؤال).
 * نفس القواعد بدالة الخادم mental-math.
 */
export const TT_ORDER = [2, 10, 5, 3, 4, 11, 9, 6, 8, 7, 12] as const
export const TT_MULT = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const
export type TtOp = 'x' | 'd'
export type TtStep = 0 | 1 | 2 | 3
export const TT_STEPS = [
  { icon: '👀', name: 'تعلّم', hint: 'الجدول قدامك بالترتيب' },
  { icon: '✏️', name: 'تدريب', hint: 'أسئلة الجدول لحاله' },
  { icon: '🔄', name: 'مراجعة', hint: 'مع الجداول اللي قبله' },
  { icon: '🏁', name: 'إتقان', hint: 'كل سؤال بوقت محدد' },
] as const
/** تقدّم الطالب بالرحلة (محفوظ بـ mm_progress.tt) */
export interface TtProg {
  op?: TtOp
  /** ترتيب المحطة الحالية ضمن TT_ORDER */
  st?: number
  step?: TtStep
  /** محطات التخطّي المستعملة (فرصة وحدة لكل محطة) مثل "x7" */
  skip?: string[]
  /** الأخطاء لكل حقيقة: "7x8" → عدد */
  miss?: Record<string, number>
  /** خلّص الرحلتين */
  done?: boolean
}
export const TT_SIZE = { practice: 15, review: 20, mastery: 20 } as const
export const TT_PASS = { practice: 90, review: 90, mastery: 95 } as const
/** ثوانٍ للسؤال باختبار الإتقان: ٤ للرابع وتحت، ٣ للخامس وطالع */
export const ttSecs = (grade: number | null | undefined) => ((grade ?? 99) <= 4 ? 4 : 3)
/** وقت مفتوح للتعلّم والتدريب والمراجعة (سقف للحماية فقط) */
export const TT_OPEN_SECS = 30

export interface TQ { a: number; b: number; op: '×' | '÷'; t: number; k: number }
const shuffle = <T,>(xs: T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
/** حقيقة من جدول t بالمضاعف k: الضرب بترتيب عشوائي (٧×٣ أو ٣×٧)، والقسمة (t×k)÷t */
export function fact(op: TtOp, t: number, k: number, ordered = false): TQ {
  if (op === 'd') return { a: t * k, b: t, op: '÷', t, k }
  return ordered || Math.random() < 0.5 ? { a: t, b: k, op: '×', t, k } : { a: k, b: t, op: '×', t, k }
}
export const ttAnswer = (q: Pick<TQ, 'a' | 'b' | 'op'>) => (q.op === '×' ? q.a * q.b : q.a / q.b)
export const missKey = (op: TtOp, t: number, k: number) => `${t}${op}${k}`
export const tablesBefore = (st: number) => TT_ORDER.slice(0, st)

/** أسئلة كل خطوة */
export function makeTt(op: TtOp, st: number, step: TtStep, miss: Record<string, number> = {}): TQ[] {
  const t = TT_ORDER[st]
  const own = (n: number) => { const out: TQ[] = []; while (out.length < n) out.push(...shuffle([...TT_MULT]).map((k) => fact(op, t, k))); return out.slice(0, n) }
  if (step === 0) return TT_MULT.map((k) => fact(op, t, k, true))
  if (step === 1) return own(TT_SIZE.practice)
  if (step === 3) return own(TT_SIZE.mastery)
  // المراجعة: نص الأسئلة من الجدول الجديد، والنص الثاني من الجداول اللي قبله (الأكثر غلطًا أولًا).
  // بالقسمة: تقريبًا سؤال ضرب من كل ٤ من كل جداول الضرب، حتى ما ينساه.
  const prev = tablesBefore(st)
  const n = TT_SIZE.review
  if (!prev.length && op === 'x') return own(n)
  const pool: TQ[] = []
  for (const pt of prev) for (const k of TT_MULT) {
    const w = 1 + Math.min(4, miss[missKey(op, pt, k)] ?? 0)
    for (let i = 0; i < w; i++) pool.push(fact(op, pt, k))
  }
  const xs: TQ[] = []
  if (op === 'd') for (const pt of TT_ORDER) for (const k of TT_MULT) xs.push(fact('x', pt, k))
  const nX = op === 'd' ? Math.round(n / 4) : 0
  const nPrev = prev.length ? Math.round((n - nX) / 2) : 0
  const out = [...own(n - nX - nPrev), ...shuffle(pool).slice(0, nPrev), ...shuffle(xs).slice(0, nX)]
  // ما نكرر نفس السؤال
  const seen = new Set<string>(), uniq: TQ[] = []
  for (const q of out) { const key = `${q.a}${q.op}${q.b}`; if (!seen.has(key)) { seen.add(key); uniq.push(q) } }
  while (uniq.length < n) uniq.push(fact(op, t, TT_MULT[Math.floor(Math.random() * 10)]))
  return shuffle(uniq).slice(0, n)
}
/** اختبار التخطّي: كل حقائق الجدول مرة، ولا غلطة */
export const makeSkip = (op: TtOp, st: number) => shuffle(TT_MULT.map((k) => fact(op, TT_ORDER[st], k)))
