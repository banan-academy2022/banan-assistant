/** 🔊 أصوات المحادثة: ملف جاهز لكل يوم في public/talk، وما ليس فيه ينطقه الجهاز. */
import { hush as mute, speak } from '../features/paths/speech'
import { pcm, slice } from '../features/paths/readText'

/** يُرفع مع كل تغيير في ملفات public/talk */
const VER = 1
const url = (f: string) => new URL(`talk/${f}?v=${VER}`, location.href).href
let idx: Promise<Record<string, [string, number, number]>> | null = null
const index = () => (idx ??= fetch(url('a.json')).then((r) => { if (!r.ok) throw new Error('a'); return r.json() }).catch((e) => { idx = null; throw e }))
export const keyOf = (t: string) => { let h = 5381; for (const c of t) h = (Math.imul(h, 33) + c.codePointAt(0)!) >>> 0; return h.toString(16) }
/** عنصر صوت واحد يُفتح بضغطة الطالب، فلا يمنعه الآيباد بعد ذلك */
const A = typeof Audio === 'undefined' ? null : new Audio()
let me = 0, one = '', end: (() => void) | null = null
export function hush() { me++; mute(); if (A) { A.onended = null; A.pause() } end?.(); end = null }
/** يجهّز صوت اليوم وعبارات الجهاز الثابتة */
export async function warm(step: number) { try { await index(); await Promise.all([`${step}.mp3`, 'x.mp3'].map((f) => pcm(url(f)))) } catch { /* ينطق الجهاز بصوته */ } }
/** ينطق الجملة، وينتهي الوعد حين ينتهي الصوت أو يُوقف */
export async function say(t: string, rate = 1): Promise<void> {
  hush(); const k = me, i = await index().then((x) => x[keyOf(t)]).catch(() => undefined); if (k !== me) return
  if (i && A) {
    try {
      const p = await pcm(url(`${i[0]}.mp3`)); if (k !== me) return
      if (one) URL.revokeObjectURL(one)
      one = slice(p, i[1], i[2], false); A.src = one; A.playbackRate = rate
      await new Promise<void>((ok, no) => { const x = setTimeout(ok, ((i[2] - i[1] + 0.6) / rate) * 1000 + 2500), fin = () => { clearTimeout(x); if (end === fin) end = null; ok() }; end = fin; A.onended = fin; A.play().catch((e) => { clearTimeout(x); no(e) }) })
      return
    } catch { if (k !== me) return }
  }
  await new Promise<void>((r) => { const x = setTimeout(r, 3500 + t.length * 130), ok = () => { clearTimeout(x); if (end === ok) end = null; r() }; end = ok; speak([t], 0.88 * rate, (n) => { if (n < 0) ok() }, ok); end = ok })
}
