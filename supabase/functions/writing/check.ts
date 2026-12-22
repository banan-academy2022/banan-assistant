// مسارات بنان: تصحيح السؤال، والنسخة التي تصل للطالب (بلا إجابة)
// deno-lint-ignore no-explicit-any
type Any = any
export interface Item { id: number; station_id: number; level: string; kind: string; concept: string | null; body: Any }
const shuffle = <T>(a: T[]): T[] => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

/** مكان العنصر في شكل فن يُحسب من المجموعتين نفسيهما، لا من جواب مكتوب */
export const regionOf = (b: Any, t: string) => { const A = (b.A ?? []).includes(t), B = (b.B ?? []).includes(t); return A ? (B ? 'ab' : 'a') : B ? 'b' : 'o' }

export function solution(it: Item): unknown {
  const b = it.body
  switch (it.kind) {
    case 'choice': case 'tf': return b.answer
    case 'sort': return Object.fromEntries(b.items.map((x: Any) => [x.t, x.b]))
    case 'order': return b.items
    case 'place': return Object.fromEntries(b.items.map((t: string) => [t, regionOf(b, t)]))
    case 'color': return b.answer
  }
  return null
}

export function check(it: Item, v: Any): { ok: boolean; why: string } {
  const b = it.body, sol = solution(it) as Any
  if (it.kind === 'choice') return { ok: Number(v) === b.answer, why: b.why?.[String(v)] ?? '' }
  if (it.kind === 'tf') return { ok: v === b.answer, why: '' }
  if (it.kind === 'order') return { ok: Array.isArray(v) && v.length === sol.length && v.every((x, i) => String(x) === sol[i]), why: '' }
  if (it.kind === 'color') {
    const a = Array.isArray(v) ? [...new Set(v.map(String))] : []
    const ok = a.length === sol.length && sol.every((r: string) => a.includes(r))
    return { ok, why: !ok && a.length < sol.length && a.every((r) => sol.includes(r)) ? 'ما لوّنته صحيح، لكن بقيت منطقة لم تلوّنها.' : '' }
  }
  if (it.kind === 'sort' || it.kind === 'place') {
    const bad = Object.keys(sol).filter((t) => String(v?.[t] ?? '') !== String(sol[t]))
    return { ok: !bad.length, why: bad.map((t) => b.why?.[t]).filter(Boolean).slice(0, 2).join(' ') }
  }
  return { ok: false, why: '' }
}

export function publicItem(it: Item) {
  const b = it.body, o: Any = { id: it.id, kind: it.kind, q: b.q }
  if (it.kind === 'choice') o.options = shuffle(b.options.map((t: string, i: number) => ({ i, t })))
  if (it.kind === 'sort') { o.bins = b.bins; o.items = shuffle(b.items.map((x: Any) => x.t)) }
  if (it.kind === 'order') { let s = shuffle(b.items as string[]); if (s.join('|') === b.items.join('|')) s = s.reverse(); o.items = s }
  if (it.kind === 'place') { o.names = b.names; o.items = shuffle(b.items) }
  if (it.kind === 'color') o.names = b.names
  if (b.show) o.show = b.show
  return o
}
