// الطيف المشترك بين أذن القراءة وأذن الحركات
const HOP = 160
/* الطيف: ٨٠ مرشّحًا بمقياس Slaney كما تدرّب المحرّك */
const MEL = (() => {
  const sp = 200 / 3, ms = 1000 / sp, ls = Math.log(6.4) / 27, up = ms + Math.log(8) / ls, hz = (m) => (m >= ms ? 1000 * Math.exp(ls * (m - ms)) : sp * m), p = Array.from({ length: 82 }, (_, i) => hz((up * i) / 81))
  return Array.from({ length: 80 }, (_, i) => { const [a, b, c] = p.slice(i, i + 3), w = []; for (let k = 0; k < 257; k++) { const f = (k * 16000) / 512, v = Math.max(0, Math.min((f - a) / (b - a), (c - f) / (c - b))); if (v > 0) w.push([k, (v * 2) / (c - a)]) } return w })
})()
const WIN = Float64Array.from({ length: 512 }, (_, i) => (i < 56 || i > 455 ? 0 : 0.5 - 0.5 * Math.cos((2 * Math.PI * (i - 56)) / 399)))
function fft(re, im) {
  const n = 512
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] } }
  for (let L = 2; L <= n; L <<= 1) { const h = L >> 1; for (let k = 0; k < h; k++) { const a = (-2 * Math.PI * k) / L, c = Math.cos(a), s = Math.sin(a); for (let i = k; i < n; i += L) { const j = i + h, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y } } }
}
/** لوغاريتم الطيف [80 × T]، إطار كل ١٠ مللي ثانية */
export function mel(pcm) {
  const n = pcm.length, x = new Float64Array(n + 512); x[256] = pcm[0]; for (let i = 1; i < n; i++) x[256 + i] = pcm[i] - 0.97 * pcm[i - 1]
  const T = 1 + Math.floor(n / HOP), F = new Float32Array(80 * T), re = new Float64Array(512), im = new Float64Array(512), P = new Float64Array(257)
  for (let t = 0; t < T; t++) { for (let i = 0; i < 512; i++) { re[i] = x[t * HOP + i] * WIN[i]; im[i] = 0 } fft(re, im); for (let k = 0; k < 257; k++) P[k] = re[k] * re[k] + im[k] * im[k]; for (let m = 0; m < 80; m++) { let e = 2 ** -24; for (const [k, w] of MEL[m]) e += P[k] * w; F[m * T + t] = Math.log(e) } }
  return { F, T }
}
