// أذن الحركات: أي حركة سُمعت على كل حرف؟ شبكة صغيرة تدرّبت على أصوات مصنّعة، وتعمل داخل الجهاز.
// تُستعمل للكلمات المفردة في برنامج القراءة فقط، وللمواضع التي قيست وثبتت دقتها (haraka.json). ما تجده تنبيه لا خطأ.
import { mel } from './mel.mjs'
const DIL = [1, 1, 2, 3, 4, 4, 1], H = 'َُِ'
let N = null
/** الأوزان int8 متتابعة بترتيب الطبقات، ولكل مصفوفة معاملها في الفهرس */
function setup(buf, idx) {
  const b = new Int8Array(buf); let at = 0
  N = { at: idx.at, min: idx.min, L: idx.shapes.map(([k, c, o], i) => { const n = k * c * o, w = Float32Array.from(b.subarray(at, at + n), (x) => x * idx.scale[i]); at += n; return { k, c, o, w, b: idx.bias[i] } }) }
}
/** F: لوغاريتم الطيف [80 × T] قبل أي تسوية */
function net(F, W, a, T) {
  let mx = -1e9; for (let m = 0; m < 80; m++) for (let t = 0; t < T; t++) mx = Math.max(mx, F[m * W + a + t])
  let x = new Float32Array(T * 80); const mean = new Float64Array(T)
  for (let t = 0; t < T; t++) { let s = 0; for (let m = 0; m < 80; m++) s += x[t * 80 + m] = Math.max(F[m * W + a + t], mx - 11); mean[t] = s / 80 }
  const o = Float64Array.from(mean).sort(), q = (T - 1) * 0.97, f = Math.floor(q), p = o[f] + (o[Math.min(T - 1, f + 1)] - o[f]) * (q - f)
  for (let t = 0; t < T; t++) { for (let m = 0; m < 79; m++) x[t * 80 + m] = (x[t * 80 + m] - mean[t]) / 2; x[t * 80 + 79] = Math.max(-3, Math.min(1, (mean[t] - p) / 3)) }
  N.L.forEach(({ k, c, o: O, w, b }, l) => {
    const y = new Float32Array(T * O), d = DIL[l], h = (k - 1) >> 1
    for (let t = 0; t < T; t++) { const yo = t * O; for (let i = 0; i < O; i++) y[yo + i] = b[i]
      for (let j = 0; j < k; j++) { const s = t + (j - h) * d; if (s < 0 || s >= T) continue
        for (let i = 0; i < c; i++) { const v = x[s * c + i]; if (v === 0) continue; const wo = (j * c + i) * O; for (let z = 0; z < O; z++) y[yo + z] += v * w[wo + z] } } }
    if (l < N.L.length - 1) for (let i = 0; i < y.length; i++) { if (y[i] < 0) y[i] = 0; if (l) y[i] += x[i] }
    x = y })
  for (let t = 0; t < T; t++) { let m = -1e9, s = 0; for (let z = 0; z < 4; z++) m = Math.max(m, x[t * 4 + z]); for (let z = 0; z < 4; z++) s += Math.exp(x[t * 4 + z] - m); s = m + Math.log(s); for (let z = 0; z < 4; z++) x[t * 4 + z] -= s }
  return x
}
export const letters = (w) => w.match(/[\u0621-\u064A][\u064B-\u0652]*/g) ?? []
/** حرف ساكن أو حركة: [النوع، الحركة، رقم الحرف إن كانت قصيرة] */
function slots(w) {
  const T = letters(w), S = []
  for (let i = 0; i < T.length; i++) {
    const t = T[i], h = [...t].find((c) => H.includes(c)), n = T[i + 1] ?? ''
    if (t === 'ا' || t === 'ى') { S.push(['v', 1, null]); continue }
    S.push(['c', 0, null])
    if (h) { const k = H.indexOf(h) + 1; if (((n === 'ا' || n === 'ى') && k === 1) || (n === 'و' && k === 2) || (n === 'ي' && k === 3)) { S.push(['v', k, null]); i++ } else S.push(['v', k, i]) }
    else if (t.length === 1 && (n === 'ا' || n === 'و' || n === 'ي')) { S.push(['v', { ا: 1, و: 2, ي: 3 }[n], null]); i++ }
  }
  return S
}
/** رقم الحرف ← مجموع احتمال كل حركة في إطاراته */
export function listen(F, W, a, b, word) {
  const T = b - a, L = net(F, W, a, T), S = slots(word), M = S.length + 2, D = new Float64Array(T * M).fill(-1e9), B = new Uint8Array(T * M)
  const lse = (...v) => { const m = Math.max(...v); return m + Math.log(v.reduce((s, x) => s + Math.exp(x - m), 0)) }
  const E = (t, m) => { const o = t * 4, s = S[m - 1]; if (!s || s[0] === 'c') return L[o]; const f = lse(L[o + 1], L[o + 2], L[o + 3]); return s[2] !== null ? f : lse(L[o + s[1]], f - 1.5) }
  D[0] = E(0, 0); D[1] = E(0, 1)
  for (let t = 1; t < T; t++) for (let m = 0; m < M; m++) { const u = D[(t - 1) * M + m], v = m ? D[(t - 1) * M + m - 1] : -1e18; D[t * M + m] = Math.max(u, v) + E(t, m); B[t * M + m] = v >= u && m ? 1 : 0 }
  const o = {}; let m = M - 1
  for (let t = T - 1; t >= 0; t--) { const s = S[m - 1]; if (s && s[0] === 'v' && s[2] !== null) { const r = (o[s[2]] ??= [0, 0, 0]); for (let z = 0; z < 3; z++) r[z] += L[t * 4 + 1 + z] } m -= B[t * M + m] }
  return o
}
/** أول حرف سُمعت حركته مختلفة بفارق واضح، أو -1 */
export function haraka(F, W, a, b, word) {
  const at = N?.at[word]; if (!at || b - a < 12) return -1
  const T = letters(word), o = listen(F, W, a, b, word)
  for (const i of at) { const r = o[i]; if (r && Math.max(...r) - r[[0, 1, 2].find((z) => T[i].includes(H[z]))] > N.min) return i }
  return -1
}

/** حرف واحد بحركته: أوضح مقطع في التسجيل (أطول حركة متصلة). يعيد معدّل الاحتمال لكل حركة، أو null إن لم يُسمع شيء */
export function one(pcm) {
  const { F, T } = mel(pcm), L = net(F, T, 0, T); let a = 0, n = 0
  for (let t = 0; t < T; t++) { let e = t; while (e < T && L[e * 4] < Math.log(0.5)) e++; if (e - t > n) { a = t; n = e - t } t = e }
  if (n < 4) return null
  const r = [0, 0, 0]; for (let t = a; t < a + n; t++) for (let z = 0; z < 3; z++) r[z] += L[t * 4 + 1 + z] / n
  return r
}
let ready
/** تنزيل الشبكة (نحو ١٠٠ ك.ب) */
export const open = () => (ready ??= Promise.all(['haraka.bin', 'haraka.json'].map((f, i) => fetch(new URL(`${f}?v=2`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(f); return i ? r.json() : r.arrayBuffer() }))).then(([b, j]) => setup(b, j)).catch((e) => { ready = null; throw e }))
