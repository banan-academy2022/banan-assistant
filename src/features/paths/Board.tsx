/** السبورة: مكان على جنب يحلّ عليه الطالب بيده قبل أن يكتب جوابه (الرياضيات). لا تُحفظ ولا تُرسل، وتُمسح مع كل سؤال. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

interface Stroke { rub: boolean; p: [number, number][] }
const KEY = 'banan-board', wide = () => matchMedia('(min-width:1000px)').matches
const first = () => { try { const x = localStorage.getItem(KEY); return x ? x === '1' : wide() } catch { return wide() } }

/** ضع لها key برقم السؤال */
export function Board() {
  const [open, setOpen] = useState(first), [rub, setRub] = useState(false), [n, setN] = useState(0)
  const root = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), L = useRef<Stroke[]>([]), cur = useRef<{ id: number; s: Stroke } | null>(null), pen = useRef(false)
  const set = (o: boolean) => { setOpen(o); try { localStorage.setItem(KEY, o ? '1' : '0') } catch { /* */ } }
  const line = (c: CanvasRenderingContext2D, s: Stroke, from = 0) => {
    c.globalCompositeOperation = s.rub ? 'destination-out' : 'source-over'; c.strokeStyle = c.fillStyle = '#2f2b45'; c.lineWidth = s.rub ? 34 : 4; c.lineCap = c.lineJoin = 'round'
    if (s.p.length === 1) { c.beginPath(); c.arc(s.p[0][0], s.p[0][1], c.lineWidth / 2, 0, 7); c.fill(); return }
    c.beginPath(); c.moveTo(...s.p[Math.max(0, from - 1)]); for (const q of s.p.slice(Math.max(1, from))) c.lineTo(...q); c.stroke()
  }
  const paint = () => { const k = cv.current; if (!k) return; const c = k.getContext('2d')!; c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, k.width, k.height); L.current.forEach((s) => line(c, s)) }
  // الصفحة تفسح مكانًا للسبورة
  useLayoutEffect(() => { const pa = root.current?.closest('.pa'); pa?.classList.toggle('bd-on', open); return () => pa?.classList.remove('bd-on') }, [open])
  useEffect(() => {
    const k = cv.current; if (!open || !k) return
    const fit = () => { const r = k.getBoundingClientRect(), d = Math.min(3, devicePixelRatio || 1); if (!r.width) return; k.width = Math.round(r.width * d); k.height = Math.round(r.height * d); k.getContext('2d')!.setTransform(d, 0, 0, d, 0, 0); paint() }
    const o = new ResizeObserver(fit); o.observe(k); fit(); return () => o.disconnect()
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const at = (e: { clientX: number; clientY: number }): [number, number] => { const r = cv.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] }
  const down = (e: React.PointerEvent) => {
    if (e.pointerType === 'pen') pen.current = true
    if (cur.current || (pen.current && e.pointerType === 'touch') || e.button > 0) return // من يكتب بالقلم يسند كفّه على الشاشة
    e.preventDefault(); try { cv.current!.setPointerCapture(e.pointerId) } catch { /* */ }
    const s = { rub, p: [at(e)] }; cur.current = { id: e.pointerId, s }; L.current.push(s); line(cv.current!.getContext('2d')!, s); setN(L.current.length)
  }
  const move = (e: React.PointerEvent) => {
    const x = cur.current; if (!x || x.id !== e.pointerId) return
    const from = x.s.p.length, ev = e.nativeEvent.getCoalescedEvents?.() ?? []; for (const q of ev.length ? ev : [e.nativeEvent]) x.s.p.push(at(q)); line(cv.current!.getContext('2d')!, x.s, from)
  }
  const up = (e: React.PointerEvent) => { if (cur.current?.id === e.pointerId) cur.current = null }
  return <div ref={root} className="bd-w">
    {!open && <button type="button" className="bd-go" onClick={() => set(true)}><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z" /></svg>حُلّها على السبورة</button>}
    {open && <section className="bd" aria-label="السبورة">
      <header><b>السبورة</b><button type="button" onClick={() => set(false)}>أغلقها</button></header>
      <canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      {!n && <p>اكتب هنا بإصبعك أو بالقلم، وحُلّ المسألة. ثم ضع جوابك في مكانه.</p>}
      <footer><button type="button" aria-pressed={!rub} onClick={() => setRub(false)}>قلم</button><button type="button" aria-pressed={rub} onClick={() => setRub(true)}>ممحاة</button><button type="button" disabled={!n} onClick={() => { L.current.pop(); setN(L.current.length); paint() }}>تراجع</button><button type="button" disabled={!n} onClick={() => { L.current = []; setN(0); setRub(false); paint() }}>امسح الكل</button></footer>
    </section>}
  </div>
}
