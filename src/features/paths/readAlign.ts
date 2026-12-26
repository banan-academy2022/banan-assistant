/** مقارنة ما سمعه الجهاز بالنص كلمة كلمة، أثناء القراءة وبعدها. الخطأ هو الواضح فقط، والمشكوك فيه يُعرض ولا يُحسب. */
export interface Heard { w: string; /** نهائي من الخدمة، لا تخمين مؤقت */ fin: boolean; /** دقة اللفظ من ١٠٠ إن وُجدت */ acc?: number }
export type St = 'wait' | 'ok' | 'maybe' | 'sub' | 'miss' | 'bad'
export interface Out { st: St; heard?: string; /** الكلمة صحيحة، وحركة هذا الحرف سُمعت مختلفة. تنبيه لا خطأ */ har?: number }
export const isErr = (s: St) => s === 'sub' || s === 'miss' || s === 'bad'
export const words = (t: string) => t.split(/\s+/).filter((w) => norm(w))
export const norm = (w: string) => w.toLowerCase().normalize('NFKC').replace(/[\u064B-\u0652\u0670\u0640\u0610-\u061A]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[^\p{L}\p{N}]/gu, '')
const lev = (a: string, b: string) => { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c } return p[b.length] }
/** قريبة جدًا: حرف واحد في كلمة من أربعة أحرف فأكثر. قد يكون الخطأ من الجهاز */
const near = (a: string, b: string) => Math.min(a.length, b.length) >= 4 && Math.abs(a.length - b.length) <= 1 && lev(a, b) <= 1

/** done: انتهت القراءة، فيُحسب آخر ما قيل. وأثناءها تُترك آخر ثلاث كلمات غير نهائية لأن التخمين يتغيّر */
export function align(ref: string[], heard: Heard[], done: boolean): { out: Out[]; reach: number; extra: number } {
  const R = ref.map(norm), H = heard.map((h) => ({ ...h, n: norm(h.w) })).filter((h) => h.n), n = R.length, m = H.length
  type C = { c: number; op: string }
  const D: C[][] = Array.from({ length: m + 1 }, () => Array.from({ length: n + 1 }, () => ({ c: Infinity, op: '' })))
  D[0][0] = { c: 0, op: '' }
  const put = (i: number, j: number, c: number, op: string) => { if (i <= m && j <= n && c < D[i][j].c - 1e-9) D[i][j] = { c, op } }
  for (let i = 0; i <= m; i++) for (let j = 0; j <= n; j++) { const c = D[i][j].c; if (c === Infinity) continue
    if (i < m && j < n) { const a = H[i].n, b = R[j]; put(i + 1, j + 1, c + (a === b ? 0 : near(a, b) ? 0.4 : 0.85), a === b ? 'ok' : near(a, b) ? 'maybe' : 'sub') }
    if (i + 1 < m && j < n && H[i].n + H[i + 1].n === R[j]) put(i + 2, j + 1, c + 0.05, 'split')
    if (i < m && j + 1 < n && H[i].n === R[j] + R[j + 1]) put(i + 1, j + 2, c + 0.05, 'join')
    if (j < n) put(i, j + 1, c + 1, 'miss')
    // أعاد كلمة ليصحّح نفسه: ليست خطأ
    if (i < m) put(i + 1, j, c + (R.slice(Math.max(0, j - 4), j + 1).includes(H[i].n) ? 0.15 : 0.9), 'extra')
  }
  let j = 0; for (let k = 1; k <= n; k++) if (D[m][k].c < D[m][j].c - 1e-9) j = k
  const out: Out[] = R.map(() => ({ st: 'wait' })), reach = j; let i = m, extra = 0
  const acc = (h: Heard, s: St): St => h.acc === undefined || s !== 'ok' ? s : h.acc < 50 ? 'bad' : h.acc < 70 ? 'maybe' : 'ok'
  while (i > 0 || j > 0) { const op = D[i][j].op
    if (op === 'miss') out[--j] = { st: 'miss' }
    else if (op === 'extra') { i--; if (!R.slice(Math.max(0, j - 4), j + 1).includes(H[i].n)) extra++ }
    else if (op === 'split') { i -= 2; out[--j] = { st: 'ok' } }
    else if (op === 'join') { i--; out[--j] = { st: 'ok' }; out[--j] = { st: 'ok' } }
    else { i--; j--; const s = acc(H[i], op as St); out[j] = { st: s, heard: s === 'ok' ? undefined : H[i].w } } }
  if (!done && m && !H[m - 1].fin) for (let k = Math.max(0, reach - 3); k < reach; k++) if (isErr(out[k].st)) out[k] = { st: 'wait' }
  if (done) for (let k = reach; k < n; k++) out[k] = { st: 'wait' }
  return { out, reach, extra }
}
