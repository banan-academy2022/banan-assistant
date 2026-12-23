// تحويل الكلام الإنجليزي إلى نص داخل جهاز الطالب. لا يخرج الصوت من الجهاز.
import * as ort from './ort.wasm.min.mjs'
const FILES = ['encoder.ort', 'decoder.ort', 'tokens.txt', 'ort-wasm-simd-threaded.wasm'], SIZE = { 'encoder.ort': 13281600, 'decoder.ort': 30412256, 'tokens.txt': 549350, 'ort-wasm-simd-threaded.wasm': 11210254 }
const TOTAL = Object.values(SIZE).reduce((a, b) => a + b, 0), STORE = 'banan-speech-1', L = 6
let enc, dec, tok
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
async function load() {
  let done = 0, last = 0
  const seen = (n) => { done += n; const p = Math.min(99, Math.floor((done / TOTAL) * 100)); if (p !== last) { last = p; postMessage({ t: 'load', p }) } }
  const b = []; for (const f of FILES) b.push(await get(f, seen))
  tok = new TextDecoder().decode(b[2]).split('\n').map((l) => l.slice(0, l.lastIndexOf('\t') >= 0 ? l.lastIndexOf('\t') : l.lastIndexOf(' ')))
  ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = b[3]; ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href
  const o = { executionProviders: ['wasm'] }
  enc = await ort.InferenceSession.create(new Uint8Array(b[0]), o); dec = await ort.InferenceSession.create(new Uint8Array(b[1]), o)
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
let ready
onmessage = async ({ data }) => {
  try {
    if (data.t === 'load') { ready ??= load(); await ready; postMessage({ t: 'ready' }) }
    else { await ready; const t0 = performance.now(), text = await hear(data.pcm); postMessage({ t: 'text', id: data.id, text, ms: Math.round(performance.now() - t0) }) }
  } catch (e) { if (data.t === 'load') ready = undefined; postMessage({ t: 'error', id: data.id, on: data.t, m: String(e?.message ?? e) }) }
}
