/** يسمع حرفًا واحدًا بحركته ويقول أي حركة سُمعت. يعمل داخل الجهاز، ولا يُحفظ الصوت ولا يُرسل. */
import { down, home, MIC } from './readEar'
interface Mod { open: () => Promise<void>; one: (p: Float32Array) => number[] | null }
let mod: Promise<Mod> | null = null
export const openHaraka = (): Promise<Mod> => (mod ??= (import(/* @vite-ignore */ `${home()}haraka.mjs?v=1`) as Promise<Mod>).then(async (m) => { await m.open(); return m }).catch((e) => { mod = null; throw e }))
export const HK = ['َ', 'ُ', 'ِ']
export interface Said { /** رقم الحركة المسموعة إن اختلفت بوضوح، و-1 إن كانت صحيحة، وnull إن لم يُسمع شيء */ got: number | null; url: string }
/** الضمة القصيرة قد يسمعها الجهاز كسرة، فلا يُنبَّه عليها إلا بفارق أكبر */
const gap = (want: number, got: number) => (want === 1 && got === 2 ? 2.5 : 1.2)
function wav(x: Float32Array, r: number) { const b = new ArrayBuffer(44 + x.length * 2), v = new DataView(b), t = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }; t(0, 'RIFF'); v.setUint32(4, 36 + x.length * 2, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, r, true); v.setUint32(28, r * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, x.length * 2, true); for (let i = 0; i < x.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x[i])) * 32767, true); return new Blob([b], { type: 'audio/wav' }) }
/** يسجّل حتى يسكت الطالب (٤ ثوانٍ على الأكثر) ثم يحكم */
export async function hearOne(want: number, onLevel: (v: number) => void, alive: () => boolean): Promise<Said> {
  const m = await openHaraka()
  let st: MediaStream; try { st = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true } }) } catch { throw new Error(MIC) }
  const ac = new AudioContext(); await ac.resume().catch(() => {})
  const src = ac.createMediaStreamSource(st), node = ac.createScriptProcessor(2048, 1, 1), mute = ac.createGain(), all: Float32Array[] = []; mute.gain.value = 0
  await new Promise<void>((ok) => {
    let floor = 1, loud = 0, quiet = 0, n = 0; const step = 2048 / ac.sampleRate, end = window.setTimeout(ok, 6000)
    node.onaudioprocess = (e) => { const x = e.inputBuffer.getChannelData(0); let s = 0; for (const v of x) s += v * v; const r = Math.sqrt(s / x.length); all.push(x.slice()); n += step; if (n > 0.1) floor = Math.min(floor, r); onLevel(Math.min(1, r * 9))
      if (r > Math.max(0.012, floor * 4)) { loud += step; quiet = 0 } else if (loud > 0.08) quiet += step
      if ((loud > 0.08 && quiet > 0.55) || n > 4 || !alive()) { clearTimeout(end); ok() } }
    src.connect(node); node.connect(mute); mute.connect(ac.destination)
  })
  node.onaudioprocess = null; src.disconnect(); node.disconnect(); st.getTracks().forEach((t) => t.stop())
  const x = new Float32Array(all.reduce((a, b) => a + b.length, 0)); let at = 0; for (const b of all) { x.set(b, at); at += b.length }
  const y = down(x, ac.sampleRate); ac.close().catch(() => {})
  let pk = 0; for (const v of y) pk = Math.max(pk, Math.abs(v))
  if (y.length < 4000 || pk < 0.015) return { got: null, url: '' }
  // نرفع الصوت الخافت حتى يسمع الطالب نفسه بوضوح
  const g = Math.min(12, 0.8 / pk), z = y.map((v) => v * g), r = m.one(z); if (!r) return { got: null, url: '' }
  const k = r.indexOf(Math.max(...r)); return { got: k !== want && r[k] - r[want] > gap(want, k) ? k : -1, url: URL.createObjectURL(wav(z, 16000)) }
}
