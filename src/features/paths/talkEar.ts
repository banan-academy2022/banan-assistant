/** أذن الجهاز: يسجّل كلام الطالب ويحوّله إلى نص داخل الجهاز. لا يخرج الصوت منه ولا يُحفظ. */
interface Msg { t: string; id?: number; p?: number; text?: string; texts?: string[]; on?: string; m?: string }
let W: Worker | null = null, loading: Promise<boolean> | null = null, id = 0, AC: AudioContext | null = null
const wait = new Map<number, (t: string[] | null) => void>()
let onP: (p: number) => void = () => {}
/** true: الجهاز يفهم الكلام. false: لا يدعم ذلك، فتمشي المحادثة دون فهم */
export function loadEar(progress: (p: number) => void): Promise<boolean> {
  onP = progress
  return (loading ??= new Promise<boolean>((res) => {
    const no = () => { W?.terminate(); W = null; loading = null; for (const f of wait.values()) f(null); wait.clear(); res(false) }
    try {
      // النظام الرئيسي يحمّل المحرّك من موقع الطلاب، والمتصفح لا يقبل عاملًا من موقع آخر إلا عبر استيراد
      const here = /^(students\.|localhost)/.test(location.hostname), url = here ? new URL('speech/worker.mjs', location.href).href : 'https://students.banan-academy.com/speech/worker.mjs'
      W = new Worker(here ? url : URL.createObjectURL(new Blob([`import ${JSON.stringify(url)}`], { type: 'text/javascript' })), { type: 'module' }); W.onerror = no
      W.onmessage = ({ data: d }: { data: Msg }) => {
        if (d.t === 'load') onP(d.p ?? 0)
        else if (d.t === 'ready') res(true)
        else if (d.t === 'error' && d.on === 'load') no()
        else if (d.id != null) { wait.get(d.id)?.(d.t === 'text' ? d.texts ?? [d.text ?? ''] : null); wait.delete(d.id) }
      }
      W.postMessage({ t: 'load', two: true })
    } catch { no() }
  }))
}
export function closeEar() { W?.terminate(); W = null; loading = null; wait.clear() }
/** يُستدعى من ضغطة الطالب حتى يسمح المتصفح بالصوت */
export function wakeAudio() { try { AC ??= new AudioContext(); void AC.resume() } catch { /* */ } }

export interface Heard { spoke: boolean; /** ما سمعته كل أذن، أو null إن كان الجهاز لا يفهم الكلام */ texts: string[] | null; url: string }
export interface Take { done: Promise<Heard>; stop: () => void; drop: () => void }
/** تسجيل جواب واحد: يتوقف وحده بعد أن يسكت الطالب */
export function take(level: (x: number) => void, o: { quiet?: number; max?: number; wait?: number } = {}): Take {
  let stop = () => { early = true }, drop = () => { dropped = true; stop() }, early = false, dropped = false
  const done = (async (): Promise<Heard> => {
    const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } })
    wakeAudio()
    const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((x) => MediaRecorder.isTypeSupported?.(x)), R = new MediaRecorder(st, type ? { mimeType: type } : {}), parts: Blob[] = []
    const an = AC!.createAnalyser(); an.fftSize = 1024; const src = AC!.createMediaStreamSource(st); src.connect(an)
    const buf = new Float32Array(an.fftSize); let voice = 0, quiet = 0, floor = 0.006, prev = performance.now(); const t0 = prev
    await new Promise<void>((end) => {
      const iv = setInterval(() => {
        an.getFloatTimeDomainData(buf); let e = 0; for (const x of buf) e += x * x; e = Math.sqrt(e / buf.length)
        const t = performance.now(), dt = Math.min(300, t - prev); prev = t; level(Math.min(1, e * 9))
        if (e > Math.max(0.014, floor * 3)) { voice += dt; quiet = 0 } else { quiet += dt; floor = floor * 0.95 + e * 0.05 }
        if ((voice > 250 && quiet > (o.quiet ?? 1900)) || t - t0 > (o.max ?? 25000) || (voice < 250 && t - t0 > (o.wait ?? 9000))) fin()
      }, 80)
      const fin = () => { clearInterval(iv); if (R.state !== 'inactive') R.stop() }
      R.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
      R.onstop = () => end(); stop = fin; R.start(); if (early || dropped) fin()
    })
    st.getTracks().forEach((x) => x.stop()); src.disconnect(); level(0)
    if (dropped || voice < 250) return { spoke: false, texts: null, url: '' }
    const blob = new Blob(parts, { type: parts[0]?.type }), url = URL.createObjectURL(blob)
    if (!W) return { spoke: true, texts: null, url }
    try {
      const a = await AC!.decodeAudioData(await blob.arrayBuffer()), off = new OfflineAudioContext(1, Math.max(8000, Math.ceil(a.duration * 16000)), 16000), n = off.createBufferSource()
      n.buffer = a; n.connect(off.destination); n.start(); const pcm = (await off.startRendering()).getChannelData(0).slice()
      let m = 0; for (const x of pcm) m = Math.max(m, Math.abs(x)); if (m > 0.001 && m < 0.5) for (let x = 0; x < pcm.length; x++) pcm[x] *= 0.5 / m
      const k = ++id, texts = await new Promise<string[] | null>((ok) => { wait.set(k, ok); setTimeout(() => { if (wait.delete(k)) ok(null) }, 20000); W!.postMessage({ t: 'hear', id: k, pcm }, [pcm.buffer]) })
      return { spoke: true, texts, url }
    } catch { return { spoke: true, texts: null, url } }
  })()
  return { done, stop: () => stop(), drop: () => drop() }
}

function tone(f: number, d: number, delay = 0) {
  try {
    AC ??= new AudioContext(); const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain()
    o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d)
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + 0.05)
  } catch { /* */ }
}
export const SND = { tap: () => tone(880, 0.06), win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, i * 0.12)) }
