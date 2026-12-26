// أذن القراءة (عربي وإنجليزي): تعمل داخل الجهاز، ولا يخرج الصوت منه. تسمع القراءة أثناءها وتحكم على كل كلمة من النص المعروف سلفًا.
import * as ort from './ort.wasm.min.mjs'
import { clean, judge, vocab } from './judge.mjs'
import { haraka, open } from './haraka.mjs'
import { mel } from './mel.mjs'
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
  // أذن الحركات صغيرة (نحو ١٠٠ ك.ب)، وغيابها لا يوقف شيئًا
  if (lang === 'ar') open().catch(() => { /* بلا تنبيه حركات */ })
  const G = LANG[lang], need = ['ort-wasm-simd-threaded.wasm', G.k, ...G.m], all = need.reduce((a, f) => a + SIZE[f], 0); let done = 0, last = -1
  const seen = (n) => { done += n; const p = Math.min(99, Math.floor((done / all) * 100)); if (p !== last) { last = p; postMessage({ t: 'load', p }) } }
  const wasm = await get(need[0], seen), tk = await get(G.k, seen), m = new Uint8Array(G.m.reduce((a, f) => a + SIZE[f], 0)); let at = 0
  for (const f of G.m) { m.set(new Uint8Array(await get(f, seen)), at); at += SIZE[f] }
  vc = vocab(new TextDecoder().decode(tk)); X = G.X; FR = 1280 / X; ort.env.wasm.numThreads = 1; ort.env.wasm.wasmBinary = wasm; ort.env.wasm.wasmPaths = new URL('./', import.meta.url).href
  S = await ort.InferenceSession.create(m, { executionProviders: ['wasm'], logSeverityLevel: 3 })
}
async function probs(pcm) {
  const { F, T } = mel(pcm)
  for (let m = 0; m < 80; m++) { let a = 0, v = 0; for (let t = 0; t < T; t++) a += F[m * T + t]; a /= T; for (let t = 0; t < T; t++) v += (F[m * T + t] - a) ** 2; v = Math.sqrt(v / (T - 1)) + 1e-5; for (let t = 0; t < T; t++) F[m * T + t] = (F[m * T + t] - a) / v }
  const L = (await S.run({ audio_signal: new ort.Tensor('float32', F, [1, 80, T]), length: new ort.Tensor('int64', BigInt64Array.of(BigInt(T)), [1]) })).logprobs
  return { L: L.data, T: L.dims[1], K: L.dims[2] }
}
/* القراءة الجارية. ما ثبت الحكم عليه لا يُعاد، فلا يطول العمل مع طول النص */
let R = null
const start = (ref, lone, full) => { R = { ref, lone, /* الكلمات بحركاتها */ full, all: [], cut: 0, span: new Map(), fixed: [], buf: new Float32Array(0), at: 0, skip: 0, seen: 0, end: false, busy: false, ms: 0, good: new Set(), bad: new Map() } }
function push(pcm) { if (!R || R.end) return; const b = new Float32Array(R.buf.length + pcm.length); b.set(R.buf); b.set(pcm, R.buf.length); R.buf = b; if (R.full) R.all.push(pcm); R.seen += pcm.length; tick() }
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
    // أين قيلت كل كلمة، بالعيّنات من أول التسجيل
    if (r.full) j.out.forEach((o, q) => { if (o.span) r.span.set(k0 + q, o.span.map((x) => r.cut + x * FR)) })
    keep(j.out, false); keep(out, !last)
    postMessage({ t: 'live', out: [...r.fixed, ...out].map(({ st, heard }) => ({ st, heard })), reach: k0 + j.reach })
    r.last = { out, reach: k0 + j.reach }
    if (!last && T > 100 * X) { // أكثر من ٨ ثوانٍ: نثبّت ما قبل آخر ثانيتين عند كلمتين صحيحتين متتاليتين
      let c = null; for (let q = 0; q + 1 < j.anchors.length; q++) { const a = j.anchors[q], b = j.anchors[q + 1]; if (b.j === a.j + 1 && b.end < T - 25 * X) c = a }
      if (c) { r.fixed.push(...j.out.slice(0, c.j + 1)); const from = Math.max(0, c.next - 14 * X); r.buf = r.buf.slice(from * FR); r.cut += from * FR; r.skip = c.next - from }
      else if (T > 300 * X) { const from = T - 150 * X; r.fixed.push(...j.out.slice(0, j.reach).map((o) => (o.st === 'wait' ? { st: 'maybe' } : o))); r.buf = r.buf.slice(from * FR); r.cut += from * FR; r.skip = 25 * X }
    }
  } catch (e) { postMessage({ t: 'error', m: String(e?.message ?? e) }) } finally { r.ms = performance.now() - t0; r.busy = false }
  if (last) finish(r); else if (R === r) tick()
}
/** الحركات بعد انتهاء القراءة: كل كلمة لم تُحسب خطأ وحدها، وحدّها أهدأ موضع بينها وبين جارتها */
function marks(r, out) {
  if (!r.full || !r.span.size) return
  try {
    const n = r.all.reduce((a, x) => a + x.length, 0), p = new Float32Array(n); let at = 0; for (const x of r.all) { p.set(x, at); at += x.length }
    const { F, T } = mel(p), e = new Float32Array(T); for (let t = 0; t < T; t++) for (let m = 0; m < 60; m++) e[t] += F[m * T + t]
    const quiet = (a, b, last) => { a = Math.max(0, Math.min(T - 1, a)); b = Math.max(a, Math.min(T - 1, b)); let q = a; for (let t = a; t <= b; t++) if (last ? e[t] <= e[q] : e[t] < e[q]) q = t; return q }
    for (const [k, s] of r.span) { if ((out[k]?.st !== 'ok' && out[k]?.st !== 'maybe') || !r.full[k]) continue; const [f, a, b, x] = s.map((v) => Math.round(v / HOP)), h = haraka(F, T, quiet(Math.max(f, a - 60), a, true), quiet(b, Math.min(x, b + 60), false) + 1, r.full[k]); if (h >= 0) out[k].har = h }
  } catch { /* تنبيه إضافي فقط */ }
}
function finish(r) { if (r.sent) return; r.sent = true; const o = r.last ?? { out: [], reach: 0 }; const out = [...r.fixed, ...o.out].map(({ st, heard }) => ({ st, heard })); marks(r, out); postMessage({ t: 'final', out, reach: o.reach, ms: Math.round(r.ms) }) }
let ready
onmessage = async ({ data: d }) => {
  try {
    if (d.t === 'load') { ready ??= load(d.lang === 'en' ? 'en' : 'ar'); await ready; postMessage({ t: 'ready' }) }
    else if (d.t === 'start') start(d.ref.map((w) => clean(w) || w), !!d.lone, d.full ?? null); else if (d.t === 'pcm') push(d.pcm); else if (d.t === 'stop' && R) { R.end = true; tick() }
  } catch (e) { if (d.t === 'load') ready = undefined; postMessage({ t: 'error', on: d.t, m: String(e?.message ?? e) }) }
}
