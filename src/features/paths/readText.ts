/** نص القراءة: كلماته بأرقامها، وصوته النموذجي (ملفات public/read)، ونتيجة اختبار القراءة السريعة. */
import { isErr, norm } from './readAlign'
import type { Out } from './readAlign'
export interface Tok { i: number; line: number; /** رقمها في سطرها */ at: number; w: string; /** ما ينتظره المحرّك منها. فارغة: علامة أو رقم آية، لا يُحكم عليها */ say: string[] }
/** نتيجة القراءة كما تصل إلى المعلمة. الأرقام أرقام الكلمات في النص */
export interface Read { reach: number; bad: { i: number; st: 'sub' | 'miss'; h?: string }[]; maybe: number[]; /** كلمات طلب سماعها أثناء القراءة */ help?: number[]; why: 'errs' | 'time' | 'done' | 'user'; tries: number; secs: number; mark?: number | null }
export function tokens(text: string): Tok[] {
  const out: Tok[] = []
  text.split('\n').forEach((l, line) => {
    const W = l.split(/\s+/).filter(Boolean); let ref = false
    W.forEach((w, at) => {
      // مرجع الآية بين قوسين وفيه رقم: (السجدة: ١٦)
      if (w[0] === '(') { const e = W.slice(at, at + 4).findIndex((x) => x.includes(')')); ref = e >= 0 && /\p{N}/u.test(W.slice(at, at + e + 1).join('')) }
      out.push({ i: out.length, line, at, w, say: ref ? [] : w.includes('ﷺ') ? ['صلى', 'الله', 'عليه', 'وسلم'] : norm(w) ? [w] : [] })
      if (w.includes(')')) ref = false
    })
  })
  return out
}
export const refOf = (T: Tok[]) => T.flatMap((t) => t.say)
/** حكم المحرّك على كلماته ← حكم على كلمات النص */
export function spread(T: Tok[], out: Out[], reach: number): { out: Out[]; reach: number } {
  const r: Out[] = []; let k = 0, end = 0
  for (const t of T) { const n = t.say.length, l = out.slice(k, k + n); k += n
    if (n && k <= reach) end = t.i + 1
    r.push(!n ? { st: 'ok' } : n > 1 ? { st: l.some((x) => x?.st === 'ok') ? 'ok' : l.some((x) => !x || x.st === 'wait') ? 'wait' : 'maybe' } : l[0] ?? { st: 'wait' }) }
  if (k <= reach) end = T.length
  return { out: r, reach: end }
}
/** العلامة المقترحة من ١٠، من كلمات النص كلها */
export const markOf = (T: Tok[], reach: number, bad: number) => { const n = T.filter((t) => t.say.length).length, r = T.filter((t) => t.say.length && t.i < reach).length; return n ? Math.max(0, Math.round(((r - bad) / n) * 20) / 2) : 0 }
export const result = (o: Out[], reach: number, x: Pick<Read, 'why' | 'tries' | 'secs'>): Read => ({ reach, bad: o.flatMap((y, i) => (i < reach && isErr(y.st) ? [{ i, st: y.st === 'miss' ? 'miss' as const : 'sub' as const, ...(y.heard ? { h: y.heard } : {}) }] : [])), maybe: o.flatMap((y, i) => (i < reach && y.st === 'maybe' ? [i] : [])), ...x })

/* ===== الصوت النموذجي ===== */
/** يُرفع مع كل تغيير في ملفات public/read حتى لا يختلط فهرس جديد بصوت قديم محفوظ في الجهاز */
const VER = 11
const HOME = 'https://students.banan-academy.com/read/', base = () => (/^(students\.|localhost)/.test(location.hostname) ? new URL('read/', location.href).href : HOME)
/** مجلد «كلماتي بالإنجليزية» بجانب ملفات القراءة */
export const vocBase = () => base().replace(/read\/$/, 'voc/')
export interface Voice { /** ملف كلماته المفردة */ wf?: string; f: string; t: ([number, number] | null)[]; w: ([number, number] | null)[] }
const key = (t: string) => { let h = 5381; for (const c of t.replace(/\s+/g, ' ').trim()) h = (Math.imul(h, 33) + c.codePointAt(0)!) >>> 0; return h.toString(16) }
let idx: Promise<Record<string, Voice>> | null = null
const files = new Map<string, Promise<string>>()
const file = (f: string) => { let p = files.get(f); if (!p) { p = fetch(`${base()}${f}?v=${VER}`).then((r) => { if (!r.ok) throw new Error(f); return r.blob() }).then((b) => URL.createObjectURL(b)); p.catch(() => files.delete(f)); files.set(f, p) } return p }
export interface Voices { lines: Voice[]; src: string[]; wsrc: string[] }
/** أصوات أسطر النص كلها، أو null إن لم يُجهَّز لها صوت */
export async function voices(text: string, en: boolean): Promise<Voices | null> {
  try { const I = await (idx ??= fetch(`${base()}index.json?v=${VER}`).then((r) => { if (!r.ok) throw new Error('index'); return r.json() })), P = (await sounds()).l, lines = text.split('\n').map((l) => I[key(l)] ?? P[key(l)]); if (lines.some((x) => !x)) return null
    const src = await Promise.all(lines.map((x) => file(`${x.f}.mp3`))), wsrc = await Promise.all(lines.map((x) => file(`${x.wf ?? (en ? 'w-en' : 'w-ar')}.mp3`))); [...wsrc, ...src].forEach((x) => { pcm(x).catch(() => {}) }); return { lines, src, wsrc }
  } catch { idx = null; return null }
}
/* أصوات برنامج القراءة: u الحروف والكلمات (مفتاحها النص نفسه، و«/sh/» صوت الحرفين)، وl أسطر النصوص */
interface Prog { u: Record<string, [string, number, number]>; l: Record<string, Voice> }
let prog: Promise<Prog> | null = null
export const sounds = (): Promise<Prog> => (prog ??= fetch(`${base()}p.json?v=${VER}`).then((r) => { if (!r.ok) throw new Error('p'); return r.json() as Promise<Prog> }).catch((e) => { prog = null; throw e }))
/** يجهّز ملفات أصوات هذه الكلمات، ويعيد ما يشغّل أيًّا منها فورًا بعد ضغطة الطالب */
export async function bank(list: string[], P: ReturnType<typeof player>): Promise<{ has: (t: string) => boolean; say: (t: string) => void }> {
  const S = await sounds(), src: Record<string, string> = {}
  await Promise.all([...new Set(list.flatMap((t) => (S.u[t] ? [S.u[t][0]] : [])))].map(async (f) => { src[f] = await file(`${f}.mp3`); await pcm(src[f]) }))
  return { has: (t) => !!S.u[t], say: (t) => { const u = S.u[t]; if (u && src[u[0]]) P.clip(src[u[0]], [u[1], u[2]]) } }
}
export interface Pcm { d: Int16Array; r: number }
const ready = new Map<string, Pcm>(), work = new Map<string, Promise<Pcm>>()
/** يفكّ ملف الصوت مرة واحدة، فتُؤخذ منه الكلمة بدقة */
export function pcm(src: string): Promise<Pcm> {
  let p = work.get(src)
  if (!p) { p = fetch(src).then((r) => r.arrayBuffer()).then((b) => new OfflineAudioContext(1, 1, 24000).decodeAudioData(b)).then((b) => { const x = b.getChannelData(0), d = new Int16Array(x.length); for (let i = 0; i < x.length; i++) d[i] = Math.max(-1, Math.min(1, x[i] * 1.45)) * 32767; const o = { d, r: b.sampleRate }; ready.set(src, o); return o }); p.catch(() => work.delete(src)); work.set(src, p) }
  return p
}
/** خط النسخ لتعليم الكتابة: من ملفات القراءة نفسها، فلا يحتاجه كل تطبيق في خطوطه */
let nk: Promise<void> | null = null
export const naskh = (): Promise<void> => (nk ??= new FontFace('Banan Naskh', `url(${base()}naskh.woff2)`, { weight: '600' }).load().then((f) => { document.fonts.add(f) }).catch(() => { nk = null }))
/** أعلى الشاشة: الصفحة نفسها، أو نافذة «جرّبه» عند الطاقم */
export const toTop = () => { window.scrollTo(0, 0); document.querySelector('.rpl-full')?.scrollTo(0, 0) }
const LEAD = 0.3
/** WAV: سكوت قصير يستيقظ فيه مكبّر الصوت، ثم الكلمة كاملة */
export function slice({ d, r }: Pcm, s: number, e: number, tight: boolean) {
  const a = Math.max(0, Math.floor((s - (tight ? 0 : 0.06)) * r)), z = Math.min(d.length, Math.ceil((e + (tight ? 0 : 0.16)) * r)), lead = Math.floor(LEAD * r), n = lead + z - a, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), t = (o: number, x: string) => { for (let i = 0; i < x.length; i++) v.setUint8(o + i, x.charCodeAt(i)) }
  t(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, r, true); v.setUint32(28, r * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, n * 2, true)
  const o = new Int16Array(b, 44 + lead * 2, z - a), f = Math.min(o.length >> 1, Math.floor(r * 0.012)); o.set(d.subarray(a, z)); for (let i = 0; i < f; i++) { o[i] *= i / f; o[o.length - 1 - i] *= i / f } return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))
}
/** عنصر صوت واحد يُفتح بضغطة الطالب، فلا يمنعه الآيباد بعد ذلك */
export function player() {
  const a = new Audio(); let raf = 0, me = 0, one = ''
  const stop = () => { me++; cancelAnimationFrame(raf); a.onended = null; a.pause() }
  const from = (src: string, t: number, rate: number) => { const go = () => { a.currentTime = t; a.playbackRate = rate }; if (a.src !== src) { a.src = src; a.onloadedmetadata = go; a.load() } else go(); a.playbackRate = rate; return a.play() }
  return { stop,
    /** كلمة واحدة: ملف صغير مستقل أوله سكوت. القفز إلى وسط ملف طويل كان يبلع أول الحرف على الآيفون */
    clip(src: string, [s, e]: [number, number], rate = 1, /** من وسط جملة: بلا هامش، حتى لا يدخل طرف جارتها */ tight = false) { stop(); const k = me, go = (p: Pcm) => { if (k !== me) return; if (one) URL.revokeObjectURL(one); one = slice(p, s, e, tight); a.dataset.s = String(s); a.onloadedmetadata = null; a.src = one; a.playbackRate = rate; a.play().catch(() => {}) }; const p = ready.get(src); if (p) go(p); else pcm(src).then(go).catch(() => {}) },
    /** النص كله سطرًا بعد سطر، ويخبر بالكلمة الحالية، و−١ عند الانتهاء */
    all(v: Voices, rate: number, at: (line: number, word: number) => void) { stop(); const k = me
      const line = (n: number) => { if (k !== me) return; if (n >= v.lines.length) { stop(); at(-1, -1); return }
        const t = v.lines[n].t; let last = -2; a.onended = () => line(n + 1); from(v.src[n], 0, rate).catch(() => { if (k === me) { stop(); at(-1, -1) } })
        const w = () => { if (k !== me) return; let c = -1; if (a.src === v.src[n]) for (let i = 0; i < t.length; i++) if (t[i] && t[i]![0] <= a.currentTime + 0.05) c = i; if (c !== last) { last = c; at(n, c) } raf = requestAnimationFrame(w) }; cancelAnimationFrame(raf); raf = requestAnimationFrame(w) }
      line(0) },
  }
}
