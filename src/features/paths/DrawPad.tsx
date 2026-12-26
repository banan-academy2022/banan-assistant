/** لوح رسم الحرف: يشاهد الحبر يمشي على الحرف من أوله ← يرسم فوق الرمادي ← يرسم وحده. لا يُحسب في النتيجة، ولا يتوقف عنده أحد. */
import { useEffect, useRef, useState } from 'react'
import { naskh, toTop } from './readText'
const Z = 320, N = 160, U = Z / N // اللوح بالبكسل، وشبكة الفحص
const num = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])
interface Shape { font: string; x: number; y: number; pen: number; m: Uint8Array; /** ترتيب ظهور كل خلية */ t: Float32Array; end: number; start: [number, number] }
const NC = 'اأإآدذرزوؤءىة'
/** أول حرف في كل قطعة متصلة من الكلمة: منه نعرف أين يبدأ القلم */
const runs = (g: string) => { const o: string[] = []; let on = false; for (const c of g.replace(/ـ/g, '')) { if (!on) o.push(c); on = !NC.includes(c) } return o }
function shape(g: string): Shape {
  const k = document.createElement('canvas'); k.width = k.height = Z; const c = k.getContext('2d', { willReadFrequently: true })!; c.direction = 'rtl'; c.textAlign = 'center'
  let f = 210, m = c.measureText(g); for (;;) { c.font = `600 ${f}px "Banan Naskh","IBM Plex Sans Arabic",sans-serif`; m = c.measureText(g); if ((m.actualBoundingBoxLeft + m.actualBoundingBoxRight <= 262 && m.actualBoundingBoxAscent + m.actualBoundingBoxDescent <= 236) || f < 40) break; f -= 6 }
  const x = Z / 2 + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, y = Z / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; c.fillText(g, x, y)
  const d = c.getImageData(0, 0, Z, Z).data, M = new Uint8Array(N * N); for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) M[a * N + b] = d[((a * U + 1) * Z + b * U + 1) * 4 + 3] > 90 ? 1 : 0
  // القطع المتصلة: الأجسام من اليمين إلى اليسار، ثم النقاط
  const id = new Int16Array(N * N).fill(-1), P: number[][] = []
  for (let s = 0; s < M.length; s++) if (M[s] && id[s] < 0) { const q = [s]; id[s] = P.length; for (let h = 0; h < q.length; h++) near(q[h], (n) => { if (M[n] && id[n] < 0) { id[n] = P.length; q.push(n) } }); P.push(q) }
  const big = Math.max(1, ...P.map((p) => p.length)), body = P.filter((p) => p.length > big * 0.3).sort((a, b) => Math.max(...b.map(col)) - Math.max(...a.map(col))), dots = P.filter((p) => p.length <= big * 0.3 && p.length > 3).sort((a, b) => Math.max(...b.map(col)) - Math.max(...a.map(col)))
  const T = new Float32Array(N * N).fill(-1), R = runs(g); let at = 0, start: [number, number] = [Z / 2, Z / 2]
  const flow = (p: number[], s: number) => { const D = new Map([[s, 0]]), q = [s]; let e = 0; for (let h = 0; h < q.length; h++) near(q[h], (n) => { if (M[n] && !D.has(n)) { e = D.get(q[h])! + 1; D.set(n, e); q.push(n) } }); p.forEach((n) => { T[n] = at + (D.get(n) ?? e) }); at += e + 14 }
  body.forEach((p, i) => { const a = R[i] ?? '', cs = p.map(col), rs = p.map(row), l = Math.min(...cs), r = Math.max(...cs), t = Math.min(...rs), b = Math.max(...rs), low = (f: (n: number) => number, ok: (n: number) => boolean) => p.filter(ok).reduce((x, n) => (f(n) < f(x) ? n : x), p.filter(ok)[0] ?? p[0])
    const s = 'الأإآدذ'.includes(a) || (a === 'ك' && !g.includes('ـ') && R.length === 1) ? low(row, (n) => col(n) > l + (r - l) * 0.55) : 'حجخ'.includes(a) && !g.startsWith('ـ') ? low(col, (n) => row(n) < t + (b - t) * 0.4) : low((n) => -col(n), () => true)
    if (!i) start = [col(s) * U + 1, row(s) * U + 1]; flow(p, s) })
  dots.forEach((p) => flow(p, p[0]))
  return { font: c.font, x, y, pen: Math.max(9, Math.min(20, f * 0.085)), m: M, t: T, end: at, start }
}
const col = (n: number) => n % N, row = (n: number) => Math.floor(n / N)
function near(n: number, f: (n: number) => void) { const a = row(n), b = col(n); if (b > 0) f(n - 1); if (b < N - 1) f(n + 1); if (a > 0) f(n - N); if (a < N - 1) f(n + N) }
/** يوسّع الشكل r خلايا */
function fat(m: Uint8Array, r: number) { const o = new Uint8Array(N * N); for (let n = 0; n < m.length; n++) if (m[n]) { const a = row(n), b = col(n); for (let y = Math.max(0, a - r); y <= Math.min(N - 1, a + r); y++) for (let x = Math.max(0, b - r); x <= Math.min(N - 1, b + r); x++) if ((y - a) ** 2 + (x - b) ** 2 <= r * r) o[y * N + x] = 1 } return o }
const box = (m: Uint8Array) => { let l = N, r = 0, t = N, b = 0; for (let n = 0; n < m.length; n++) if (m[n]) { const x = col(n), y = row(n); if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y } return { l, r, t, b, w: Math.max(1, r - l), h: Math.max(1, b - t) } }
export function DrawPad({ items, onDone }: { items: [string, string][]; onDone: () => void }) {
  const [i, setI] = useState(0), [way, setWay] = useState<'see' | 'over' | 'alone'>('see'), [msg, setMsg] = useState<'' | 'ok' | 'more' | 'out'>(''), [n, setN] = useState(0), [rdy, setRdy] = useState(false), cv = useRef<HTMLCanvasElement>(null), S = useRef<Shape | null>(null), D = useRef({ on: false, x: 0, y: 0, ink: new Uint8Array(N * N), pts: [] as [number, number][][] }), raf = useRef(0), ink = useRef<HTMLCanvasElement | null>(null), g = items[i][0]
  const ctx = () => cv.current!.getContext('2d')!
  const paint = (grey: string | null, dot: boolean) => { const c = ctx(), s = S.current!; c.clearRect(0, 0, Z, Z); c.direction = 'rtl'; c.textAlign = 'center'; c.strokeStyle = '#c9d6c9'; c.lineWidth = 2; if (grey) { c.font = s.font; c.fillStyle = grey; c.fillText(g, s.x, s.y) } c.beginPath(); c.setLineDash([6, 7]); c.moveTo(14, s.y); c.lineTo(Z - 14, s.y); c.stroke(); c.setLineDash([]); if (dot) { c.fillStyle = '#b98a35'; c.beginPath(); c.arc(s.start[0], s.start[1], 8, 0, 7); c.fill() } }
  const demo = () => { cancelAnimationFrame(raf.current); const s = S.current!, t0 = performance.now(), ms = Math.min(4200, 900 + s.end * 7), slow = matchMedia('(prefers-reduced-motion: reduce)').matches; const f = (t: number) => { if (!cv.current) return; const k = slow ? 1 : Math.min(1, (t - t0) / ms), e = k * (s.end + 1); paint('#d5ddd5', true); const o = ink.current ??= Object.assign(document.createElement('canvas'), { width: Z, height: Z }), c = o.getContext('2d')!; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, Z, Z); c.fillStyle = '#3a374b'; for (let q = 0; q < s.t.length; q++) if (s.t[q] >= 0 && s.t[q] <= e) c.fillRect((q % N) * U - 2, Math.floor(q / N) * U - 2, U + 4, U + 4); c.globalCompositeOperation = 'destination-in'; c.direction = 'rtl'; c.textAlign = 'center'; c.font = s.font; c.fillText(g, s.x, s.y); ctx().drawImage(o, 0, 0); if (k < 1) raf.current = requestAnimationFrame(f) }; raf.current = requestAnimationFrame(f) }
  const wipe = (w = way) => { cancelAnimationFrame(raf.current); D.current.ink.fill(0); D.current.pts = []; D.current.on = false; setMsg(''); if (w === 'see') demo(); else paint(w === 'over' ? '#d5ddd5' : null, w === 'over') }
  useEffect(() => { let on = true; naskh().then(() => { if (on && cv.current) { S.current = shape(g); setRdy(true); wipe('see') } }); return () => { on = false; cancelAnimationFrame(raf.current) } }, [i]) // eslint-disable-line react-hooks/exhaustive-deps
  const to = (w: typeof way) => { setWay(w); setN(0); wipe(w) }
  const pt = (e: React.PointerEvent): [number, number] => { const r = cv.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * Z, ((e.clientY - r.top) / r.height) * Z] }
  const line = (a: [number, number], b: [number, number]) => { const c = ctx(), p = S.current!.pen; c.strokeStyle = '#4b7550'; c.lineWidth = p; c.lineCap = 'round'; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0] + 0.01, b[1]); c.stroke(); const k = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / U) || 1, R = Math.max(1, Math.round(p / 2 / U)); for (let q = 0; q <= k; q++) { const x = Math.round((a[0] + ((b[0] - a[0]) * q) / k) / U), y = Math.round((a[1] + ((b[1] - a[1]) * q) / k) / U); for (let v = Math.max(0, y - R); v <= Math.min(N - 1, y + R); v++) for (let u = Math.max(0, x - R); u <= Math.min(N - 1, x + R); u++) D.current.ink[v * N + u] = 1 } }
  const move = (e: React.PointerEvent) => { const d = D.current; if (!d.on) return; const p = pt(e); line([d.x, d.y], p); d.x = p[0]; d.y = p[1]; d.pts.at(-1)?.push(p) }
  const check = () => { const s = S.current!, d = D.current; let core = s.m, ink = d.ink
    if (way === 'alone') { // المكان والحجم لا يهمّان: نطابق الإطارين
      const a = box(ink), b = box(core), o = new Uint8Array(N * N), kw = a.w / b.w, kh = a.h / b.h, r = kw / kh; if (r > 2.2 || r < 0.45 || a.w < 12 && a.h < 12) { setN(n + 1); setMsg('out'); return }
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = Math.round(a.l + (x - b.l) * kw), v = Math.round(a.t + (y - b.t) * kh); if (u >= 0 && v >= 0 && u < N && v < N && ink[v * N + u]) o[y * N + x] = 1 } ink = o }
    const near_ = way === 'over' ? 4 : 9, I = fat(ink, way === 'over' ? 2 : 8), W = fat(core, near_); let c = 0, hit = 0, k = 0, out = 0; for (let q = 0; q < N * N; q++) { if (core[q]) { c++; if (I[q]) hit++ } if (ink[q]) { k++; if (!W[q]) out++ } }
    const ok = hit / c > (way === 'over' ? 0.82 : 0.78) && out / Math.max(1, k) < (way === 'over' ? 0.2 : 0.3); setN(n + 1); setMsg(ok ? 'ok' : hit / c <= (way === 'over' ? 0.82 : 0.78) ? 'more' : 'out')
    if (!ok && way === 'alone') { const P = d.pts; paint('#d5ddd5', false); P.forEach((l) => l.forEach((q, j) => line(l[Math.max(0, j - 1)], q))) } }
  const next = () => { if (i + 1 < items.length) { setWay('see'); setN(0); setMsg(''); setI(i + 1); toTop() } else onDone() }
  return <div className="rp-c"><p className="rp-do">{way === 'see' ? 'شاهد كيف يُكتب' : way === 'over' ? 'ارسم بإصبعك فوق الرمادي، وابدأ من النقطة' : 'والآن ارسمه وحدك'}</p>{way !== 'alone' && <p className="pp-hint">{items[i][1]}</p>}
    <canvas ref={cv} width={Z} height={Z} className="rp-cv" data-way={way} aria-label={`لوح كتابة ${g}`} onPointerDown={(e) => { if (way === 'see' || msg === 'ok' || !rdy) return; try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* */ } const p = pt(e), d = D.current; d.on = true; d.x = p[0]; d.y = p[1]; d.pts.push([p]); line(p, p); if (msg) setMsg('') }} onPointerMove={move} onPointerUp={() => { D.current.on = false }} onPointerCancel={() => { D.current.on = false }} />
    {msg && <div className={'rp-say ' + (msg === 'ok' ? 'ok' : 'no')} role="status">{msg === 'ok' ? 'كتبته جيدًا' : msg === 'more' ? 'بقي جزء منه. أكمله، ولا تنس النقاط.' : way === 'over' ? 'خرجت عن الحرف. امسح وحاول ببطء.' : 'قارن بالرمادي، ثم امسح وحاول.'}</div>}
    <div className="rp-row">{way === 'see' ? <><button type="button" className="rp-low" disabled={!rdy} onClick={demo}>شاهد مرة أخرى</button><button type="button" className="rp-go" disabled={!rdy} onClick={() => to('over')}>سأكتبه</button></> : <><button type="button" className="rp-low" onClick={() => wipe()}>امسح</button>{msg === 'ok' || n >= 2 ? <button type="button" className="rp-go" onClick={() => (way === 'over' ? to('alone') : next())}>التالي</button> : <button type="button" className="rp-go" onClick={check}>انتهيت</button>}</>}</div><small>{num(i + 1)} من {num(items.length)}</small></div>
}
