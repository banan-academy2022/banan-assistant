/**
 * الحساب الذهني — سلّم من ١٨ درجة في أربعة مستويات.
 * الأسئلة يولّدها الكود (لا ذكاء اصطناعي): مجانية، بلا حد، فورية، وإجاباتها صحيحة دائمًا.
 * هذا الملف مشترك بين موقع الطلاب (التوليد والعرض) وموقع الطاقم (الأسماء)،
 * ونسخة مختصرة من compute() و TARGET في دالة الخادم mental-math للتصحيح.
 */
export type Op = '+' | '-' | '×' | '÷' | 'ضعف' | 'نصف'
export interface MQ { a: number; b: number; op: Op; text?: string; stage: number }

export interface Stage {
  n: number; level: number; title: string; example: string
  /** ثوانٍ للسؤال: ⭐⭐⭐ عند بلوغه، والنجاح يحتاج ٩٠٪ ومتوسطًا لا يتجاوز ٢٫٥ ضعفه */
  target: number
  tip: { title: string; lines: string[] }
  gen: () => MQ
}

export const LEVELS = [
  { n: 1, title: 'منزلة واحدة', icon: '🌱', color: '#3fa36b' },
  { n: 2, title: 'منزلتان', icon: '🌿', color: '#2c8a8a' },
  { n: 3, title: 'الضرب والقسمة', icon: '⚡', color: '#c58b16' },
  { n: 4, title: 'ثلاث منازل', icon: '🚀', color: '#6b4fbf' },
]

const r = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1))
const one = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]
const q = (stage: number, a: number, op: Op, b: number, text?: string): MQ => ({ a, b, op, stage, ...(text ? { text } : {}) })

export function compute(x: { a: number; b: number; op: Op }) {
  switch (x.op) {
    case '+': return x.a + x.b
    case '-': return x.a - x.b
    case '×': return x.a * x.b
    case '÷': return x.b ? x.a / x.b : NaN
    case 'ضعف': return x.a * 2
    case 'نصف': return x.a / 2
  }
}

const NAMES = ['سامي', 'ليان', 'آدم', 'جود', 'كرم', 'سيف', 'نور', 'زين']
const THINGS = ['قلمًا', 'كرة', 'بطاقة', 'حبة تفاح', 'كتابًا', 'ملصقًا']

export const STAGES: Stage[] = [
  { n: 1, level: 1, title: 'الجمع ضمن ١٠', example: '٣ + ٤', target: 4,
    tip: { title: 'اعدد من العدد الأكبر', lines: ['في ٢ + ٧ ابدأ من ٧ وعدّ اثنين للأمام: ٨، ٩', 'تذكّر أصدقاء العشرة: ١+٩، ٢+٨، ٣+٧، ٤+٦، ٥+٥'] },
    gen: () => { const a = r(1, 8); return q(1, a, '+', r(1, 10 - a)) } },
  { n: 2, level: 1, title: 'الطرح ضمن ١٠', example: '٩ − ٥', target: 4,
    tip: { title: 'الطرح عكس الجمع', lines: ['٩ − ٥ = ؟ فكّر: ٥ + ؟ = ٩', 'الجواب ٤ لأن ٥ + ٤ = ٩'] },
    gen: () => { const a = r(3, 10); return q(2, a, '-', r(1, a - 1)) } },
  { n: 3, level: 1, title: 'تكوين العشرة (ضمن ٢٠)', example: '٨ + ٧', target: 4,
    tip: { title: 'أكمل العشرة أولًا', lines: ['٨ + ٧: الـ ٨ تحتاج ٢ لتصير ١٠', 'خذ ٢ من الـ ٧ فيبقى ٥', '١٠ + ٥ = ١٥'] },
    gen: () => { const a = r(5, 9); return q(3, a, '+', r(11 - a, 9)) } },
  { n: 4, level: 1, title: 'الطرح ضمن ٢٠', example: '١٥ − ٨', target: 5,
    tip: { title: 'انزل إلى العشرة', lines: ['١٥ − ٨: انزل ٥ لتصل إلى ١٠', 'بقي ٣ (لأن ٨ = ٥ + ٣)', '١٠ − ٣ = ٧'] },
    gen: () => { const a = r(11, 18); return q(4, a, '-', r(a - 9, 9)) } },

  { n: 5, level: 2, title: 'جمع العشرات وطرحها', example: '٤٠ + ٣٠', target: 5,
    tip: { title: 'العشرات مثل الآحاد', lines: ['٤٠ + ٣٠ مثل ٤ عشرات + ٣ عشرات', '= ٧ عشرات = ٧٠'] },
    gen: () => Math.random() < 0.5 ? (() => { const a = r(1, 8); return q(5, a * 10, '+', r(1, 9 - a) * 10) })() : (() => { const a = r(3, 9); return q(5, a * 10, '-', r(1, a - 1) * 10) })() },
  { n: 6, level: 2, title: 'منزلتان ± منزلة (بدون حمل)', example: '٣٤ + ٥', target: 5,
    tip: { title: 'اشتغل على الآحاد فقط', lines: ['٣٤ + ٥: العشرات تبقى ٣٠', 'الآحاد: ٤ + ٥ = ٩', 'الجواب ٣٩'] },
    gen: () => { const t = r(1, 9) * 10, u = r(1, 8); return Math.random() < 0.5 ? q(6, t + u, '+', r(1, 9 - u)) : q(6, t + u + 1, '-', r(1, u + 1)) } },
  { n: 7, level: 2, title: 'منزلتان ± منزلة (مع حمل واستلاف)', example: '٣٨ + ٧', target: 7,
    tip: { title: 'اقفز إلى العشرة التالية', lines: ['٣٨ + ٧: ٣٨ تحتاج ٢ لتصير ٤٠', 'بقي ٥ ← ٤٠ + ٥ = ٤٥', '٥٢ − ٦: انزل ٢ إلى ٥٠، ثم ٤ ← ٤٦'] },
    gen: () => { const t = r(1, 8) * 10, u = r(2, 9); return Math.random() < 0.5 ? q(7, t + u, '+', r(10 - u, 9)) : q(7, t + 10 + (u - 2), '-', r(u - 1, 9)) } },
  { n: 8, level: 2, title: 'منزلتان ± منزلتان', example: '٤٥ + ٢٣', target: 9,
    tip: { title: 'العشرات أولًا ثم الآحاد', lines: ['٤٥ + ٢٣: ٤٥ + ٢٠ = ٦٥', 'ثم ٦٥ + ٣ = ٦٨', '٦٧ − ٢٩: ٦٧ − ٣٠ = ٣٧ ثم أرجع ١ ← ٣٨'] },
    gen: () => { if (Math.random() < 0.5) { const a = r(12, 78); return q(8, a, '+', r(11, 99 - a)) } const a = r(31, 99); return q(8, a, '-', r(11, a - 6)) } },
  { n: 9, level: 2, title: 'المضاعفات والأنصاف', example: 'ضعف ٣٦', target: 7,
    tip: { title: 'قسّم العدد إلى عشرات وآحاد', lines: ['ضعف ٣٦ = ضعف ٣٠ + ضعف ٦ = ٦٠ + ١٢ = ٧٢', 'نصف ٨٤ = نصف ٨٠ + نصف ٤ = ٤٠ + ٢ = ٤٢'] },
    gen: () => Math.random() < 0.5 ? q(9, r(11, 49), 'ضعف', 0) : q(9, r(10, 49) * 2, 'نصف', 0) },

  { n: 10, level: 3, title: 'حقائق الضرب: ٢، ٥، ١٠', example: '٧ × ٥', target: 4,
    tip: { title: 'أنماط سهلة', lines: ['× ٢ = الضعف', '× ١٠ = أضف صفرًا: ٧ × ١٠ = ٧٠', '× ٥ = نصف × ١٠: ٧ × ٥ = نصف ٧٠ = ٣٥'] },
    gen: () => { const f = one([2, 5, 10]), x = r(2, 10); return Math.random() < 0.5 ? q(10, x, '×', f) : q(10, f, '×', x) } },
  { n: 11, level: 3, title: 'حقائق الضرب: ٣، ٤، ٦', example: '٦ × ٤', target: 4,
    tip: { title: 'ابنِ على ما تعرفه', lines: ['× ٤ = ضعف الضعف: ٧ × ٤ = ١٤ ثم ٢٨', '× ٦ = × ٥ ثم أضف مرة: ٦ × ٧ = ٣٥ + ٧ = ٤٢', '× ٣ = × ٢ + مرة: ٨ × ٣ = ١٦ + ٨ = ٢٤'] },
    gen: () => { const f = one([3, 4, 6]), x = r(2, 10); return Math.random() < 0.5 ? q(11, x, '×', f) : q(11, f, '×', x) } },
  { n: 12, level: 3, title: 'حقائق الضرب: ٧، ٨، ٩', example: '٨ × ٧', target: 5,
    tip: { title: 'حيل الأعداد الكبيرة', lines: ['× ٩ = × ١٠ ثم اطرح مرة: ٩ × ٦ = ٦٠ − ٦ = ٥٤', '× ٨ = ضعف ضعف الضعف: ٨ × ٧ ← ١٤ ← ٢٨ ← ٥٦', '٧ × ٨ = ٥٦ مثل ٥، ٦، ٧، ٨'] },
    gen: () => { const f = one([7, 8, 9]), x = r(3, 10); return Math.random() < 0.5 ? q(12, x, '×', f) : q(12, f, '×', x) } },
  { n: 13, level: 3, title: 'القسمة عكس الضرب', example: '٥٦ ÷ ٨', target: 5,
    tip: { title: 'اسأل: كم مرة؟', lines: ['٥٦ ÷ ٨ = ؟ فكّر: ٨ × ؟ = ٥٦', 'الجواب ٧ لأن ٨ × ٧ = ٥٦'] },
    gen: () => { const d = r(2, 9), x = r(2, 10); return q(13, d * x, '÷', d) } },

  { n: 14, level: 4, title: 'المئات والعشرات', example: '٤٥٠ + ٣٠', target: 6,
    tip: { title: 'المئات مثل الآحاد', lines: ['٣٠٠ + ٤٠٠ مثل ٣ + ٤ مئات = ٧٠٠', '٤٥٠ + ٣٠: المئات ثابتة، ٥٠ + ٣٠ = ٨٠ ← ٤٨٠'] },
    gen: () => one([
      () => { const a = r(1, 8); return q(14, a * 100, '+', r(1, 9 - a) * 100) },
      () => { const a = r(3, 9); return q(14, a * 100, '-', r(1, a - 1) * 100) },
      () => { const h = r(1, 9) * 100, t = r(1, 7); return q(14, h + t * 10, '+', r(1, 9 - t) * 10) },
      () => { const h = r(1, 9) * 100, t = r(3, 9); return q(14, h + t * 10, '-', r(1, t - 1) * 10) },
    ])() },
  { n: 15, level: 4, title: 'ثلاث منازل ± منزلتين', example: '٢٤٥ + ٣٨', target: 10,
    tip: { title: 'جزّئ العدد الثاني', lines: ['٢٤٥ + ٣٨: ٢٤٥ + ٣٠ = ٢٧٥', 'ثم ٢٧٥ + ٨ = ٢٨٣', 'أو: ٢٤٥ + ٤٠ = ٢٨٥ ثم أرجع ٢ ← ٢٨٣'] },
    gen: () => { if (Math.random() < 0.5) { const a = r(110, 860); return q(15, a, '+', r(12, 99)) } const a = r(150, 990); return q(15, a, '-', r(12, 99)) } },
  { n: 16, level: 4, title: 'الضرب في ١٠ و١٠٠', example: '٣٧ × ١٠', target: 5,
    tip: { title: 'كل منزلة تتحرك خطوة', lines: ['× ١٠: كل رقم ينتقل منزلة للأعلى ← ٣٧ × ١٠ = ٣٧٠', '× ١٠٠: منزلتين ← ٤ × ١٠٠ = ٤٠٠', 'والقسمة على ١٠ عكسها: ٦٥٠ ÷ ١٠ = ٦٥'] },
    gen: () => one([
      () => q(16, r(2, 99), '×', 10),
      () => q(16, r(2, 9), '×', 100),
      () => q(16, r(2, 99) * 10, '÷', 10),
    ])() },
  { n: 17, level: 4, title: 'منزلتان × منزلة', example: '٢٣ × ٤', target: 10,
    tip: { title: 'وزّع: العشرات ثم الآحاد', lines: ['٢٣ × ٤ = (٢٠ × ٤) + (٣ × ٤)', '= ٨٠ + ١٢ = ٩٢'] },
    gen: () => q(17, r(12, 49), '×', r(2, 9)) },
  { n: 18, level: 4, title: 'مسائل كلامية ذهنية', example: '«مع سامي ٤٥ قلمًا…»', target: 15,
    tip: { title: 'اقرأ ← حدّد العملية ← احسب ذهنيًا', lines: ['ابحث عن كلمات العملية: «أعطى» طرح، «اشترى المزيد» جمع، «كل واحد» ضرب أو قسمة', 'ثم استعمل الطرق التي تعلّمتها'] },
    gen: () => {
      const n = one(NAMES), m = one(NAMES.filter((x) => x !== n)), t = one(THINGS)
      return one([
        () => { const a = r(23, 78), b = r(12, 99 - a); return q(18, a, '+', b, `مع ${n} ${a} ${t}، وحصل على ${b} أخرى. كم أصبح معه؟`) },
        () => { const a = r(40, 95), b = r(12, a - 8); return q(18, a, '-', b, `مع ${n} ${a} ${t}، أعطى ${m} ${b} منها. كم بقي معه؟`) },
        () => { const a = r(3, 9), b = r(3, 9); return q(18, a, '×', b, `في الصف ${a} طاولات، على كل طاولة ${b} طلاب. كم طالبًا في الصف؟`) },
        () => { const d = r(2, 6), x = r(3, 9); return q(18, d * x, '÷', d, `وزّع ${n} ${d * x} حلوى على ${d} أصدقاء بالتساوي. كم نصيب كل واحد؟`) },
        () => { const p = r(12, 35), k = r(2, 4); return q(18, p, '×', k, `ثمن الدفتر ${p} شيكلًا. كم ثمن ${k} دفاتر؟`) },
      ])()
    } },
]

export const MAX_STAGE = STAGES.length
export const stageOf = (n: number) => STAGES[Math.min(MAX_STAGE, Math.max(1, n)) - 1]
export const ROUND = 20
export const REVIEW = 4

/** جولة: أسئلة الدرجة + مراجعة من الدرجات السابقة (الأقرب أكثر)، بلا تكرار. الطول يحدده المعلم (١٠–٣٠) */
export function makeRound(stage: number, size = ROUND): MQ[] {
  const ROUND = size, REVIEW = size >= 15 ? 4 : 2
  const out: MQ[] = []
  const seen = new Set<string>()
  const push = (x: MQ) => { const k = `${x.a}${x.op}${x.b}${x.text ?? ''}`; if (seen.has(k)) return false; seen.add(k); out.push(x); return true }
  const rev = stage > 1 ? REVIEW : 0
  for (let i = 0, tries = 0; out.length < ROUND - rev && tries < 400; tries++) if (push(stageOf(stage).gen())) i++
  for (let tries = 0; out.length < ROUND && tries < 400; tries++) {
    const back = Math.max(1, stage - r(1, Math.min(3, stage - 1)))
    push(stageOf(back).gen())
  }
  // نخلط المراجعة مع أسئلة الدرجة
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]] }
  return out
}

/** نص السؤال للعرض */
export function show(x: MQ, N: (n: number) => string) {
  if (x.text) return x.text.replace(/\d+/g, (m) => N(Number(m)))
  if (x.op === 'ضعف') return `ضعف ${N(x.a)}`
  if (x.op === 'نصف') return `نصف ${N(x.a)}`
  return `${N(x.a)} ${x.op === '-' ? '−' : x.op} ${N(x.b)}`
}

/**
 * ثلاث نجوم = ثلاثة مستويات وقت لكل درجة: ⭐ تعلّم ← ⭐⭐ إتقان ← ⭐⭐⭐ طلاقة.
 * وقت السؤال = الهدف × المعامل (الدرجة الأولى: ١٠ ← ٦ ← ٤ ثوانٍ). النجمة تُؤخذ بنسبة الإتقان (٩٠٪) ضمن وقتها.
 * نفس الأرقام في دالة الخادم mental-math.
 */
/** ثوانٍ للسؤال لكل درجة: [⭐ تعلّم، ⭐⭐ إتقان، ⭐⭐⭐ طلاقة] — تراعي التفكير + كتابة الجواب بالتابلت (رقم/رقمان/ثلاثة) + القراءة في المسائل الكلامية */
export const TIER_SECS: Record<number, [number, number, number]> = {
  1: [10, 6, 4], 2: [10, 6, 4], 3: [12, 7, 5], 4: [12, 8, 5],
  5: [10, 6, 4], 6: [10, 7, 5], 7: [15, 10, 7], 8: [20, 13, 9], 9: [15, 10, 7],
  10: [10, 6, 4], 11: [12, 7, 5], 12: [12, 8, 5], 13: [12, 8, 5],
  14: [12, 8, 6], 15: [25, 16, 10], 16: [10, 7, 5], 17: [25, 16, 10], 18: [40, 25, 15],
}
export const TIER_NAME = ['تعلّم', 'إتقان', 'طلاقة'] as const
/** وقت السؤال: tier ١–٣، و٠ = اختبار العبور (بين الإتقان والطلاقة، لأن خلط الأنواع يحتاج لحظة تفكير إضافية) */
export const qSecs = (stage: number, tier: number) => { const t = TIER_SECS[stage] ?? [10, 6, 4]; return tier >= 1 && tier <= 3 ? t[tier - 1] : Math.round((t[1] + t[2]) / 2) }
export const gateKey = (lv: number) => 'g' + lv
export const stagesOf = (lv: number) => STAGES.filter((s) => s.level === lv)
/** نجوم الدرجات فقط (بدون مفاتيح اختبارات العبور) */
export const starOf = (stars: Record<string, number> | undefined, n: number) => stars?.[String(n)] ?? 0
export const starSum = (stars: Record<string, number> | undefined) => Object.entries(stars ?? {}).filter(([k]) => /^\d+$/.test(k)).reduce((a, [, v]) => a + v, 0)
export const gateReady = (stars: Record<string, number> | undefined, lv: number) => stagesOf(lv).every((s) => starOf(stars, s.n) >= 3)
export const gatePassed = (stars: Record<string, number> | undefined, lv: number) => (stars?.[gateKey(lv)] ?? 0) > 0

/**
 * الدرجات المفتوحة لطالب: ما فتحته المعلمة للصف، وفوقه تلقائيًا:
 * ⭐⭐⭐ في درجة تفتح التي بعدها في نفس المستوى، والنجاح في اختبار العبور يفتح أول درجة في المستوى التالي.
 * نفس المنطق في دالة الخادم.
 */
export function openFor(classOpen: number[], stars: Record<string, number> | undefined): number[] {
  const s = new Set(classOpen)
  s.add(1)
  for (const lv of LEVELS) {
    const ns = stagesOf(lv.n).map((x) => x.n)
    if (lv.n > 1 && gatePassed(stars, lv.n - 1)) s.add(ns[0])
    for (let k = 1; k < ns.length; k++) if (s.has(ns[k - 1]) && starOf(stars, ns[k - 1]) >= 3) s.add(ns[k])
  }
  return [...s].sort((a, b) => a - b)
}

/** جولة اختبار العبور: أسئلة موزّعة بالتساوي على كل درجات المستوى، مخلوطة */
export function makeGate(lv: number, size = ROUND): MQ[] {
  const ss = stagesOf(lv), out: MQ[] = [], seen = new Set<string>()
  for (let k = 0, tries = 0; out.length < size && tries < 600; tries++) {
    const x = ss[k % ss.length].gen(), key = `${x.a}${x.op}${x.b}${x.text ?? ''}`
    if (seen.has(key)) continue
    seen.add(key); out.push(x); k++
  }
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]] }
  return out
}

/** النجوم والنجاح (القاعدة القديمة — محفوظة للتوافق) */
export function judge(stage: number, correct: number, total: number, avgMs: number) {
  const t = stageOf(stage).target * 1000
  const passed = total > 0 && correct / total >= 0.9 && avgMs <= t * 2.5
  const stars = !passed ? 0 : avgMs <= t ? 3 : avgMs <= t * 1.6 ? 2 : 1
  return { passed, stars }
}
