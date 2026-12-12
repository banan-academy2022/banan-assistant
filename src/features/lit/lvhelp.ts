/** أدوات بناء محتوى المستويات (مشتركة بين ملفّات المستويات) */
import type { JItem, JItemId } from './journey'
export const M = (q: string, o: string[]): JItem => ({ t: 'mcq', q, o })
export const PQ = (p: string, q: string, o: string[]): JItem => ({ t: 'pq', p, q, o })
export const ODD = (s: string[], x: number, q = '🔎 اضغط على الكلمة العامّيّة:'): JItem => ({ t: 'odd', q, s, x })
export const ORD = (s: string[], q = `رتّب الكلمات لتكوّن جملة فصيحة تبدأ بـ«${s[0]}»:`): JItem => ({ t: 'order', q, s })
export const GAP = (text: string, box: string[], a: string[], q = 'أكمل الفراغ بالكلمة المناسبة:'): JItem => ({ t: 'gap', q, text, box, a })
export const OP = (p: string, q: string, kw: string[][], min: number, model: string): JItem => ({ t: 'open', p, q, kw, min, model })
export const RW = (colloq: string, a: string[]): JItem => ({ t: 'rw', q: `اكتب الجملة بالفصحى: «${colloq}»`, a })
export const SAY = (say: string, o: string[]): JItem => ({ t: 'say', say, o, q: '🔊 اسمع الكلمة واختر كتابتها الصحيحة:' })
export const DICT = (say: string, a: string): JItem => ({ t: 'dict', say, a })
export const EXT = (p: string | undefined, q: string, s: string, a: string[]): JItem => ({ t: 'ext', ...(p ? { p } : {}), q, s, a })
export const U = (w: string, kw: string[], model: string): JItem => ({ t: 'open', q: `اكتب جملة مفيدة من عندك فيها كلمة «${w}».`, kw: [kw], min: 4, model })
export function mk(s: string, n: number, sets: JItem[][], test: JItem[]) {
  let k = 0
  const id = (it: JItem) => ({ ...it, id: `l${s}${n}-${k++}` }) as JItemId
  return { sets: sets.map((x) => x.map(id)), test: test.map(id) }
}
