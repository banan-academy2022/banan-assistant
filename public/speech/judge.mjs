// الحكم على القراءة العربية من احتمالات المحرّك نفسها: الكلمة التي كتبها المحرّك بشكل آخر لا تُحسب خطأ
// إلا إذا كان صوتها أقرب إلى ما كتبه منه إلى كلمة النص بفارق واضح.
// قيست على ٢٢٥ قراءة مصنّعة: كلمة مختلفة فعلًا تُحسب من ٧، وفرق حرف واحد يبقى «غير مؤكد» غالبًا لأنه كثيرًا ما يكون خطأ السماع لا القراءة
export const HARD = 7, NEAR = 20, SOFT = 3
const MARKS = /[\u0610-\u061A\u064B-\u0652\u0670\u0640]/g, V = ['أإآاٱ', 'ةهت', 'ىيا', 'ؤوئء', 'ئيء']
export const clean = (w) => w.normalize('NFC').toLowerCase().replace(MARKS, '').replace(/[^\p{L}\p{N}]/gu, '')
export const norm = (w) => clean(w).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
const same = (a, b) => a === b || V.some((v) => v.includes(a) && v.includes(b))
export function vocab(txt) { const t = txt.split('\n').filter(Boolean).map((l) => l.slice(0, l.lastIndexOf(' '))); return { t, blank: t.length === 1025 ? 1024 : t.length - 1, memo: new Map() } }
export function greedy(L, T, K, vc) {
  const w = []; let p = -1
  for (let t = 0; t < T; t++) { let b = 0; const o = t * K; for (let i = 1; i < K; i++) if (L[o + i] > L[o + b]) b = i
    if (b !== vc.blank) { if (b !== p) { const s = vc.t[b]; if (s[0] === '\u2581' || !w.length) w.push({ w: s.replace('\u2581', ''), a: t, b: t }); else { const x = w[w.length - 1]; x.w += s; x.b = t } } else w[w.length - 1].b = t }
    p = b }
  return w.map((x) => ({ ...x, w: clean(x.w) })).filter((x) => x.w)
}
function arcs(words, vc) {
  const k = words.join(' '); let r = vc.memo.get(k); if (r) return r
  const s = words.map((w) => '\u2581' + w).join(''), A = []
  for (let i = 0; i < s.length; i++) for (let id = 1; id < vc.t.length; id++) { const t = vc.t[id]; if (id === vc.blank || !t || t.length > s.length - i) continue; let ok = true; for (let c = 0; c < t.length && ok; c++) { const x = t[c], y = s[i + c]; ok = x === y || (x !== '\u2581' && y !== '\u2581' && same(x, y)) } if (ok) A.push(i, i + t.length, id) }
  vc.memo.set(k, r = { n: s.length, A }); return r
}
/** أعلى احتمال أن يكون المقطع [a,b) هو هذه الكلمات */
export function fit(L, K, a, b, words, vc) {
  const { n, A } = arcs(words, vc), m = A.length / 3; let N = new Float64Array(n + 1).fill(-1e9), S = new Float64Array(m).fill(-1e9); N[0] = 0
  const E = new Float64Array(n + 1)
  for (let t = a; t < b; t++) { E.set(N); for (let k = 0; k < m; k++) { const e = A[k * 3 + 1]; if (S[k] > E[e]) E[e] = S[k] } const o = t * K; for (let k = 0; k < m; k++) S[k] = Math.max(S[k], E[A[k * 3]]) + L[o + A[k * 3 + 2]]; for (let i = 0; i <= n; i++) N[i] = E[i] + L[o + vc.blank] }
  let r = N[n]; for (let k = 0; k < m; k++) if (A[k * 3 + 1] === n && S[k] > r) r = S[k]; return r
}
const lev = (a, b) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c } return p[b.length] }
/** free: لم ينته النص بعد، فما بعد آخر كلمة ليس خطأ */
export function align(R, H, free) {
  const n = R.length, m = H.length, W = n + 1, c = new Float64Array((m + 1) * W).fill(1e9), op = new Uint8Array((m + 1) * W); c[0] = 0
  const put = (i, j, v, o) => { if (i <= m && j <= n && v < c[i * W + j] - 1e-9) { c[i * W + j] = v; op[i * W + j] = o } }
  for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) { const v = c[i * W + j]; if (v >= 1e9) continue
    if (i < m && j < n) { const a = H[i], b = R[j]; if (a === b) put(i + 1, j + 1, v, 1); else put(i + 1, j + 1, v + 0.3 + (0.6 * lev(a, b)) / Math.max(a.length, b.length), 2) }
    if (i + 1 < m && j < n && H[i] + H[i + 1] === R[j]) put(i + 2, j + 1, v + 0.05, 3)
    if (i < m && j + 1 < n && H[i] === R[j] + R[j + 1]) put(i + 1, j + 2, v + 0.05, 4)
    if (j < n) put(i, j + 1, v + 1, 5)
    if (i < m) put(i + 1, j, v + (R.slice(Math.max(0, j - 4), j + 1).includes(H[i]) ? 0.15 : 0.9), 6) }
  let j = n; if (free) { j = 0; for (let k = 1; k <= n; k++) if (c[m * W + k] < c[m * W + j] - 1e-9) j = k }
  const o = [], reach = j, D = [[], [1, 1], [1, 1], [2, 1], [1, 2], [0, 1], [1, 0]]; let i = m
  while (i || j) { const x = op[i * W + j]; i -= D[x][0]; j -= D[x][1]; o.push([x, i, j]) }
  return { ops: o.reverse(), reach }
}
/** verdict لكل كلمة: st = ok | maybe | sub | miss | wait، وd = الفارق */
/** skip: إطارات في أول المقطع حُكم عليها من قبل */
/** كلمات مفردة بينها صمت: المحرّك الإنجليزي يسمع قبل كل واحدة كلمة وهمية قصيرة (a، the)، فنسقطها إن لم تكن من المطلوب */
const GHOST = new Set('a the and as at an or they you i it la li lo us'.split(' '))
export function judge(L, T, K, ref, vc, free = true, skip = 0, lone = false) {
  const R = ref.map(norm), G = greedy(L, T, K, vc).filter((g) => g.a >= skip && !(lone && GHOST.has(g.w) && !R.includes(g.w))), { ops, reach } = align(R, G.map((g) => norm(g.w)), free), out = ref.map(() => ({ st: 'wait' })), anchors = []
  for (const [x, i, j] of ops) {
    if (x === 1 || x === 3) { const e = i + (x === 3 ? 1 : 0); out[j] = { st: 'ok', span: [i > 0 ? G[i - 1].b + 1 : skip, G[i].a, G[e].b + 1, G[e + 1]?.a ?? T] }; anchors.push({ j, end: G[i + (x === 3 ? 1 : 0)].b, next: G[i + (x === 3 ? 2 : 1)]?.a ?? T }) } else if (x === 4) out[j] = out[j + 1] = { st: 'ok' }
    else if (x === 2 || x === 5) { const a = i > 0 ? G[i - 1].b + 1 : skip, nx = i + (x === 2 ? 1 : 0), b = Math.max(a + 1, nx < G.length ? G[nx].a : T), d = fit(L, K, a, b, x === 2 ? [G[i].w] : [], vc) - fit(L, K, a, b, [clean(ref[j])], vc), h = x === 2 ? G[i].w : '', hard = h && lev(norm(h), R[j]) <= 1 ? NEAR : HARD
      out[j] = { st: d > hard ? (x === 2 ? 'sub' : 'miss') : d > SOFT ? 'maybe' : 'ok', d, heard: h, t: b, span: x === 2 ? [a, G[i].a, G[i].b + 1, b] : null } } }
  return { out, reach, anchors, heard: G }
}
