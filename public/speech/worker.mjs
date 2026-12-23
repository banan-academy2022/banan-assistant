// تحويل الكلام الإنجليزي إلى نص داخل جهاز الطالب. لا يخرج الصوت من الجهاز.
import * as ort from './ort.wasm.min.mjs'
const FILES = ['encoder.ort', 'decoder.ort', 'tokens.txt', 'ort-wasm-simd-threaded.wasm'], SIZE = { 'encoder.ort': 13281600, 'decoder.ort': 30412256, 'tokens.txt': 549350, 'ort-wasm-simd-threaded.wasm': 11210254, 'ctc.onnx': 46419854, 'ctc-tokens.txt': 11611 }
const TWO = ['ctc.onnx', 'ctc-tokens.txt'], STORE = 'banan-speech-1', L = 6
let enc, dec, tok, ctc = null, ctok
async function get(f, seen) {
  const url = new URL(f, import.meta.url).href
  let c = null, r = null
  try { c = await caches.open(STORE); r = await c.match(url) } catch { /* بلا تخزين */ }
  if (r) { const b = await r.arrayBuffer(); if (b.byteLength === SIZE[f]) { seen(b.byteLength); return b } }
  r = await fetch(url); if (!r.ok) throw new Error('download ' + r.status)
  const rd = r.body.getReader(), parts = []; let n = 0
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; seen(value.length) }
  if (n !== SIZE[f]) throw new Error('incomplete ' + f)
  const b = await new Blob(parts).arrayBuffer()
  try { await c?.put(url, new Response(b.slice(0))) } catch { /* لا مساحة: يُنزَّل في المرة القادمة */ }
  return b
}
async function load(two) {
  const TOTAL = [...FILES, ...(two ? TWO : [])].reduce((a, f) => a + SIZE[f], 0)
  let done = 0, last = 0
  const seen = (n) => { done += n; const p = Math.min(99, Math.floor((done / TOTAL) * 100)); if (p !== last) { last = p; postMessage({ t: 'load', p }) } }
  const b = []; for (const f of FILES) b.push(await get(f, seen))
  tok = new TextDecoder().decode(b[2]).split('\n').map((l) => l.slice(0, l.lastIndexOf('\t') >= 0 ? l.lastIndexOf('\t') : l.lastIndexOf(' ')))
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = b[3]; ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href
  const o = { executionProviders: ['wasm'] }
  // الأذن الثانية: تكتب الصوت كما سمعته دون أن «تصلحه». إن لم تنزل أو لم يتّسع لها الجهاز تكفي الأولى
  let c = null; if (two) try { c = []; for (const f of TWO) c.push(await get(f, seen)) } catch { c = null }
  enc = await ort.InferenceSession.create(new Uint8Array(b[0]), o); dec = await ort.InferenceSession.create(new Uint8Array(b[1]), o)
  if (c) try { ctok = new TextDecoder().decode(c[1]).split('\n').map((l) => l.slice(0, l.lastIndexOf(' '))); ctc = await ort.InferenceSession.create(new Uint8Array(c[0]), o) } catch { ctc = null }
}
const ints = (a, d) => new ort.Tensor('int64', BigInt64Array.from(a, BigInt), d)
async function hear(pcm) {
  const h = (await enc.run({ input_values: new ort.Tensor('float32', pcm, [1, pcm.length]), attention_mask: new ort.Tensor('int64', new BigInt64Array(pcm.length).fill(1n), [1, pcm.length]) })).last_hidden_state
  const n = h.dims[1], mask = new ort.Tensor('int64', new BigInt64Array(n).fill(1n), [1, n]), kv = {}
  for (let i = 0; i < L; i++) for (const s of ['decoder', 'encoder']) for (const k of ['key', 'value']) kv[`past_key_values.${i}.${s}.${k}`] = new ort.Tensor('float32', new Float32Array(0), [1, 8, 0, 36])
  const out = []; let id = 1; const max = Math.ceil((pcm.length / 16000) * 7) + 4
  for (let step = 0; step < max; step++) {
    const r = await dec.run({ ...kv, encoder_attention_mask: mask, input_ids: ints([id], [1, 1]), encoder_hidden_states: h, use_cache_branch: new ort.Tensor('bool', [step > 0], [1]) })
    const g = r.logits.data; id = 0; for (let i = 1; i < g.length; i++) if (g[i] > g[id]) id = i
    if (id === 2) break
    out.push(id)
    for (let i = 0; i < L; i++) for (const s of step ? ['decoder'] : ['decoder', 'encoder']) for (const k of ['key', 'value']) kv[`past_key_values.${i}.${s}.${k}`] = r[`present.${i}.${s}.${k}`]
  }
  const bytes = []; for (const i of out) if (i > 2 && !/^PHV|^PHM/.test(tok[i])) for (const ch of atob(tok[i])) bytes.push(ch.charCodeAt(0))
  return new TextDecoder().decode(new Uint8Array(bytes)).replace(/\u2581/g, ' ').trim()
}
/* ===== الأذن الثانية (NeMo Conformer-CTC small، NVIDIA) ===== */
const MEL = (() => { // ٨٠ مرشّحًا بمقياس Slaney
  const sp = 200 / 3, ms = 1000 / sp, ls = Math.log(6.4) / 27, up = ms + Math.log(8) / ls, hz = (m) => (m >= ms ? 1000 * Math.exp(ls * (m - ms)) : sp * m), p = Array.from({ length: 82 }, (_, i) => hz((up * i) / 81))
  return Array.from({ length: 80 }, (_, i) => { const [a, b, c] = p.slice(i, i + 3), w = []; for (let k = 0; k < 257; k++) { const f = (k * 16000) / 512, v = Math.max(0, Math.min((f - a) / (b - a), (c - f) / (c - b))); if (v > 0) w.push([k, (v * 2) / (c - a)]) } return w })
})()
const WIN = Float64Array.from({ length: 512 }, (_, i) => (i < 56 || i > 455 ? 0 : 0.5 - 0.5 * Math.cos((2 * Math.PI * (i - 56)) / 399)))
function fft(re, im) {
  const n = 512
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] } }
  for (let L = 2; L <= n; L <<= 1) { const h = L >> 1; for (let k = 0; k < h; k++) { const a = (-2 * Math.PI * k) / L, c = Math.cos(a), s = Math.sin(a); for (let i = k; i < n; i += L) { const j = i + h, x = re[j] * c - im[j] * s, y = re[j] * s + im[j] * c; re[j] = re[i] - x; im[j] = im[i] - y; re[i] += x; im[i] += y } } }
}
async function hear2(pcm) {
  const n = pcm.length, x = new Float64Array(n + 512); x[256] = pcm[0]; for (let i = 1; i < n; i++) x[256 + i] = pcm[i] - 0.97 * pcm[i - 1]
  const T = 1 + Math.floor(n / 160), F = new Float32Array(80 * T), re = new Float64Array(512), im = new Float64Array(512), P = new Float64Array(257)
  for (let t = 0; t < T; t++) { for (let i = 0; i < 512; i++) { re[i] = x[t * 160 + i] * WIN[i]; im[i] = 0 } fft(re, im); for (let k = 0; k < 257; k++) P[k] = re[k] * re[k] + im[k] * im[k]; for (let m = 0; m < 80; m++) { let e = 2 ** -24; for (const [k, w] of MEL[m]) e += P[k] * w; F[m * T + t] = Math.log(e) } }
  for (let m = 0; m < 80; m++) { let a = 0, v = 0; for (let t = 0; t < T; t++) a += F[m * T + t]; a /= T; for (let t = 0; t < T; t++) v += (F[m * T + t] - a) ** 2; v = Math.sqrt(v / (T - 1)) + 1e-5; for (let t = 0; t < T; t++) F[m * T + t] = (F[m * T + t] - a) / v }
  const L = (await ctc.run({ audio_signal: new ort.Tensor('float32', F, [1, 80, T]), length: ints([T], [1]) })).logprobs, V = L.dims[2], g = L.data; let out = '', prev = -1
  for (let t = 0; t < L.dims[1]; t++) { let b = 0; for (let i = 1; i < V; i++) if (g[t * V + i] > g[t * V + b]) b = i; if (b !== prev && b !== V - 1) out += ctok[b]; prev = b }
  return out.replace(/\u2581/g, ' ').trim()
}
let ready
onmessage = async ({ data }) => {
  try {
    if (data.t === 'load') { ready ??= load(data.two); await ready; postMessage({ t: 'ready' }) }
    else { await ready; const t0 = performance.now(), text = await hear(data.pcm), texts = [text]; if (ctc) try { texts.push(await hear2(data.pcm)) } catch { /* تكفي الأولى */ } postMessage({ t: 'text', id: data.id, text, texts, ms: Math.round(performance.now() - t0) }) }
  } catch (e) { if (data.t === 'load') ready = undefined; postMessage({ t: 'error', id: data.id, on: data.t, m: String(e?.message ?? e) }) }
}
