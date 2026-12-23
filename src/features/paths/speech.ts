/** صوت الجهاز بالإنجليزية (مجاني، يعمل على الآيباد والحاسوب) */
const S = typeof window !== 'undefined' ? window.speechSynthesis : undefined
// أصوات للتسلية في أجهزة آبل، لا تصلح للتعليم
const FUN = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley/i
const score = (v: SpeechSynthesisVoice) => (/en[-_]GB/i.test(v.lang) ? 4 : /en[-_]US/i.test(v.lang) ? 3 : 1) + (/natural|premium|enhanced|google/i.test(v.name) ? 5 : 0) + (/daniel|samantha|kate|serena|sonia|libby/i.test(v.name) ? 1 : 0)
function voice(): SpeechSynthesisVoice | null {
  try { return (S?.getVoices() ?? []).filter((v) => /^en/i.test(v.lang) && !FUN.test(v.name)).sort((a, b) => score(b) - score(a))[0] ?? null } catch { return null }
}
try { S?.getVoices() } catch { /* */ }
/** بعض الأجهزة تحمّل الأصوات متأخرة: ننتظرها قليلًا قبل أن نقول إنها غير موجودة */
export function whenVoice(done: (ok: boolean) => void) {
  if (!S) { done(false); return () => {} }
  let n = 0
  const i = setInterval(() => { if (voice()) { clearInterval(i); done(true) } else if (++n > 12) { clearInterval(i); done(false) } }, 250)
  return () => clearInterval(i)
}
let run = 0
export function hush() { run++; try { S?.cancel() } catch { /* */ } }
/** يقرأ المقاطع بالترتيب ويخبر بالمقطع الحالي، و−١ عند الانتهاء */
export function speak(parts: string[], rate = 0.9, at?: (i: number) => void, fail?: () => void) {
  if (!S) { fail?.(); return }
  hush(); const me = run
  const say = (i: number) => {
    if (me !== run) return
    if (i >= parts.length) { at?.(-1); return }
    const u = new SpeechSynthesisUtterance(parts[i]), v = voice()
    u.lang = v?.lang ?? 'en-GB'; if (v) u.voice = v; u.rate = rate
    u.onend = () => say(i + 1)
    u.onerror = (e) => { if (me === run && e.error !== 'interrupted' && e.error !== 'canceled') { at?.(-1); fail?.() } }
    keep = u; at?.(i); S.speak(u); S.resume()
  }
  setTimeout(() => say(0), 0)
}
// بعض المتصفحات تُسقط حدث النهاية إذا جُمعت الجملة من الذاكرة
export let keep: SpeechSynthesisUtterance | null = null
export const bare = (w: string) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
export interface Gloss { at: number[]; en: string; ar: string }
/** كلمات النص بأرقامها (نفس ترقيم التصحيح)، مقسومة إلى فقرات وجمل */
export function sentences(text: string): { p: number; words: { i: number; w: string }[] }[] {
  let n = -1; const out: { p: number; words: { i: number; w: string }[] }[] = []
  text.split('\n').forEach((line, p) => {
    let cur: { i: number; w: string }[] = []
    for (const w of line.split(/\s+/).filter(Boolean)) { cur.push({ i: ++n, w }); if (/[.!?]["'”’)]*$/.test(w)) { out.push({ p, words: cur }); cur = [] } }
    if (cur.length) out.push({ p, words: cur })
  })
  return out
}
