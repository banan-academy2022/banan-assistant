/** أصوات صفحة الطالب وأرقامها: مشتركة مع شاشة «المسارات» عند الطاقم */
export const N = (x: number | string) => Number(x).toLocaleString('ar-EG')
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
export const SND = { ok: () => { tone(784, 0.1); tone(1175, 0.16, 0.08) }, no: () => tone(262, 0.2), tap: () => tone(880, 0.06, 0, 'sine'), win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, i * 0.12)) }
