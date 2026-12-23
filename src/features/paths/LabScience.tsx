/** مختبرات العلوم: مشاهد مرسومة بحركة حقيقية (نابض، طفو، اندفاع ماء). تسارع الجاذبية ١٠ كما في الكتاب. */
import { useEffect, useRef, useState } from 'react'
import type { LabProps } from './Lab'

const ar = (n: number | string) => String(n).replace('.', ',').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])
type Ctx = CanvasRenderingContext2D
const still = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
/** لوحة عرضها ٣٦٠ وحدة، تُرسم كل إطار وتتوقف إذا اختفت الصفحة */
function Stage({ h, draw, label }: { h: number; draw: (c: Ctx, dt: number, t: number) => void; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null), fn = useRef(draw)
  useEffect(() => { fn.current = draw })
  useEffect(() => {
    const el = ref.current!, c = el.getContext('2d')!; let id = 0, last = performance.now(), on = true
    const loop = (now: number) => {
      if (!on) return
      const w = el.clientWidth || 360, r = Math.min(2.5, window.devicePixelRatio || 1), W = Math.round(w * r), H = Math.round((w * h / 360) * r)
      if (el.width !== W || el.height !== H) { el.width = W; el.height = H }
      const dt = Math.min(0.04, (now - last) / 1000); last = now
      c.setTransform(W / 360, 0, 0, W / 360, 0, 0); c.clearRect(0, 0, 360, h); c.direction = 'rtl'; c.textAlign = 'center'; c.lineCap = 'round'; c.lineJoin = 'round'
      fn.current(c, still() ? 0.04 : dt, now / 1000); id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop); return () => { on = false; cancelAnimationFrame(id) }
  }, [h])
  return <canvas ref={ref} role="img" aria-label={label} style={{ aspectRatio: `360 / ${h}` }} />
}
const T = (c: Ctx, s: string, x: number, y: number, size = 15, col = '#2b2938') => { c.font = `700 ${size}px "IBM Plex Sans Arabic", sans-serif`; c.fillStyle = col; c.fillText(s, x, y) }
const box = (c: Ctx, x: number, y: number, w: number, h: number, r: number, f: string | CanvasGradient) => { c.beginPath(); c.roundRect(x, y, w, h, r); c.fillStyle = f; c.fill() }
const grad = (c: Ctx, y0: number, y1: number, ...s: string[]) => { const g = c.createLinearGradient(0, y0, 0, y1); s.forEach((x, i) => g.addColorStop(i / (s.length - 1), x)); return g }
const arrow = (c: Ctx, x: number, y: number, dx: number, dy: number, col: string, w = 5) => { const a = Math.atan2(dy, dx), n = Math.hypot(dx, dy); if (n < 4) return; c.strokeStyle = c.fillStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx - Math.cos(a) * w, y + dy - Math.sin(a) * w); c.stroke(); c.beginPath(); c.moveTo(x + dx + Math.cos(a) * w, y + dy + Math.sin(a) * w); c.lineTo(x + dx - Math.cos(a - 0.6) * w * 2, y + dy - Math.sin(a - 0.6) * w * 2); c.lineTo(x + dx - Math.cos(a + 0.6) * w * 2, y + dy - Math.sin(a + 0.6) * w * 2); c.fill() }
interface Bit { x: number; y: number; vx: number; vy: number; life: number; col: string; s: number }
const burst = (l: Bit[], x: number, y: number, n: number, cols: string[], v = 160) => { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, q = v * (0.3 + Math.random()); l.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q - 60, life: 1, col: cols[i % cols.length], s: 2 + Math.random() * 4 }) } }
const bits = (c: Ctx, l: Bit[], dt: number, g = 420) => { for (const b of l) { b.vy += g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt * 1.1; c.globalAlpha = Math.max(0, b.life); c.fillStyle = b.col; c.beginPath(); c.arc(b.x, b.y, b.s, 0, 6.3); c.fill() } c.globalAlpha = 1; for (let i = l.length; i--;) if (l[i].life <= 0) l.splice(i, 1) }
const STAR = ['#e2b04a', '#4b7550', '#6c906c', '#f6c453', '#7e79a0']
const Num = ({ l }: { l: [string, string][] }) => <div className="lb-n">{l.map(([a, b]) => <span key={a}>{a}<b>{b}</b></span>)}</div>
const Slide = ({ label, v, set, min, max, step = 1, show, off }: { label: string; v: number; set: (n: number) => void; min: number; max: number; step?: number; show: string; off?: boolean }) => <label className="lb-r"><span>{label}<b>{show}</b></span><input type="range" dir="ltr" min={min} max={max} step={step} value={v} disabled={off} onChange={(e) => set(+e.target.value)} /></label>

/* ---------- ١٥: الميزان ---------- */
const MAT: [string, number, string, string][] = [['خشب', 0.7, '#c99a5b', '#94682f'], ['ألومنيوم', 2.7, '#c9d3dc', '#8d9aa6'], ['حديد', 7.86, '#6b6f7c', '#43464f'], ['نحاس', 8.92, '#cf7f4a', '#944f24'], ['ذهب', 19.3, '#f3c53f', '#b98a10']]
export function Scene({ m, win, done }: LabProps) {
  const [v, setV] = useState(30), [k, setK] = useState(2), [free, setFree] = useState(false), [said, setSaid] = useState('')
  const s = useRef({ a: 0, w: 0, l: [] as Bit[], fired: -1 }), M = MAT[k], vol = m === 1 ? v : 30, mR = vol * M[1], mL = 81
  const diff = mR - mL, ok = m === 1 && Math.abs(diff) < 4
  useEffect(() => { setV(30); setK(2); if (m > 0) setFree(true) }, [m])
  useEffect(() => { if (!done && free && ((m === 1 && ok) || (m === 2 && M[1] > 7.9 && k !== 2))) { const i = setTimeout(win, 900); return () => clearTimeout(i) } })
  useEffect(() => { if (m === 0 && free && !done) { const i = setTimeout(win, 1500); return () => clearTimeout(i) } }, [free]) // eslint-disable-line react-hooks/exhaustive-deps
  const draw = (c: Ctx, dt: number) => {
    const q = s.current, target = !free ? 0 : ok ? 0 : Math.max(-0.3, Math.min(0.3, diff * 0.0024 + Math.sign(diff) * 0.03))
    q.w += (target - q.a) * 60 * dt; q.w *= Math.exp(-2.6 * dt); q.a += q.w * dt
    box(c, 0, 0, 360, 270, 0, grad(c, 0, 270, '#e9f0ea', '#cfdccf')); box(c, 0, 238, 360, 32, 0, '#b3917a')
    c.fillStyle = '#484454'; c.beginPath(); c.moveTo(172, 74); c.lineTo(188, 74); c.lineTo(196, 230); c.lineTo(164, 230); c.fill(); box(c, 118, 226, 124, 14, 7, '#3a374b')
    c.save(); c.translate(180, 70); c.rotate(q.a); box(c, -122, -6, 244, 12, 6, '#e2b04a'); c.restore(); c.fillStyle = '#3a374b'; c.beginPath(); c.arc(180, 70, 10, 0, 7); c.fill()
    const pan = (sx: number, mt: typeof M, vv: number, mass: number) => {
      const x = 180 + sx * 114 * Math.cos(q.a), y = 70 + sx * 114 * Math.sin(q.a), sw = -q.w * 6 * sx
      c.strokeStyle = '#6d6a7c'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 44 + sw, y + 92); c.moveTo(x, y); c.lineTo(x + 44 + sw, y + 92); c.stroke()
      const e = Math.cbrt(vv) * 17, g = c.createLinearGradient(x - e / 2, 0, x + e / 2, 0); g.addColorStop(0, mt[2]); g.addColorStop(1, mt[3])
      box(c, x - e / 2 + sw, y + 93 - e, e, e, 5, g); c.fillStyle = '#ffffff44'; c.fillRect(x - e / 2 + sw + 4, y + 97 - e, e - 8, 4)
      c.fillStyle = '#484454'; c.beginPath(); c.ellipse(x + sw, y + 93, 54, 13, 0, 0, Math.PI); c.fill(); T(c, `${ar(Math.round(mass))} غم`, x + sw, y + 126, 15)
    }
    pan(1, M, vol, mR); pan(-1, MAT[1], 30, mL)
    if (done && q.fired !== m) { q.fired = m; burst(q.l, 180, 60, 40, STAR) } bits(c, q.l, dt)
  }
  const guess = (g: string) => { setSaid(g); setFree(true) }
  return <><Stage h={270} draw={draw} label={`ميزان: ${M[0]} ${Math.round(mR)} غم، وألومنيوم ٨١ غم`} />
    {m === 0 ? (!free ? <div className="lb-c"><button type="button" className="lb-b" onClick={() => guess('حديد')}>الحديد</button><button type="button" className="lb-b" onClick={() => guess('ألومنيوم')}>الألومنيوم</button><button type="button" className="lb-b" onClick={() => guess('معًا')}>يتوازنان</button></div> : <p className="lb-set">{said === 'حديد' ? 'توقعك صحيح!' : 'انظر، نزل الحديد.'}</p>)
      : m === 1 ? <Slide label="حجم الحديد" v={v} set={setV} min={2} max={30} show={`${ar(v)} سم³`} off={done} />
        : <div className="lb-c">{MAT.map((x, i) => i !== 1 && <button key={x[0]} type="button" className="lb-b" aria-pressed={k === i} disabled={done} onClick={() => setK(i)}>{x[0]}</button>)}</div>}
    {free && <Num l={[[`كثافة ال${M[0]}`, `${ar(M[1])} غم/سم³`], ['كثافة الألومنيوم', '٢,٧ غم/سم³']]} />}</>
}

/* ---------- ١٦: الإسفنجة والبالون ---------- */
export function Scene16({ m, win, done }: LabProps) {
  const [up, setUp] = useState(false), [n, setN] = useState(1), [many, setMany] = useState(false), [push, setPush] = useState(false), [pop, setPop] = useState(false)
  const s = useRef({ d: 0, v: 0, r: 0, p: 0, hold: 0, l: [] as Bit[], fired: -1 }), F = n * 60, A = up ? 1 : 3, P = F / A
  useEffect(() => { setN(1); if (m === 1) setUp(false) }, [m])
  useEffect(() => { if (!done && ((m === 0 && up) || (m === 1 && n === 3 && !up))) { const i = setTimeout(win, 1100); return () => clearTimeout(i) } }) // عندما تستقر الحركة
  const bang = useRef(() => {}), safe = useRef(() => {})
  bang.current = () => { setPop(true); setPush(false); setTimeout(() => setPop(false), 1600) }; safe.current = () => { if (!done) win() }
  const draw = (c: Ctx, dt: number) => {
    const q = s.current; box(c, 0, 0, 360, 270, 0, grad(c, 0, 270, '#eef1f6', '#d8dfe8')); box(c, 0, 240, 360, 30, 0, '#b3917a')
    if (m < 2) {
      const to = 14 + P * 0.32; q.v += (to - q.d) * 120 * dt; q.v *= Math.exp(-7 * dt); q.d += q.v * dt; q.r += ((up ? 1 : 0) - q.r) * Math.min(1, dt * 7)
      const w = 130 - 78 * q.r, h = 34 + 58 * q.r, top = 176 + q.d, L = 180 - w / 2, R = 180 + w / 2
      c.beginPath(); c.moveTo(50, 240); c.lineTo(50, 184); c.quadraticCurveTo(50, 176, 60, 176); c.lineTo(L - 34, 176); c.quadraticCurveTo(L - 6, 176, L, top); c.lineTo(R, top); c.quadraticCurveTo(R + 6, 176, R + 34, 176); c.lineTo(300, 176); c.quadraticCurveTo(310, 176, 310, 184); c.lineTo(310, 240); c.closePath(); c.fillStyle = grad(c, 176, 240, '#ffd95c', '#e2a92c'); c.fill()
      c.fillStyle = '#c98f1d66'; for (let i = 0; i < 26; i++) { const x = 62 + (i * 53) % 236, y = 214 + (i * 17) % 22; c.beginPath(); c.arc(x, y, 2 + (i % 3), 0, 7); c.fill() }
      for (let i = 0; i < n; i++) { const y = top - h * (i + 1); box(c, L, y, w, h - 2, 5, grad(c, y, y + h, '#f7f7fa', '#b9bcc9')); c.strokeStyle = '#8f93a5'; c.lineWidth = 1; c.beginPath(); c.moveTo(L + w * 0.15, y + h * 0.7); c.quadraticCurveTo(L + w * 0.5, y + h * 0.2, L + w * 0.85, y + h * 0.6); c.stroke() }
      for (let i = 0; i < 5; i++) arrow(c, L + (w * (i + 0.5)) / 5, top + 4, 0, Math.min(34, P * 0.17), '#a33d2e', 3)
    } else {
      const cnt = many ? 21 : 1, sp = 7; c.fillStyle = '#5b586c'; box(c, 90, 232, 180, 10, 4, '#3a374b')
      for (let i = 0; i < cnt; i++) { const x = 180 + (i - (cnt - 1) / 2) * sp; c.strokeStyle = '#8b90a0'; c.lineWidth = 2.4; c.beginPath(); c.moveTo(x, 232); c.lineTo(x, 204); c.stroke(); c.fillStyle = '#8b90a0'; c.beginPath(); c.moveTo(x - 1.6, 206); c.lineTo(x + 1.6, 206); c.lineTo(x, 198); c.fill() }
      q.p += ((push ? 1 : 0) - q.p) * Math.min(1, dt * 5); q.hold = push && q.p > 0.85 ? q.hold + dt : 0
      if (push && !many && q.p > 0.45) { burst(q.l, 180, 140, 46, ['#d8574a', '#ef8f80', '#b43c30'], 260); q.p = 0; bang.current() }
      if (push && many && q.hold > 0.8) safe.current()
      if (!pop) { const rx = 56 + q.p * 22, ry = 60 - q.p * 20, y = 200 - ry; const g = c.createRadialGradient(160, y - 20, 6, 180, y, rx + 8); g.addColorStop(0, '#ffb3a6'); g.addColorStop(1, '#d8574a'); c.fillStyle = g; c.beginPath(); c.ellipse(180, y, rx, ry, 0, 0, 7); c.fill(); const hy = y - ry - 4; box(c, 128, hy - 16, 104, 18, 8, '#c08a5a'); if (push) arrow(c, 180, hy - 52, 0, 30, '#484454', 6) } else T(c, 'انفجر!', 180, 110, 34, '#a33d2e')
    }
    if (done && q.fired !== m) { q.fired = m; burst(q.l, 180, 80, 40, STAR) } bits(c, q.l, dt)
  }
  return <><Stage h={270} draw={draw} label={m < 2 ? `رخام على إسفنجة، والضغط ${P}` : 'بالون فوق دبابيس'} />
    {m < 2 ? <><div className="lb-c">{m === 0 && <button type="button" className="lb-b" disabled={done} onClick={() => setUp(!up)}>{up ? 'نيّم الرخامة' : 'أوقف الرخامة'}</button>}{m === 1 && <><button type="button" className="lb-b" disabled={done || n > 2} onClick={() => setN(n + 1)}>أضف رخامة</button><button type="button" className="lb-b" disabled={done || n < 2} onClick={() => setN(n - 1)}>ارفع رخامة</button></>}</div>
      <Num l={[['القوة', `${ar(F)} نيوتن`], ['المساحة', `${ar(A)} م²`], ['الضغط', `${ar(P)} باسكال`]]} /></>
      : <div className="lb-c"><button type="button" className="lb-b" aria-pressed={!many} disabled={done} onClick={() => setMany(false)}>دبوس واحد</button><button type="button" className="lb-b" aria-pressed={many} disabled={done} onClick={() => setMany(true)}>دبابيس كثيرة</button><button type="button" className="lb-b go" disabled={done || pop || push} onClick={() => setPush(true)}>اضغط البالون</button></div>}</>
}

/* ---------- ١٧: الغوّاص، والقارورة، والمكبس ---------- */
export function Scene17({ m, win, done }: LabProps) {
  const [d, setD] = useState(2), [hole, setHole] = useState(-1), [k, setK] = useState(5), [no, setNo] = useState(false)
  const s = useRef({ y: 2, l: [] as Bit[], b: Array.from({ length: 16 }, () => ({ x: Math.random() * 360, y: Math.random() * 300, r: 1 + Math.random() * 3 })), lv: 0, lift: 0, fired: -1 }), F = 200 * k
  useEffect(() => { if (!done && ((m === 0 && d === 20) || (m === 2 && F >= 8000))) { const i = setTimeout(win, 1300); return () => clearTimeout(i) } })
  const draw = (c: Ctx, dt: number, t: number) => {
    const q = s.current
    if (m === 0) {
      q.y += (d - q.y) * Math.min(1, dt * 3); const cam = Math.max(0, q.y - 9) * 13, Y = (z: number) => 46 + z * 13 - cam
      box(c, 0, 0, 360, 300, 0, grad(c, Y(0), Y(26), '#8fd6e8', '#2b7fae', '#0d3d66', '#071f3a')); if (Y(0) > 0) { box(c, 0, 0, 360, Y(0), 0, '#dff2f7'); c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.beginPath(); for (let x = 0; x <= 360; x += 8) c.lineTo(x, Y(0) + Math.sin(x / 22 + t * 2) * 3); c.stroke() }
      c.save(); c.globalAlpha = Math.max(0, 0.22 - q.y * 0.01); c.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(60 + i * 80, Y(0)); c.lineTo(90 + i * 80, Y(0)); c.lineTo(40 + i * 95, 300); c.lineTo(-20 + i * 95, 300); c.fill() } c.restore()
      for (let z = 0; z <= 25; z += 5) if (Y(z) > 4 && Y(z) < 300) { c.strokeStyle = '#ffffff55'; c.lineWidth = 1; c.beginPath(); c.moveTo(0, Y(z)); c.lineTo(34, Y(z)); c.stroke(); T(c, `${ar(z)} م`, 54, Y(z) + 5, 13, '#fff') }
      for (const b of q.b) { b.y -= (14 + b.r * 9) * dt; if (b.y < Y(0)) { b.y = 300 + Math.random() * 30; b.x = Math.random() * 360 } c.strokeStyle = '#ffffff77'; c.lineWidth = 1; c.beginPath(); c.arc(b.x, b.y, b.r, 0, 7); c.stroke() }
      const x = 190, y = Y(q.y) + 12 + Math.sin(t * 1.6) * 2, L = 8 + q.y * 1.5; for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; arrow(c, x + Math.cos(a) * (48 + L), y + Math.sin(a) * (34 + L), -Math.cos(a) * L, -Math.sin(a) * L, '#ffd36b', 3.4) }
      c.save(); c.translate(x, y); c.rotate(-0.12); box(c, -12, -17, 26, 9, 4, '#e2b04a'); box(c, -20, -9, 40, 17, 8, '#2b2938'); c.fillStyle = '#e8b98f'; c.beginPath(); c.arc(-26, -2, 9, 0, 7); c.fill(); box(c, -36, -7, 13, 8, 3, '#9fe0ef'); const kick = Math.sin(t * 6) * 5; c.strokeStyle = '#2b2938'; c.lineWidth = 7; c.beginPath(); c.moveTo(18, 2); c.lineTo(34, 3 + kick); c.moveTo(18, 4); c.lineTo(34, 7 - kick); c.stroke(); c.strokeStyle = '#e2b04a'; c.lineWidth = 5; c.beginPath(); c.moveTo(34, 3 + kick); c.lineTo(46, 1 + kick * 1.6); c.moveTo(34, 7 - kick); c.lineTo(46, 9 - kick * 1.6); c.stroke(); c.restore()
    } else if (m === 1) {
      box(c, 0, 0, 360, 300, 0, grad(c, 0, 300, '#eef4f8', '#cfdfe8')); box(c, 0, 280, 360, 20, 0, '#b3917a'); box(c, 250, 196, 84, 84, 6, '#8a6a4a')
      box(c, 262, 34, 60, 162, 16, '#ffffffcc'); box(c, 278, 16, 28, 22, 5, '#4b7550'); box(c, 266, 52, 52, 140, 12, grad(c, 52, 192, '#7cc7e6', '#2f86b5'))
      const H = [66, 98, 150]; H.forEach((y, i) => { c.fillStyle = '#23303a'; c.beginPath(); c.arc(264, y, 4.5, 0, 7); c.fill(); if (hole >= 0) { const v = Math.sqrt(2 * 260 * (y - 52)); c.strokeStyle = i === 2 ? '#2f86b5' : '#5aaed3'; c.lineWidth = 3.5 + i; c.beginPath(); const T1 = Math.sqrt((2 * (280 - y)) / 260); for (let z = 0; z <= 1.001; z += 0.05) { const tt = z * T1; c.lineTo(262 - v * 0.82 * tt, y + 130 * tt * tt) } c.stroke(); if (Math.random() < 0.5) q.l.push({ x: 262 - v * 0.82 * T1, y: 279, vx: (Math.random() - 0.5) * 60, vy: -50 - Math.random() * 40, life: 0.5, col: '#5aaed3', s: 2 }) } else T(c, ['أعلى', 'وسط', 'أسفل'][i], 228, y + 5, 14) })
    } else {
      box(c, 0, 0, 360, 300, 0, grad(c, 0, 300, '#f1efe8', '#ddd8cb')); q.lift += ((F >= 8000 ? 1 : 0) - q.lift) * Math.min(1, dt * 1.4)
      const W = 60 + (k - 5) * 1.9, x0 = 338 - W, up = q.lift * 42, dn = q.lift * 60 + (F < 8000 ? Math.sin(t * 9) * 1.5 : 0); c.fillStyle = '#5aaed3'; c.beginPath(); c.rect(30, 150 + dn, 30, 130 - dn); c.rect(30, 252, 308, 28); c.rect(x0, 190 - up, W, 90 + up); c.fill()
      c.strokeStyle = '#3a374b'; c.lineWidth = 6; c.beginPath(); c.moveTo(27, 110); c.lineTo(27, 283); c.lineTo(341, 283); c.lineTo(341, 128); c.moveTo(63, 110); c.lineTo(63, 249); c.lineTo(x0 - 3, 249); c.lineTo(x0 - 3, 128); c.stroke()
      box(c, 30, 140 + dn, 30, 12, 3, '#7e7a90'); c.fillStyle = '#7e7a90'; c.fillRect(42, 96 + dn, 6, 46); box(c, 24, 84 + dn, 42, 14, 7, '#e8b98f'); arrow(c, 45, 40 + dn, 0, 32, '#a33d2e', 5)
      const y = 180 - up, cx = x0 + W / 2; box(c, x0, y, W, 12, 3, '#7e7a90'); c.fillStyle = '#7e7a90'; c.fillRect(cx - 7, y - 24, 14, 26); box(c, cx - 48, y - 30, 96, 8, 4, '#484454')
      box(c, cx - 46, y - 56, 92, 20, 9, '#4b7550'); c.fillStyle = '#4b7550'; c.beginPath(); c.moveTo(cx - 28, y - 54); c.lineTo(cx - 16, y - 74); c.lineTo(cx + 16, y - 74); c.lineTo(cx + 30, y - 54); c.fill(); c.fillStyle = '#d7eef6'; c.beginPath(); c.moveTo(cx - 20, y - 56); c.lineTo(cx - 12, y - 69); c.lineTo(cx + 13, y - 69); c.lineTo(cx + 22, y - 56); c.fill(); for (const z of [-26, 26]) { c.fillStyle = '#23222b'; c.beginPath(); c.arc(cx + z, y - 38, 9, 0, 7); c.fill(); c.fillStyle = '#bbb'; c.beginPath(); c.arc(cx + z, y - 38, 4, 0, 7); c.fill() }
    }
    if (done && q.fired !== m) { q.fired = m; burst(q.l, 180, 90, 40, STAR) } bits(c, q.l, dt)
  }
  const pick = (i: number) => { setHole(i); if (i !== 2) setNo(true); setTimeout(win, 1700) }
  return <><Stage h={300} draw={draw} label={m === 0 ? `غواص على عمق ${d} م` : m === 1 ? 'قارورة فيها ثلاثة ثقوب' : `مكبس يرفع سيارة، والقوة ${F} نيوتن`} />
    {m === 0 && <><Slide label="العمق" v={d} set={setD} min={0} max={25} show={`${ar(d)} م`} off={done} /><Num l={[['ضغط الماء', `${ar(d * 10000)} باسكال`]]} /></>}
    {m === 1 && (hole < 0 ? <div className="lb-c">{['العلوي', 'الأوسط', 'السفلي'].map((x, i) => <button key={x} type="button" className="lb-b" onClick={() => pick(i)}>{x}</button>)}</div> : <p className="lb-set">{no ? 'انظر أيّها وصل أبعد.' : 'توقعك صحيح!'}</p>)}
    {m === 2 && <><Slide label="الأسطوانة الكبرى أكبر من الصغرى" v={k} set={setK} min={5} max={60} step={5} show={`${ar(k)} مرة`} off={done} /><Num l={[['قوة يدك', '٢٠٠ نيوتن'], ['القوة تحت السيارة', `${ar(F)} نيوتن`]]} /></>}</>
}

/* ---------- ١٨: الطفو ---------- */
export function Scene18({ m, win, done }: LabProps) {
  const [g, setG] = useState(160), [sea, setSea] = useState(false), s = useRef({ y: 190, v: 0, l: [] as Bit[], fired: -1, b: 0 })
  useEffect(() => { if (m === 1) setG(60); if (m === 2) { setG(115); setSea(false) } }, [m])
  const rho = sea ? 1.24 : 1, dn = g / 100, state = dn < rho - 0.004 ? 0 : dn > rho + 0.004 ? 1 : 2
  useEffect(() => { if (!done && ((m === 0 && state === 0) || (m === 1 && state === 2) || (m === 2 && sea))) { const i = setTimeout(win, 1700); return () => clearTimeout(i) } })
  const draw = (c: Ctx, dt: number, t: number) => {
    const q = s.current, top = 92, S = 62, bot = 262; for (let i = 0; i < 4; i++) { const h = dt / 4, sub = Math.max(0, Math.min(1, (q.y + S - top) / S)), a = state === 2 && sub >= 1 ? (165 - q.y) * 3 : 420 * (1 - (rho * sub) / dn); q.v += Math.max(-520, Math.min(520, a)) * h; q.v *= Math.exp(-(sub > 0 ? 2.4 : 0.1) * h); q.y += q.v * h; if (q.y + S > bot) { q.y = bot - S; q.v *= -0.15 } }
    box(c, 0, 0, 360, 290, 0, sea ? '#f7ead2' : '#e6f1f5'); if (sea) { c.fillStyle = '#d9b98a'; c.beginPath(); c.moveTo(0, 92); c.lineTo(50, 48); c.lineTo(110, 80); c.lineTo(190, 40); c.lineTo(260, 78); c.lineTo(330, 46); c.lineTo(360, 70); c.lineTo(360, 92); c.fill() }
    const sub = Math.max(0, Math.min(1, (q.y + S - top) / S)), x = 180 - S / 2; c.fillStyle = grad(c, top, bot, ...(sea ? ['#7fc3bd', '#2f7f83'] : ['#8fd0ea', '#2c78a8'])); c.beginPath(); c.moveTo(0, 290); for (let i = 0; i <= 360; i += 6) c.lineTo(i, top + Math.sin(i / 26 + t * 2.2) * 2 + Math.exp(-((i - 180) ** 2) / 2600) * Math.max(-8, Math.min(8, -q.v * 0.03))); c.lineTo(360, 290); c.fill(); box(c, 0, bot, 360, 28, 0, sea ? '#f3ead8' : '#cdb68d')
    if (sea) { c.fillStyle = '#ffffffaa'; for (let i = 0; i < 26; i++) { c.beginPath(); c.arc((i * 71) % 360, top + 14 + ((i * 37) % 150), 1.6, 0, 7); c.fill() } }
    if (sub > 0 && Math.abs(q.v) > 14 && Math.random() < 0.4) q.l.push({ x: x + Math.random() * S, y: q.y, vx: 0, vy: -20, life: 0.7, col: '#ffffffcc', s: 1.5 + Math.random() * 2 })
    c.save(); c.translate(180, q.y + S / 2); c.rotate(Math.sin(t * 1.3) * (state === 1 && q.y + S > bot - 2 ? 0 : 0.05)); box(c, -S / 2, -S / 2, S, S, 8, grad(c, -S / 2, S / 2, '#e2b04a', '#b8822a')); c.strokeStyle = '#8a5d16'; c.lineWidth = 2; c.strokeRect(-S / 2 + 8, -S / 2 + 8, S - 16, S - 16); T(c, `${ar(g)} غم`, 0, 5, 14); c.restore()
    const up = rho * sub * 100 * 0.32, w = g * 0.32; arrow(c, 180 + S / 2 + 24, q.y + S / 2, 0, w, '#a33d2e', 6); arrow(c, 180 - S / 2 - 24, q.y + S / 2, 0, -up, '#2f6b38', 6); T(c, 'الوزن', 180 + S / 2 + 58, q.y + S / 2 + 16, 14, '#5d1f16'); if (up > 6) T(c, 'قوة الطفو', 180 - S / 2 - 66, q.y + S / 2 - 6, 14, sea ? '#12351a' : '#0f3017')
    if (done && q.fired !== m) { q.fired = m; burst(q.l, 180, 70, 40, STAR) } bits(c, q.l, dt)
  }
  return <><Stage h={290} draw={draw} label={`صندوق كثافته ${dn} في ${sea ? 'البحر الميت' : 'ماء عذب'}`} />
    {m < 2 ? <Slide label="كتلة الصندوق" v={g} set={setG} min={20} max={180} step={5} show={`${ar(g)} غم`} off={done} /> : <div className="lb-c"><button type="button" className="lb-b" aria-pressed={!sea} disabled={done} onClick={() => setSea(false)}>ماء عذب</button><button type="button" className="lb-b" aria-pressed={sea} disabled={done} onClick={() => setSea(true)}>البحر الميت</button></div>}
    <Num l={[['كثافة الصندوق', `${ar(dn)} غم/سم³`], [sea ? 'كثافة ماء البحر الميت' : 'كثافة الماء', `${ar(rho)} غم/سم³`]]} /></>
}
