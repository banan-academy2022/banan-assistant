// أذن القراءة (عربي وإنجليزي): تعمل داخل الجهاز، ولا يخرج الصوت منه. تسمع القراءة أثناءها وتحكم على كل كلمة من النص المعروف سلفًا.
import * as ort from './ort.wasm.min.mjs'
import { clean, judge, vocab } from './judge.mjs'
const SIZE = { 'ctc.onnx': 46419854, 'ctc-tokens.txt': 11611, 'ar-00': 66000000, 'ar-01': 65655312, 'ar-tokens.txt': 12924, 'ort-wasm-simd-threaded.wasm': 11210254 }, STORE = 'banan-speech-1', HOP = 160
// لكل لغة ملفاتها، وX عدد الإطارات في ٨٠ مللي ثانية
const LANG = { ar: { m: ['ar-00', 'ar-01'], k: 'ar-tokens.txt', X: 1 }, en: { m: ['ctc.onnx'], k: 'ctc-tokens.txt', X: 2 } }
let S, vc, X = 1, FR = 1280
async function get(f, seen) {
  const url = new URL(f, import.meta.url).href; let c = null, r = null
  try { c = await caches.open(STORE); r = await c.match(url) } catch { /* بلا تخزين */ }
  if (r) { const b = await r.arrayBuffer(); if (b.byteLength === SIZE[f]) { seen(b.byteLength); return b } }
  r = await fetch(url); if (!r.ok) throw new Error('download ' + r.status)
  const rd = r.body.getReader(), parts = []; let n = 0
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; seen(value.length) }
  if (n !== SIZE[f]) throw new Error('incomplete ' + f)
  const blob = new Blob(parts); try { await c?.put(url, new Response(blob)) } catch { /* لا مساحة */ }
  return blob.arrayBuffer()
}
async function load(lang) {
  const G = LANG[lang], need = ['ort-wasm-simd-threaded.wasm', G.k, ...G.m], all = need.reduce((a, f) => a + SIZE[f], 0); let done = 0, last = -1
  const seen = (n) => { done += n; const p = Math.min(99, Math.floor((done / all) * 100)); if (p !== last) { last = p; postMessage({ t: 'load', p }) } }
  const wasm = await get(need[0], seen), tk = await get(G.k, seen), m = new Uint8Array(G.m.reduce((a, f) => a + SIZE[f], 0)); let at = 0
  for (const f of G.m) { m.set(new Uint8Array(await get(f, seen)), at); at += SIZE[f] }
  vc = vocab(new TextDecoder().decode(tk)); X = G.X; FR = 1280 / X; ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = wasm; ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href
  S = await ort.InferenceSession.create(m, { executionProviders: ['wasm'], logSeverityLevel: 3 })
}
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
async function probs(pcm) {
  const n = pcm.length, x = new Float64Array(n + 512); x[256] = pcm[0]; for (let i = 1; i < n; i++) x[256 + i] = pcm[i] - 0.97 * pcm[i - 1]
  const T = 1 + Math.floor(n / HOP), F = new Float32Array(80 * T), re = new Float64Array(512), im = new Float64Array(512), P = new Float64Array(257)
  for (let t = 0; t < T; t++) { for (let i = 0; i < 512; i++) { re[i] = x[t * HOP + i] * WIN[i]; im[i] = 0 } fft(re, im); for (let k = 0; k < 257; k++) P[k] = re[k] * re[k] + im[k] * im[k]; for (let m = 0; m < 80; m++) { let e = 2 ** -24; for (const [k, w] of MEL[m]) e += P[k] * w; F[m * T + t] = Math.log(e) } }
  for (let m = 0; m < 80; m++) { let a = 0, v = 0; for (let t = 0; t < T; t++) a += F[m * T + t]; a /= T; for (let t = 0; t < T; t++) v += (F[m * T + t] - a) ** 2; v = Math.sqrt(v / (T - 1)) + 1e-5; for (let t = 0; t < T; t++) F[m * T + t] = (F[m * T + t] - a) / v }
  const L = (await S.run({ audio_signal: new ort.Tensor('float32', F, [1, 80, T]), length: new ort.Tensor('int64', BigInt64Array.of(BigInt(T)), [1]) })).logprobs
  return { L: L.data, T: L.dims[1], K: L.dims[2] }
}
/* القراءة الجارية. ما ثبت الحكم عليه لا يُعاد، فلا يطول العمل مع طول النص */
let R = null
const start = (ref, lone) => { R = { ref, lone, fixed: [], buf: new Float32Array(0), at: 0, skip: 0, seen: 0, end: false, busy: false, ms: 0, good: new Set(), bad: new Map() } }
function push(pcm) { if (!R || R.end) return; const b = new Float32Array(R.buf.length + pcm.length); b.set(R.buf); b.set(pcm, R.buf.length); R.buf = b; R.seen += pcm.length; tick() }
async function tick() {
  const r = R; if (!r || r.busy || !S || (!r.end && r.seen < Math.max(12800, r.ms * 16 * 0.6)) || r.buf.length < 8000) { if (r?.end && !r.busy && !r.sent) finish(r); return }
  r.busy = true; r.seen = 0; const t0 = performance.now(), pcm = r.buf.slice(), last = r.end
  try {
    const { L, T, K } = await probs(pcm), k0 = r.fixed.length, part = r.ref.slice(k0, k0 + Math.ceil(T / 2) + 8), j = judge(L, T, K, part, vc, true, r.skip, r.lone)
    // آخر ثانية قد تكون نصف كلمة: لا يُحكم عليها بخطأ قبل أن تكتمل
    const out = j.out.map((o) => (!last && (o.st === 'sub' || o.st === 'miss' || o.st === 'maybe') && o.t > T - 12 * X ? { st: 'wait' } : o))
    if (R !== r) return
    // كلمة سُمعت صحيحة مرة تبقى صحيحة. والخطأ لا يظهر أثناء القراءة إلا إذا تكرر في سماعين
    const keep = (l, live) => l.forEach((o, q) => { const k = k0 + q; if (r.good.has(k)) { if (o.st !== 'wait') l[q] = { st: 'ok' } } else if (o.st === 'ok') r.good.add(k); else if (live && (o.st === 'sub' || o.st === 'miss')) { const n = (r.bad.get(k) ?? 0) + 1; r.bad.set(k, n); if (n < 2) l[q] = { st: 'wait' } } })
    keep(j.out, false); keep(out, !last)
    postMessage({ t: 'live', out: [...r.fixed, ...out].map(({ st, heard }) => ({ st, heard })), reach: k0 + j.reach })
    r.last = { out, reach: k0 + j.reach }
    if (!last && T > 100 * X) { // أكثر من ٨ ثوانٍ: نثبّت ما قبل آخر ثانيتين عند كلمتين صحيحتين متتاليتين
      let c = null; for (let q = 0; q + 1 < j.anchors.length; q++) { const a = j.anchors[q], b = j.anchors[q + 1]; if (b.j === a.j + 1 && b.end < T - 25 * X) c = a }
      if (c) { r.fixed.push(...j.out.slice(0, c.j + 1)); const from = Math.max(0, c.next - 14 * X); r.buf = r.buf.slice(from * FR); r.skip = c.next - from }
      else if (T > 300 * X) { const from = T - 150 * X; r.fixed.push(...j.out.slice(0, j.reach).map((o) => (o.st === 'wait' ? { st: 'maybe' } : o))); r.buf = r.buf.slice(from * FR); r.skip = 25 * X }
    }
  } catch (e) { postMessage({ t: 'error', m: String(e?.message ?? e) }) } finally { r.ms = performance.now() - t0; r.busy = false }
  if (last) finish(r); else if (R === r) tick()
}
function finish(r) { if (r.sent) return; r.sent = true; const o = r.last ?? { out: [], reach: 0 }; postMessage({ t: 'final', out: [...r.fixed, ...o.out].map(({ st, heard }) => ({ st, heard })), reach: o.reach, ms: Math.round(r.ms) }) }
let ready
onmessage = async ({ data: d }) => {
  try {
    if (d.t === 'load') { ready ??= load(d.lang === 'en' ? 'en' : 'ar'); await ready; postMessage({ t: 'ready' }) }
    else if (d.t === 'start') start(d.ref.map((w) => clean(w) || w), !!d.lone); else if (d.t === 'pcm') push(d.pcm); else if (d.t === 'stop' && R) { R.end = true; tick() }
  } catch (e) { if (d.t === 'load') ready = undefined; postMessage({ t: 'error', on: d.t, m: String(e?.message ?? e) }) }
}
