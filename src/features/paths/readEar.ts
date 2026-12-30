/** أذن القراءة أثناء الكلام. device: تعرّف الجهاز المجاني (Safari وChrome). azure: خدمة تقييم اللفظ، ولا تعمل إلا بعد وضع المفتاح في Supabase. */
import { supabase } from '../../lib/supabase'
import type { Heard, Out } from './readAlign'
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any
export interface Ear { stop: () => Promise<string | null> }
interface Opt { text: string; en: boolean; onHeard: (l: Heard[]) => void; onFail: (m: string) => void }
const SDK = 'https://cdn.jsdelivr.net/npm/microsoft-cognitiveservices-speech-sdk@1.53.0/distrib/browser/microsoft.cognitiveservices.speech.sdk.bundle-min.js', SRI = 'sha384-YG0CfpDhvvBF6YvDNHgeAPtRBdnkEnbLtXyPhAfT+dB7uCoCZgcIruOnhmQhJQqv'
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
const SR = () => (window as Any).SpeechRecognition ?? (window as Any).webkitSpeechRecognition
export const deviceOk = () => typeof window !== 'undefined' && !!SR()
export async function azureToken(): Promise<{ on: boolean; token?: string; region?: string }> {
  const { data, error } = await supabase!.functions.invoke('speech-token', { body: {} })
  if (error) throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.')
  if (data?.error) throw new Error(data.error)
  return data
}
/* ===== المحرّك داخل الجهاز (عربي وإنجليزي): يعرف النص سلفًا ويحكم على كل كلمة، ولا يخرج الصوت من الجهاز ===== */
const HOME = 'https://students.banan-academy.com/speech/', base = () => (/^(students\.|localhost)/.test(location.hostname) ? new URL('speech/', location.href).href : HOME)
export const home = () => base()
let W: Worker | null = null, ready: Promise<void> | null = null, lang = '', bar: (p: number) => void = () => {}, say: (d: Any) => void = () => {}
/** ينزل مرة واحدة (العربي نحو ١٤٠ م.ب، والإنجليزي ٥٨) ثم يبقى على الجهاز. لغة واحدة في الذاكرة */
export function loadOwn(progress: (p: number) => void, en = false): Promise<void> {
  const l = en ? 'en' : 'ar'; bar = progress
  if (ready && lang === l) return ready
  W?.terminate(); W = null; lang = l
  const p = new Promise<void>((ok, no) => { try {
    W = new Worker(URL.createObjectURL(new Blob([`import ${JSON.stringify(base() + 'read.mjs')}`], { type: 'text/javascript' })), { type: 'module' })
    const me = W, fail = () => { me.terminate(); if (W === me) { W = null; ready = null }; no(new Error('تعذّر تنزيل المحرّك أو تشغيله على هذا الجهاز. تأكد من الإنترنت وحاول مرة أخرى.')) }
    W.onerror = fail; W.onmessage = ({ data: d }) => { if (d.t === 'load') bar(d.p); else if (d.t === 'ready') { bar(100); W!.onmessage = ({ data }) => say(data); ok() } else if (d.t === 'error') fail() }
    // الاستيراد داخل العامل يسبق أول رسالة، والرسائل تنتظره
    W.postMessage({ t: 'load', lang: l })
  } catch { ready = null; no(new Error('هذا المتصفح لا يشغّل المحرّك.')) } })
  return (ready = p)
}
/** إلى ١٦ ك.هرتز بمرشّح يمنع تشويش الترددات العالية */
export function down(x: Float32Array, rate: number) { if (rate === 16000) return x; const s = rate / 16000, n = Math.floor(x.length / s), y = new Float32Array(n), H = Math.ceil(8 * s); for (let i = 0; i < n; i++) { const c = i * s; let a = 0, w = 0; for (let k = Math.max(0, Math.ceil(c - H)); k <= Math.min(x.length - 1, c + H); k++) { const d = (k - c) / s, v = d === 0 ? 1 : (Math.sin(Math.PI * d) / (Math.PI * d)) * (0.5 + 0.5 * Math.cos((Math.PI * d) / 8)); a += x[k] * v; w += v } y[i] = a / w } return y }
export async function ownEar({ ref, en, lone, full, onOut, onFail }: { ref: string[]; en?: boolean; /** الكلمات بحركاتها، ليُنبَّه على الحركة */ full?: string[]; /** كلمات مفردة لا نص */ lone?: boolean; onOut: (o: Out[], reach: number) => void; onFail: (m: string) => void }): Promise<Ear & { final: () => { out: Out[]; reach: number } | null; /** يُسمعه كلمة أثناء القراءة: لا تسمع الأذن صوتنا */ mute: (on: boolean) => void }> {
  await loadOwn(() => {}, en)
  let st: MediaStream; try { st = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true } }) } catch { throw new Error(MIC) }
  const save = keep(st), ac = new AudioContext(); await ac.resume().catch(() => {})
  const src = ac.createMediaStreamSource(st), node = ac.createScriptProcessor(4096, 1, 1), mute = ac.createGain(); mute.gain.value = 0
  let end: { out: Out[]; reach: number } | null = null, done = () => {}, off = false
  say = (d) => { if (d.t === 'live') onOut(d.out, d.reach); else if (d.t === 'final') { end = d; done() } else if (d.t === 'error') onFail('توقف المحرّك. حاول مرة أخرى.') }
  W!.postMessage({ t: 'start', ref, lone: !!lone && !!en, full: lone && !en ? full : undefined })
  node.onaudioprocess = (e) => { if (off) return; const p = down(e.inputBuffer.getChannelData(0), ac.sampleRate); W?.postMessage({ t: 'pcm', pcm: p === e.inputBuffer.getChannelData(0) ? p.slice() : p }) }
  src.connect(node); node.connect(mute); mute.connect(ac.destination)
  return { final: () => end, mute: (on) => { off = on }, stop: async () => { await new Promise((r) => setTimeout(r, 250)); node.onaudioprocess = null; src.disconnect(); node.disconnect(); const u = await save(); ac.close().catch(() => {}); await new Promise<void>((ok) => { done = ok; setTimeout(ok, 12000); W?.postMessage({ t: 'stop' }) }); return u } }
}
const split = (t: string, fin: boolean): Heard[] => t.split(/\s+/).filter(Boolean).map((w) => ({ w, fin }))
export const MIC = 'لم يُسمح باستخدام الميكروفون. اسمح به من إعدادات المتصفح ثم حاول مرة أخرى.'
/** تسجيل للاستماع بعد القراءة، على الجهاز فقط */
function keep(s: MediaStream) {
  let mr: MediaRecorder | null = null; const ch: Blob[] = []
  try { const m = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac'].find((x) => MediaRecorder.isTypeSupported?.(x)); mr = new MediaRecorder(s, m ? { mimeType: m, audioBitsPerSecond: 64000 } : undefined); mr.ondataavailable = (e) => { if (e.data.size) ch.push(e.data) }; mr.start(500) } catch { mr = null }
  return () => new Promise<string | null>((ok) => { const end = () => { s.getTracks().forEach((t) => t.stop()); ok(ch.length ? URL.createObjectURL(new Blob(ch, { type: mr?.mimeType })) : null) }; if (!mr || mr.state === 'inactive') return end(); mr.onstop = end; mr.stop() })
}
export async function deviceEar({ en, onHeard, onFail }: Opt): Promise<Ear> {
  // على آيفون لا يعمل التسجيل مع التعرّف في وقت واحد، فيبقى التعرّف وحده
  let save: (() => Promise<string | null>) | null = null
  if (!ios()) try { save = keep(await navigator.mediaDevices.getUserMedia({ audio: true })) } catch { throw new Error(MIC) }
  let on = true, past: Heard[] = [], cur: Heard[] = [], rec: Any = null, quick = 0
  const run = () => { const t0 = Date.now(); rec = new (SR())(); rec.lang = en ? 'en-US' : 'ar-SA'; rec.continuous = true; rec.interimResults = true
    rec.onresult = (e: Any) => { const l: { t: string; fin: boolean }[] = []
      // بعض أجهزة أندرويد تعيد كل نتيجة ومعها ما قبلها، فنأخذ الأطول
      for (let i = 0; i < e.results.length; i++) { const t = String(e.results[i][0].transcript).trim(), p = l[l.length - 1]; if (!t) continue; if (p && t.startsWith(p.t)) l[l.length - 1] = { t, fin: e.results[i].isFinal }; else l.push({ t, fin: e.results[i].isFinal }) }
      cur = l.flatMap((x) => split(x.t, x.fin)); onHeard([...past, ...cur]) }
    rec.onerror = (e: Any) => { if (!on || e.error === 'no-speech' || e.error === 'aborted') return; on = false; onFail(/not-allowed|service/.test(e.error) ? `${MIC} وعلى آيفون: افتح الموقع من Safari لا من أيقونة الشاشة، وفعّل «الإملاء» من إعدادات لوحة المفاتيح.` : e.error === 'network' ? 'خدمة التعرّف على الصوت لا تستجيب. تأكد من الإنترنت.' : e.error === 'language-not-supported' ? 'هذا المتصفح لا يدعم هذه اللغة.' : 'توقف التعرّف على الصوت. حاول مرة أخرى.') }
    // يتوقف وحده عند السكوت، فنعيد تشغيله ما دامت القراءة مستمرة
    rec.onend = () => { past = [...past, ...cur.map((x) => ({ ...x, fin: true }))]; cur = []; if (!on) return; quick = Date.now() - t0 < 700 ? quick + 1 : 0; if (quick > 5) { on = false; return onFail('توقف التعرّف على الصوت. حاول مرة أخرى.') } setTimeout(() => { if (on) run() }, 120) }
    rec.start() }
  try { run() } catch { await save?.(); throw new Error('تعذّر تشغيل التعرّف على الصوت في هذا المتصفح.') }
  return { stop: async () => { on = false; try { rec.stop() } catch { /* متوقف */ } await new Promise((r) => setTimeout(r, 450)); return save ? save() : null } }
}
let sdk: Promise<Any> | null = null
const loadSdk = () => (sdk ??= (window as Any).SpeechSDK ? Promise.resolve((window as Any).SpeechSDK) : new Promise((ok, no) => { const s = document.createElement('script'); s.src = SDK; s.integrity = SRI; s.crossOrigin = 'anonymous'; s.onload = () => ok((window as Any).SpeechSDK); s.onerror = () => { sdk = null; no(new Error('تعذّر تحميل أداة الصوت. تأكد من الإنترنت.')) }; document.head.append(s) }))
export async function azureEar({ text, en, onHeard, onFail }: Opt): Promise<Ear> {
  const [S, k] = await Promise.all([loadSdk(), azureToken()]); if (!k.on) throw new Error('لم يوضع مفتاح Azure بعد.')
  let st: MediaStream; try { st = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }) } catch { throw new Error(MIC) }
  const save = keep(st), c = S.SpeechConfig.fromAuthorizationToken(k.token, k.region); c.speechRecognitionLanguage = en ? 'en-US' : 'ar-EG'
  c.setProperty(S.PropertyId.Speech_SegmentationSilenceTimeoutMs, '500')
  const r = new S.SpeechRecognizer(c, S.AudioConfig.fromStreamInput(st))
  new S.PronunciationAssessmentConfig(text, S.PronunciationAssessmentGradingSystem.HundredMark, S.PronunciationAssessmentGranularity.Word, false).applyTo(r)
  let past: Heard[] = [], on = true
  r.recognizing = (_: Any, e: Any) => onHeard([...past, ...split(e.result.text ?? '', false)])
  r.recognized = (_: Any, e: Any) => { if (e.result.reason !== S.ResultReason.RecognizedSpeech) return
    let l: Heard[] = []; try { l = (JSON.parse(e.result.properties.getProperty(S.PropertyId.SpeechServiceResponse_JsonResult)).NBest?.[0]?.Words ?? []).filter((w: Any) => w.PronunciationAssessment?.ErrorType !== 'Omission').map((w: Any) => ({ w: w.Word, fin: true, acc: w.PronunciationAssessment?.AccuracyScore })) } catch { /* نص بلا تفاصيل */ }
    past = [...past, ...(l.length ? l : split(e.result.text ?? '', true))]; onHeard(past) }
  r.canceled = (_: Any, e: Any) => { if (on && e.reason === S.CancellationReason.Error) { on = false; onFail(/quota|429/i.test(e.errorDetails) ? 'انتهت الساعات المجانية لهذا الشهر.' : 'انقطع الاتصال بخدمة Azure. حاول مرة أخرى.') } }
  try { await new Promise<void>((ok, no) => r.startContinuousRecognitionAsync(ok, no)) } catch { await save(); r.close(); throw new Error('تعذّر الاتصال بخدمة Azure.') }
  return { stop: async () => { on = false; await new Promise<void>((ok) => { const t = setTimeout(ok, 4000), f = () => { clearTimeout(t); ok() }; r.stopContinuousRecognitionAsync(f, f) }); r.close(); return save() } }
}
