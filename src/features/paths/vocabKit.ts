/** 🖼️ صور «كلماتي بالإنجليزية» وأصواتها: ملف لكل موضوع في public/voc، يُنزَّل عند الحاجة. */
import { TOPICS } from './vocabData'
import type { VTopic } from './vocabData'
import { player, vocBase } from './readText'

/** يُرفع مع كل تغيير في ملفات public/voc */
const VER = 1
export interface VW { w: string; ar: string; s: string; sar: string; t: string }
export const WORDS = new Map<string, VW>(TOPICS.flatMap((t) => t.w.map(([w, ar, s, sar]) => [w, { w, ar, s, sar, t: t.id }] as [string, VW])))
export const topicOf = (id: string): VTopic => TOPICS.find((t) => t.id === id)!
export const LEVELS = ['حولي', 'بيتي وطعامي', 'الناس والمدينة', 'العالم من حولي']
export const lessonName = (id: string) => { const [t, n] = id.split('.'), T = topicOf(t); return id === 'review' || !T ? 'مراجعة كلماتي' : Math.ceil(T.w.length / 5) > 1 ? `${T.ar} (${String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])})` : T.ar }
const memo = new Map<string, Promise<unknown>>()
const get = <T,>(f: string): Promise<T> => { let p = memo.get(f); if (!p) { p = fetch(`${vocBase()}${f}?v=${VER}`).then((r) => { if (!r.ok) throw new Error(f); return r.json() }); p.catch(() => memo.delete(f)); memo.set(f, p) } return p as Promise<T> }
const files = new Map<string, Promise<string>>()
const sound = (t: string) => { let p = files.get(t); if (!p) { p = fetch(`${vocBase()}${t}.mp3?v=${VER}`).then((r) => { if (!r.ok) throw new Error(t); return r.blob() }).then((b) => URL.createObjectURL(b)); p.catch(() => files.delete(t)); files.set(t, p) } return p }
const img = (svg: string) => `data:image/svg+xml,${encodeURIComponent(svg)}`
/** الكلمة: بدايتها ونهايتها في ملف موضوعها، ثم جملتها */
type Times = Record<string, [number, number, number, number]>
export interface Kit { pic: (w: string) => string; say: (w: string) => void; line: (w: string, rate?: number) => void }
export async function kit(topics: string[], P: ReturnType<typeof player>): Promise<Kit> {
  const T = [...new Set(topics)], [A, ...R] = await Promise.all([get<Times>('a.json'), ...T.map((t) => Promise.all([get<Record<string, string>>(`${t}.json`), sound(t)]))]), pics: Record<string, string> = {}, src: Record<string, string> = {}
  T.forEach((t, i) => { const [p, s] = R[i]; src[t] = s; for (const w in p) pics[w] = img(p[w]) })
  const clip = (w: string, k: 0 | 2, rate = 1) => { const a = A[w], t = WORDS.get(w)?.t; if (a && t && src[t]) P.clip(src[t], [a[k], a[k + 1]], rate) }
  return { pic: (w) => pics[w] ?? '', say: (w) => clip(w, 0), line: (w, rate) => clip(w, 2, rate) }
}
export const covers = () => get<Record<string, string>>('covers.json').then((c) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, img(v)])))
