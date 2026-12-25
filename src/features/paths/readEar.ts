/** أذن القراءة أثناء الكلام. device: تعرّف الجهاز المجاني (Safari وChrome). azure: خدمة تقييم اللفظ، ولا تعمل إلا بعد وضع المفتاح في Supabase. */
import { supabase } from '../../lib/supabase'
import type { Heard } from './readAlign'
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
const split = (t: string, fin: boolean): Heard[] => t.split(/\s+/).filter(Boolean).map((w) => ({ w, fin }))
const MIC = 'لم يُسمح باستخدام الميكروفون. اسمح به من إعدادات المتصفح ثم حاول مرة أخرى.'
/** تسجيل للاستماع بعد القراءة، على الجهاز فقط */
function keep(s: MediaStream) {
  let mr: MediaRecorder | null = null; const ch: Blob[] = []
  try { mr = new MediaRecorder(s); mr.ondataavailable = (e) => { if (e.data.size) ch.push(e.data) }; mr.start(500) } catch { mr = null }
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
