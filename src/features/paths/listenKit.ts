/** 👂 أصوات برنامج السماع: ملف لكل درس في public/listen، ومواضع جمله في a.json. */
import { player, vocBase } from './readText'

/** يُرفع مع كل تغيير في ملفات public/listen */
const VER = 1
export interface LQ { k: 'c' | 'g' | 'x' | 'o' | 's'; q: string; a?: string; o?: string[]; at?: number; seq?: string[]; ob?: string[]; do?: [string, string][]; ord?: 1 }
export interface LPart { l: [string, string][]; q: LQ[] }
export interface LLesson { id: string; stage: number; t: string; ar: string; w: [string, string, string][]; parts: LPart[]; d: string }
export interface Rung { i: number; n: number; s: string; d: string[] }
export interface Rev { i: number; st: number; skill: string; s: string; q: string; a: string; o: string[] }
export interface LPack { lesson: LLesson; span: number; ladder: Rung[]; review: Rev[] }
export interface LDone { pct: number; span: number; best: number; replays: number; miss: string[]; fixed: string[]; seen: number[]; rseen: number[] }
export const STAGES = ['أصوات وكلمات متقاربة', 'جمل قصيرة', 'اسمع ونفّذ', 'تفاصيل وأرقام', 'حوارات', 'قصص', 'مقاطع أطول', 'أفهم ما لم يُقَل']
export const SKILL: Record<string, string> = { sound: 'الأصوات المتقاربة', detail: 'التفاصيل', do: 'تنفيذ التعليمات', number: 'الأرقام والأوقات', order: 'ترتيب الأحداث', infer: 'فهم ما وراء الكلام' }
export const skillOf = (st: number, k?: LQ['k']) => (k === 'o' ? 'order' : ['sound', 'detail', 'do', 'number', 'detail', 'detail', 'detail', 'infer'][st - 1])
/** السرعة تزيد مع الدرجات. التسجيل نفسه على مهل */
export const paceOf = (st: number) => [0.88, 0.88, 0.94, 0.98, 1.04, 1.08, 1.16, 1.18][st - 1] ?? 1
export const SLOW = 0.78
export const mix = <T,>(l: T[]) => l.map((x) => [Math.random(), x] as [number, T]).sort((p, q) => p[0] - q[0]).map((x) => x[1])
/** كلمات الجملة للمقارنة: بلا علامات ترقيم */
export const wordsOf = (s: string) => s.toLowerCase().replace(/[’`]/g, "'").match(/[a-z0-9']+/g) ?? []
type Times = Record<string, Record<string, [number, number]>>
let idx: Promise<Times> | null = null
const base = () => vocBase().replace(/voc\/$/, 'listen/')
const times = () => (idx ??= fetch(`${base()}a.json?v=${VER}`).then((r) => { if (!r.ok) throw new Error('a'); return r.json() as Promise<Times> }).catch((e) => { idx = null; throw e }))
const files = new Map<string, Promise<string>>()
const file = (f: string) => { let p = files.get(f); if (!p) { p = fetch(`${base()}${f}.mp3?v=${VER}`).then((r) => { if (!r.ok) throw new Error(f); return r.blob() }).then((b) => URL.createObjectURL(b)); p.catch(() => files.delete(f)); files.set(f, p) } return p }
/** الأصوات جاهزة: play يشغّل من مقطع إلى مقطع، ويعيد مدته بالثواني */
export interface Kit { play: (f: string, from: string, to?: string, rate?: number) => number; stop: () => void }
export async function kit(fs: string[], P: ReturnType<typeof player>): Promise<Kit> {
  const T = await times(), src: Record<string, string> = {}; await Promise.all([...new Set(fs)].map(async (f) => { src[f] = await file(f) }))
  return { stop: P.stop, play: (f, from, to = from, rate = 1) => { const a = T[f]?.[from], z = T[f]?.[to]; if (!a || !z || !src[f]) return 0; P.clip(src[f], [a[0], z[1]], rate); return (z[1] - a[0]) / rate + 0.45 } }
}
export const filesOf = (p: LPack) => [p.lesson.id, ...p.ladder.map((x) => `L${x.n}`), ...p.review.map((x) => `R${x.st}`)]
