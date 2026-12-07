// نسخة من supabase/functions/student-api/grade.ts — تُستخدم لعرض نص الأسئلة في صفحة النتائج. حدّث الاثنين معًا.
// تحويل محتوى المادة إلى أسئلة يحلّها الطالب، وتصحيحها تلقائيًا.
// - toQuestions: كل الأسئلة مع الإجابات (للخادم فقط)
// - publicQuestions: نفس الأسئلة دون أي إجابة (تُرسل للطالب)
// - grade: يصحّح إجابات الطالب ويعيد العلامة والتفاصيل

// deno-lint-ignore no-explicit-any
type Any = any
export interface Q {
  id: string; type: 'mcq' | 'tf' | 'fill' | 'text' | 'order' | 'match' | 'short' | 'pick'
  q: string; options?: string[]; items?: string[]; left?: string[]; right?: string[]
  answer?: unknown; points: number; section?: string; stage?: string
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
      const items = Array.isArray(s.items) ? s.items : []
      const n = s.type === 'match' ? 1 : Math.max(1, items.length)
      const each = Number(s.marks) > 0 ? Number(s.marks) / n : 1
      const sec = s.title || ''
      if (s.type === 'match' && Array.isArray(s.pairs) && s.pairs.length) {
        out.push({ id: `s${si}`, type: 'match', q: s.instructions || s.title || 'صِل كل عبارة بما يناسبها', left: s.pairs.map((p: Any) => String(p.a)), right: s.pairs.map((p: Any) => String(p.b)), answer: s.pairs.map((p: Any) => String(p.b)), points: Number(s.marks) > 0 ? Number(s.marks) : s.pairs.length, section: sec })
        return
      }
      items.forEach((it: Any, ii: number) => {
        const id = `s${si}-${ii}`
        if (s.type === 'mcq' && Array.isArray(it.options)) out.push({ id, type: 'mcq', q: it.q, options: it.options.map(String), answer: Number(it.answer), points: each, section: sec })
        else if (s.type === 'tf') out.push({ id, type: 'tf', q: it.q, answer: !!it.answer, points: each, section: sec })
        else if (s.type === 'fill') out.push({ id, type: 'text', q: it.q, answer: String(it.answer ?? ''), points: each, section: sec })
        else if (s.type === 'pick') out.push({ id, type: 'pick', q: it.q, answer: (Array.isArray(it.answer) ? it.answer : [it.answer]).map(String), points: each, section: sec })
        else if (s.type === 'short') out.push({ id, type: 'short', q: it.q, answer: String(it.answer ?? ''), points: each, section: sec })
      })
    })
  }
  if (Array.isArray(c?.levels)) {
    c.levels.forEach((l: Any, li: number) => (l.questions ?? []).forEach((it: Any, ii: number) => {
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
    ...(q.options ? { options: q.options } : {}),
    ...(q.type === 'order' ? { items: shuffle(q.items!) } : {}),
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
    else if (q.type === 'order') ok = Array.isArray(a) && a.length === q.items!.length && a.every((x, i) => String(x) === q.items![i])
    else if (q.type === 'match') {
      const right = q.answer as string[]
      const hits = Array.isArray(a) ? right.filter((r, i) => String(a[i] ?? '') === r).length : 0
      got = (hits / right.length) * q.points
      ok = hits === right.length
    } else if (q.type === 'short') { ok = null; review = true }
    if (q.type !== 'match') got = ok ? q.points : 0
    if (q.type !== 'short') { score += got; max += q.points } else max += q.points
    detail[q.id] = { ok, got: Math.round(got * 100) / 100, of: q.points }
  }
  return { score: Math.round(score * 100) / 100, max: Math.round(max * 100) / 100, review, detail }
}
