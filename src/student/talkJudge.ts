/** فهم الجواب: متساهل عمدًا، لأن الجهاز يخطئ في بعض الكلمات. لا يحكم على اللفظ. */
export const wordsOf = (t: string) => t.toLowerCase().replace(/[’‘]/g, "'").replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean)
/** كلمتان متقاربتان: footboard تُحسب football */
export function near(a: string, b: string): boolean {
  if (a === b) return true
  if (Math.min(a.length, b.length) < 5) return false
  const d = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let x = 1; x <= a.length; x++) { let p = d[0]; d[0] = x; for (let y = 1; y <= b.length; y++) { const t = d[y]; d[y] = Math.min(d[y] + 1, d[y - 1] + 1, p + (a[x - 1] !== b[y - 1] ? 1 : 0)); p = t } }
  return d[b.length] <= 2
}
export const has = (text: string, k: string) => { const w = wordsOf(text), ks = k.split('|'); return w.some((x) => ks.some((y) => near(x, y))) }
export const judge = (text: string, k?: string) => { const w = wordsOf(text); return { n: w.length, full: w.length >= 4, topic: !k || has(text, k), more: w.length >= 9 || /\b(because|but|so|then|when|with|and)\b/.test(w.join(' ')) } }
/** كم قال من الجملة التي يعيدها (٠ إلى ١) */
export function said(text: string, line: string): number { const w = wordsOf(text), l = wordsOf(line); return l.length ? l.filter((x) => w.some((y) => near(y, x))).length / l.length : 1 }
