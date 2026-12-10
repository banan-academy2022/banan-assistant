/** أدوات مشتركة لموقع الطلاب: الاتصال، الأرقام العربية، الأصوات */
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
// مفتاح تخزين مستقل حتى لا تختلط جلسة الطالب بجلسة الطاقم على نفس الجهاز
export const sb = url && key ? createClient(url, key, { auth: { storageKey: 'banan-student-auth' } }) : null
export const emailOf = (u: string) => `${u.trim().toLowerCase()}@students.banan.academy`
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
