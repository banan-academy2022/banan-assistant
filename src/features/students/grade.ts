// نسخة من supabase/functions/student-api/grade.ts — تُستخدم لعرض نص الأسئلة في صفحة النتائج. حدّث الاثنين معًا.
// تحويل محتوى المادة إلى أسئلة يحلّها الطالب، وتصحيحها تلقائيًا.
// - toQuestions: كل الأسئلة مع الإجابات (للخادم فقط)
// - publicQuestions: نفس الأسئلة دون أي إجابة (تُرسل للطالب)
// - grade: يصحّح إجابات الطالب ويعيد العلامة والتفاصيل

// deno-lint-ignore no-explicit-any
type Any = any
export interface Q {
  id: string; type: 'mcq' | 'tf' | 'fill' | 'text' | 'order' | 'match' | 'short' | 'pick' | 'dict'
  say?: string; skill?: string
  q: string; options?: string[]; items?: string[]; left?: string[]; right?: string[]
  answer?: unknown; points: number; section?: string; stage?: string; img?: string
}

const norm = (s: unknown) => String(s ?? '').normalize('NFKC')
  .replace(/[ً-ْٰـ]/g, '') // التشكيل والتطويل
  .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase()

export function toQuestions(c: Any): Q[] {
  const out: Q[] = []
  if (Array.isArray(c?.sections)) {
    c.sections.forEach((s: Any, si: number) => {
      if (s?.removed) return // سؤال أو قسم حذفته المعلمة: يبقى مكانه حتى لا تختلط إجابات الطلاب، ولا يُعرض ولا يُصحَّح
      const items = Array.isArray(s.items) ? s.items : []
      const n = s.type === 'match' ? 1 : Math.max(1, items.filter((x: Any) => !x?.removed).length)
      const each = Number(s.marks) > 0 ? Number(s.marks) / n : 1
      const sec = s.title || ''
      if (s.type === 'match' && Array.isArray(s.pairs) && s.pairs.length) {
        out.push({ id: `s${si}`, type: 'match', q: s.instructions || s.title || 'صِل كل عبارة بما يناسبها', left: s.pairs.map((p: Any) => String(p.a)), right: s.pairs.map((p: Any) => String(p.b)), answer: s.pairs.map((p: Any) => String(p.b)), points: Number(s.marks) > 0 ? Number(s.marks) : s.pairs.length, section: sec })
        return
      }
      items.forEach((it: Any, ii: number) => {
        if (it?.removed) return
        const id = `s${si}-${ii}`
        if (s.type === 'mcq' && Array.isArray(it.options)) out.push({ id, type: 'mcq', q: it.q, options: it.options.map(String), answer: Number(it.answer), points: each, section: sec })
        else if (s.type === 'tf') out.push({ id, type: 'tf', q: it.q, answer: !!it.answer, points: each, section: sec })
        else if (s.type === 'fill') { // الفراغ: إن وُجدت خيارات صحيحة يظهر كاختيارات على الجهاز بدل الكتابة
          const raw: string[] = Array.isArray(it.options) ? it.options.map(String) : []
          const rot = [...String(it.q ?? '')].reduce((x, c) => x + c.charCodeAt(0), 0) % Math.max(1, raw.length) // ترتيب ثابت غير متوقَّع
          const opts = raw.slice(rot).concat(raw.slice(0, rot))
          const k = opts.findIndex((o: string) => norm(o) === norm(it.answer))
          if (opts.length >= 2 && k >= 0) out.push({ id, type: 'fill', q: it.q, options: opts, answer: k, points: each, section: sec })
          else out.push({ id, type: 'text', q: it.q, answer: String(it.answer ?? ''), points: each, section: sec })
        }
        else if (s.type === 'pick') out.push({ id, type: 'pick', q: it.q, answer: (Array.isArray(it.answer) ? it.answer : [it.answer]).map(String), points: each, section: sec })
        else if (s.type === 'dict' && it.answer) out.push({ id, type: 'dict', q: 'اكتب ما تسمعه', say: String(it.say ?? it.answer), answer: String(it.answer), points: each, section: sec })
        else if (s.type === 'order' && Array.isArray(it.items) && it.items.length >= 2) out.push({ id, type: 'order', q: it.q || 'رتّب الكلمات لتكوّن جملة مفيدة', items: it.items.map(String), answer: it.items.map(String), points: each, section: sec })
        else if (s.type === 'short') out.push({ id, type: 'short', q: it.q, answer: String(it.answer ?? ''), points: each, section: sec })
      })
    })
  }
  // المهارة التي يقيسها كل سؤال (للتقارير التشخيصية)
  if (Array.isArray(c?.sections)) for (const q of out) {
    const m = q.id.match(/^s(\d+)(?:-(\d+))?$/)
    if (!m) continue
    const sec = c.sections[Number(m[1])], it = m[2] != null ? sec?.items?.[Number(m[2])] : null
    const sk = String(it?.skill ?? sec?.skill ?? '').trim()
    if (sk) q.skill = sk.slice(0, 60)
    const im = String(it?.img ?? '')
    if (/^https:\/\//.test(im)) q.img = im.slice(0, 500)
  }
  if (Array.isArray(c?.levels)) {
    c.levels.forEach((l: Any, li: number) => (l.questions ?? []).forEach((it: Any, ii: number) => {
      if (it?.removed) return
      const id = `l${li}-${ii}`, sec = l.name || ''
      if ((it.type === 'mcq' || it.type === 'fill') && Array.isArray(it.options) && it.options[it.answer] != null)
        out.push({ id, type: it.type === 'fill' ? 'fill' : 'mcq', q: it.q, options: it.options.map(String), answer: Number(it.answer), points: 1, section: sec, stage: it.stage })
      else if (it.type === 'tf') out.push({ id, type: 'tf', q: it.q, answer: !!it.answer, points: 1, section: sec })
      else if (it.type === 'order' && Array.isArray(it.items) && it.items.length >= 2) out.push({ id, type: 'order', q: it.q, items: it.items.map(String), answer: it.items.map(String), points: 1, section: sec })
    }))
  }
  return out
}

function shuffle<T>(a: T[]): T[] { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

export function publicQuestions(qs: Q[]) {
  return qs.map((q) => ({
    id: q.id, type: q.type, q: q.q, points: q.points, section: q.section, stage: q.stage,
    ...(q.img ? { img: q.img } : {}),
    ...(q.options ? { options: q.options } : {}),
    ...(q.type === 'order' ? { items: shuffle(q.items!) } : {}),
    ...(q.type === 'dict' ? { say: q.say } : {}),
    ...(q.type === 'match' ? { left: q.left, right: shuffle(q.right!) } : {}),
  }))
}

export function grade(qs: Q[], answers: Record<string, unknown>) {
  let score = 0, max = 0, review = false
  const detail: Record<string, { ok: boolean | null; got: number; of: number }> = {}
  for (const q of qs) {
    const a = answers?.[q.id]
    let got = 0, ok: boolean | null = false
    if (q.type === 'mcq' || q.type === 'fill') ok = Number(a) === q.answer
    else if (q.type === 'tf') ok = a === q.answer
    else if (q.type === 'text') ok = !!norm(a) && norm(a) === norm(q.answer)
    else if (q.type === 'pick') { // كلمة يضغطها الطالب في النص؛ نتسامح مع حروف العطف والجر و«ال» الملتصقة
      const core = (x: unknown) => norm(x).replace(/\s+/g, '').replace(/^(و|ف)?(ب|ل|ك)?(ال)?/, '')
      const g = norm(a).replace(/\s+/g, '')
      ok = !!g && (q.answer as string[]).some((x) => { const n = norm(x).replace(/\s+/g, ''); return n === g || (core(x).length >= 2 && core(x) === core(a)) })
    }
    else if (q.type === 'dict') { // الإملاء: علامة جزئية بعدد الكلمات المكتوبة صحيحة وبترتيبها (الهمزات والتاء والألف تُحسب)
      const words = (x: unknown) => String(x ?? '').normalize('NFKC').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean)
      const e = words(q.answer), g = words(a)
      const L = Array.from({ length: e.length + 1 }, () => new Array(g.length + 1).fill(0))
      for (let i = 1; i <= e.length; i++) for (let j = 1; j <= g.length; j++) L[i][j] = e[i - 1] === g[j - 1] ? L[i - 1][j - 1] + 1 : Math.max(L[i - 1][j], L[i][j - 1])
      const frac = e.length ? L[e.length][g.length] / Math.max(e.length, g.length) : 0
      got = frac * q.points
      ok = frac === 1
    }
    else if (q.type === 'order') ok = Array.isArray(a) && a.length === q.items!.length && a.every((x, i) => String(x) === q.items![i])
    else if (q.type === 'match') {
      const right = q.answer as string[]
      const hits = Array.isArray(a) ? right.filter((r, i) => String(a[i] ?? '') === r).length : 0
      got = (hits / right.length) * q.points
      ok = hits === right.length
    } else if (q.type === 'short') { ok = null; review = true }
    if (q.type !== 'match' && q.type !== 'dict') got = ok ? q.points : 0
    if (q.type !== 'short') { score += got; max += q.points } else max += q.points
    detail[q.id] = { ok, got: Math.round(got * 100) / 100, of: q.points }
  }
  return { score: Math.round(score * 100) / 100, max: Math.round(max * 100) / 100, review, detail }
}

/* ---------- الأسئلة المفتوحة: تصحيح بالذكاء الاصطناعي حسب الإجابة النموذجية، والمعلمة تعدّل متى شاءت ---------- */
export type Mark = { ok: boolean | null; got: number; of: number; ai?: boolean; manual?: boolean; why?: string }
/** يدمج علامات الأسئلة المفتوحة (من الذكاء الاصطناعي أو من التسليم السابق) ويعيد حساب المجموع */
export function settle(qs: Q[], answers: Record<string, unknown>, detail: Record<string, Mark>, ai: Record<string, { got: number; why?: string }> | null, keep: Record<string, Mark> = {}) {
  for (const q of qs) {
    const k = keep[q.id] ?? (detail[q.id]?.manual ? detail[q.id] : undefined)
    if (k && (k.manual || (q.type === 'short' && k.ai))) { detail[q.id] = { ...k, of: q.points, got: Math.min(q.points, Number(k.got) || 0) }; continue }
    if (q.type !== 'short') continue
    const ans = String(answers?.[q.id] ?? '').trim()
    if (!ans) { detail[q.id] = { ok: false, got: 0, of: q.points }; continue }
    const r = ai?.[q.id]
    if (r) {
      const got = Math.max(0, Math.min(q.points, Math.round((Number(r.got) || 0) * 2) / 2))
      detail[q.id] = { ok: got >= q.points, got, of: q.points, ai: true, why: r.why ? String(r.why).slice(0, 120) : undefined }
    }
  }
  let score = 0, max = 0, review = false
  for (const q of qs) {
    const d = detail[q.id]
    max += q.points
    if (q.type === 'short' && (!d || d.ok === null)) review = true
    else score += Number(d?.got) || 0
  }
  return { score: Math.round(score * 100) / 100, max: Math.round(max * 100) / 100, review, detail }
}
/** الأسئلة المفتوحة التي تحتاج تصحيحًا آليًا (بلا أي بيانات عن الطالب: نص السؤال والإجابة النموذجية وإجابته فقط) */
export function shortItems(qs: Q[], answers: Record<string, unknown>, prefix = '') {
  return qs.filter((q) => q.type === 'short' && String(answers?.[q.id] ?? '').trim())
    .map((q) => ({ k: prefix + q.id, q: q.q, model: String(q.answer ?? ''), ans: String(answers[q.id]).slice(0, 1500), of: q.points }))
}

/** ترقيم متل ورقة الامتحان: السؤال الرئيسي ٤ وفروعه ٤.١، ٤.٢… (نفس ترقيم شاشة الطالب) */
export function qLabels(qs: { id: string; section?: string }[], fmt: (n: number) => string = (n) => n.toLocaleString('ar-EG')): string[] {
  const key = (x: { id: string; section?: string }) => (x.section ? 'T|' + x.section : x.id.split('-')[0])
  const lab: string[] = []
  let g = 0, prev = '', j = 0
  // عدد فروع كل سؤال رئيسي متتالي
  const runs: number[] = []
  qs.forEach((x, k) => { if (k === 0 || key(x) !== key(qs[k - 1])) runs.push(1); else runs[runs.length - 1]++ })
  let r = -1
  qs.forEach((x, k) => {
    if (k === 0 || key(x) !== prev) { g++; j = 0; r++ }
    j++; prev = key(x)
    lab[k] = runs[r] === 1 ? fmt(g) : `${fmt(g)}.${fmt(j)}`
  })
  return lab
}
