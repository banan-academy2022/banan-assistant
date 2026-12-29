/** أدوات مشتركة لموقع الطلاب: الاتصال، الأرقام العربية، الأصوات */
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
// مفتاح تخزين مستقل حتى لا تختلط جلسة الطالب بجلسة الطاقم على نفس الجهاز
// إذا أُغلقت الجلسة (مثلًا بعد تغيير كلمة السر) نعيده إلى شاشة الدخول، بدل أن يعلق على رسالة خطأ
const watch: typeof fetch = async (input, init) => {
  const r = await fetch(input, init), u = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
  if (u.includes('/functions/v1/') && /json/.test(r.headers.get('content-type') ?? '')) r.clone().text().then((t) => { if (t.length < 300 && t.includes('انتهت الجلسة')) void ended() }).catch(() => {})
  return r
}
let asking = false
export const OUT = 'banan-student-out'
/** نتأكد من الخادم أولًا: انقطاع عابر لا يُخرج أحدًا */
async function ended() {
  if (asking || !sb) return
  asking = true
  try { const { error } = await sb.auth.getUser(); if (error && (error.status === 401 || error.status === 403 || error.name === 'AuthSessionMissingError')) { try { sessionStorage.setItem(OUT, '1') } catch { /* */ } await sb.auth.signOut({ scope: 'local' }) } } catch { /* */ } finally { asking = false }
}
// المعاينة: الإدارة تفتح هذه الصفحة داخل إطار من «حساب افتراضي»، برمز دخول لمرة واحدة. جلستها منفصلة عن جلسة أي طالب على الجهاز، وتنتهي بإغلاق الإطار
const framed = (() => { try { return window.self !== window.top } catch { return true } })()
const ticket = framed ? /^#view=(.+)$/.exec(location.hash)?.[1] : undefined
export const VIEW = framed && (!!ticket || location.hash === '#view')
export const sb = url && key ? createClient(url, key, { auth: VIEW ? { storageKey: 'banan-view-auth', storage: sessionStorage, detectSessionInUrl: false } : { storageKey: 'banan-student-auth' }, global: { fetch: watch } }) : null
/** يفتح جلسة المعاينة مرة واحدة، قبل أن تقرأ الصفحة الجلسة */
export const viewReady: Promise<void> = ticket && sb ? (history.replaceState(null, '', location.pathname + '#view'), document.documentElement.classList.add('view'), sb.auth.verifyOtp({ token_hash: decodeURIComponent(ticket), type: 'magiclink' }).then(() => {}, () => {})) : Promise.resolve()
/** أرقام عربية وفارسية إلى إنجليزية، وبلا مسافات ولا علامات اتجاه خفية تأتي مع النسخ */
export const plain = (x: string) => x.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0)).replace(/[\s\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
/** اسم الدخول كما كتبه الطالب: 1052 أو ب1052 أو B-1052 أو البريد كاملًا، كلها b1052. وحسابات التدريب t01: تُقبل t1 وT-01 وت01 */
export const loginName = (u: string) => { const x = plain(u).toLowerCase().replace(/@.*$/, '').replace(/^ب/, 'b').replace(/^b[-_.]+/, 'b'); const t = /^[tت][-_.]?(\d{1,2})$/.exec(x); return t ? 't' + t[1].padStart(2, '0') : /^\d+$/.test(x) ? 'b' + x : x }
export const emailOf = (u: string) => `${loginName(u)}@students.banan.academy`
export const N = (x: number | string) => Number(x).toLocaleString('ar-EG')
/** جهاز الصف كما تختاره المعلمة: آيباد (لوحات لمس كبيرة) أو لاب توب (كيبورد وماوس وتخطيط عريض) */
export let DEVICE: 'tablet' | 'laptop' = (() => { try { return localStorage.getItem('banan-device') === 'laptop' ? 'laptop' : 'tablet' } catch { return 'tablet' } })()
export function setDevice(d: string | undefined) {
  DEVICE = d === 'laptop' ? 'laptop' : 'tablet'
  try { localStorage.setItem('banan-device', DEVICE); document.body.classList.toggle('dev-laptop', DEVICE === 'laptop') } catch { /* */ }
}
try { document.body.classList.toggle('dev-laptop', DEVICE === 'laptop') } catch { /* */ }

export async function api<T>(body: Record<string, unknown>): Promise<T> {
  if (!sb) throw new Error('الموقع غير متصل بقاعدة البيانات.')
  const { data, error } = await sb.functions.invoke('student-api', { body })
  if (error) {
    let msg = 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.'
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error } catch { /* */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data as T
}

/* ===== أصوات بسيطة ===== */
let AC: AudioContext | null = null
export function tone(f: number, d: number, delay = 0, type: OscillatorType = 'triangle') {
  try {
    AC = AC || new AudioContext()
    const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain()
    o.type = type; o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d)
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + 0.05)
  } catch { /* */ }
}
export const SND = { tap: () => tone(880, 0.06, 0, 'sine'), win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, i * 0.12)) }

// ألوان «حبر وذهبي» (lux.css): للصف التجريبي أولًا. تُحفظ على الجهاز حتى لا تتبدّل الألوان عند الفتح
export const lux = (on?: boolean) => {
  try { if (on === undefined) on = localStorage.getItem('sp-lux') === '1'; else localStorage.setItem('sp-lux', on ? '1' : '0') } catch { /* */ }
  document.documentElement.classList.toggle('lux', !!on)
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', on ? '#2b2838' : '#3a374b')
}
