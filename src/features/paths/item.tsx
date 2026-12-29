/** مسارات بنان — عرض السؤال التفاعلي: اختيار، صح وخطأ، ترتيب، تصنيف بالسحب، شكل فن (وضع العناصر والتلوين).
 *  مشترك بين شاشة الطالب وشاشة المراجعة عند الإدارة (نفس الملف في المستودعين). */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { MATH, MathFig, TxFrac, mathReady } from './MathAsk'
import type { MFig } from './MathAsk'
import { WORD, WordView, wordReady } from './WordAsk'
import { StepsView, stepsReady } from './StepAsk'
import './paths.css'

export type Region = 'a' | 'b' | 'ab' | 'o'
export interface Show { names: string[]; at: Record<string, Region> }
export interface PItem {
  id: number; kind: string; q: string; twin?: boolean
  options?: { i: number; t: string }[]; bins?: string[]; items?: string[]; names?: string[]; show?: Show; /** يسمعها بصوت الجهاز */ hear?: string; /** معنى السؤال الإنجليزي بالعربية، وهل يظهر من البداية */ arq?: string; arqOpen?: boolean; /** صوت مسجّل يسمعه قبل أن يجيب */ say?: string; /** يكتب بلوحة الصفحة: ١ كلمة، ٢ جملة */ kb?: number; /** رسم أو خانات الرياضيات */ m?: MFig
}
export interface Verdict { ok: boolean; why?: string; explain?: string; solution?: unknown }

/** ~٣/٤~ كسر، و~س~ تُعرض وفوقها خط (متممة س) كما في الكتاب */
export function Tx({ t }: { t: string }): ReactNode {
  return <>{String(t).split(/(~[^~]+~|\n)/).map((x, i) => x === '\n' ? <br key={i} /> : /^~[^~]+\/[^~]+~$/.test(x) ? <TxFrac key={i} t={x.slice(1, -1)} /> : /^~.+~$/.test(x) ? <span key={i} className="pt-over">{x.slice(1, -1)}</span> : x)}</>
}

/* ---------- السحب أو الضغط: كل هدف عليه data-drop ---------- */
export function useChips(put: (chip: string, drop: string | null) => void, off?: boolean) {
  const [sel, setSel] = useState<string | null>(null)
  const d = useRef<{ x: number; y: number; mv: boolean } | null>(null)
  const chip = (t: string) => off ? { type: 'button' as const, disabled: true } : {
    type: 'button' as const, 'data-chip': t, 'aria-pressed': sel === t,
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => { d.current = { x: e.clientX, y: e.clientY, mv: false }; try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* */ } },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
      const s = d.current; if (!s) return
      const dx = e.clientX - s.x, dy = e.clientY - s.y
      if (!s.mv && Math.hypot(dx, dy) < 7) return
      s.mv = true; e.currentTarget.classList.add('drag'); e.currentTarget.style.transform = `translate(${dx}px,${dy}px)`
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      const s = d.current, el = e.currentTarget; d.current = null
      if (!s?.mv) return
      const hit = document.elementsFromPoint(e.clientX, e.clientY).filter((x) => x !== el).map((x) => x.closest('[data-drop]')).find(Boolean)
      el.classList.remove('drag'); el.style.transform = ''
      el.dataset.moved = '1'; setTimeout(() => { delete el.dataset.moved }, 60)
      setSel(null); put(t, hit?.getAttribute('data-drop') ?? null)
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => { d.current = null; e.currentTarget.classList.remove('drag'); e.currentTarget.style.transform = '' },
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => { /* ضغط الخانة فوق بطاقة فيها: توضع البطاقة المختارة */ if (sel && sel !== t && !e.currentTarget.dataset.moved && e.currentTarget.closest<HTMLElement>('[data-drop]')?.dataset.drop) return; e.stopPropagation(); if (e.currentTarget.dataset.moved) return; setSel(sel === t ? null : t) },
  }
  const drop = (key: string) => ({ 'data-drop': key, onClick: () => { if (sel && !off) { put(sel, key); setSel(null) } } })
  return { chip, drop, sel }
}

/* ---------- شكل فن ---------- */
// س (الأولى) على اليمين وص على اليسار، كما في الكتاب
const SLOT: Record<1 | 2, Partial<Record<Region, number[][]>>> = {
  1: { a: [[125, 98], [235, 98], [180, 150], [118, 152], [242, 152], [180, 198]], o: [[34, 30], [326, 30], [34, 220], [326, 220], [34, 125], [326, 125]] },
  2: { a: [[268, 77], [278, 129], [268, 181], [240, 210]], b: [[92, 77], [82, 129], [92, 181], [120, 210]], ab: [[180, 79], [180, 130], [180, 181]], o: [[28, 218], [332, 218], [28, 30], [332, 30], [180, 232]] },
}
const LEFT = 'M180 57.6A88 88 0 1 0 180 202.4A88 88 0 0 1 180 57.6z', RIGHT = 'M180 57.6A88 88 0 1 1 180 202.4A88 88 0 0 0 180 57.6z', MID = 'M180 57.6A88 88 0 0 1 180 202.4A88 88 0 0 1 180 57.6z'
const RNAME: Record<Region, string> = { a: 'الأولى فقط', b: 'الثانية فقط', ab: 'المنطقة المشتركة', o: 'الخارج' }

export function Venn({ names, at = {}, cls = {}, region, chip, bad = [], children }: {
  names: string[]; at?: Record<string, Region>; cls?: Partial<Record<Region, string>>; bad?: string[]; children?: ReactNode
  region?: (r: Region) => Record<string, unknown>; chip?: (t: string) => Record<string, unknown>
}) {
  const two = names.length > 1, n: Partial<Record<Region, number>> = {}
  const R = (r: Region) => ({ className: 'pt-rg ' + (cls[r] ?? ''), 'aria-label': !two && r === 'a' ? 'الداخل' : RNAME[r], ...(region?.(r) ?? {}) })
  return (
    <div className="pt-bd">
      <svg viewBox="0 0 360 250">
        <rect x="2" y="2" width="356" height="246" rx="20" {...R('o')} />
        {two ? <><path d={RIGHT} {...R('a')} /><path d={LEFT} {...R('b')} /><path d={MID} {...R('ab')} />
          <circle className="pt-edge" cx="230" cy="130" r="88" /><circle className="pt-edge b" cx="130" cy="130" r="88" />
          <text x="248" y="29">{names[0]}</text><text x="112" y="29">{names[1]}</text></>
          : <><ellipse cx="180" cy="130" rx="108" ry="92" {...R('a')} /><ellipse className="pt-edge" cx="180" cy="130" rx="108" ry="92" /><text x="180" y="27">{names[0]}</text></>}
      </svg>
      {Object.entries(at).map(([t, r]) => {
        const s = SLOT[two ? 2 : 1][r]!, k = (n[r] = (n[r] ?? -1) + 1), p = s[k % s.length]
        return <button key={t} disabled={!chip} type="button" {...(chip?.(t) ?? {})} className={'pt-ch' + (bad.includes(t) ? ' bad' : '')} style={{ left: `${p[0] / 3.6}%`, top: `${p[1] / 2.5}%` }}>{t}</button>
      })}
      {children}
    </div>
  )
}

const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Record<string, string>

/** هل اكتملت إجابة السؤال؟ */
export function complete(q: PItem, v: unknown) {
  if (WORD.includes(q.kind)) return wordReady(q, v)
  if (q.kind === 'steps') return stepsReady(q, v)
  if (MATH.includes(q.kind)) return mathReady(q, v)
  if (q.kind === 'choice' || q.kind === 'tf') return v !== undefined && v !== null
  if (q.kind === 'color') return Array.isArray(v) && v.length > 0
  if (q.kind === 'order') return Array.isArray(v) && v.length === q.items!.length
  return q.items!.every((t) => obj(v)[t] !== undefined)
}

export function ItemView({ q, v, set, verdict, en }: { q: PItem; v: unknown; set: (v: unknown) => void; verdict?: Verdict | null; en?: boolean }) {
  const off = !!verdict, sol = verdict?.solution
  const put = (t: string, k: string | null) => { const n = { ...obj(v) }; delete n[t]; if (k) n[t] = k; set(n) }
  const c = useChips(put, off)
  // حركة البطاقات إلى أماكنها
  const box = useRef<HTMLDivElement>(null), old = useRef<Record<string, DOMRect>>({})
  useLayoutEffect(() => {
    const now: Record<string, DOMRect> = {}
    box.current?.querySelectorAll<HTMLElement>('[data-chip]').forEach((e) => {
      const r = e.getBoundingClientRect(), o = old.current[e.dataset.chip!]; now[e.dataset.chip!] = r
      if (o && Math.hypot(o.x - r.x, o.y - r.y) > 2 && Math.abs(o.y - r.y) < 700 && !matchMedia('(prefers-reduced-motion: reduce)').matches) e.animate([{ transform: `translate(${o.x - r.x}px,${o.y - r.y}px)` }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.9,.3,1.2)' })
    })
    old.current = now
  }, [v])
  if (WORD.includes(q.kind)) return <WordView q={q} v={v} set={set} off={off} sol={sol} />
  const show = <>{q.m && (q.kind !== 'steps' || q.m.grid) && <MathFig m={q.m} />}{q.show && <div className="pt-show"><Venn names={q.show.names} at={q.show.at} /></div>}</>
  if (q.kind === 'steps') return <>{show}<StepsView q={q} v={v} set={set} off={off} sol={sol} ok={verdict?.ok} /></>
  if (MATH.includes(q.kind)) return <MathFig m={q.m!} kind={q.kind} v={v} set={set} off={off} sol={sol} />
  const tray = (left: string[]) => (
    <div className="pt-tray" data-drop="">
      {left.length ? left.map((t) => <button key={t} {...c.chip(t)} className="pt-ch"><Tx t={t} /></button>) : <small>{en ? 'You can still move any card' : 'يمكنك تغيير مكان أي بطاقة قبل التأكيد'}</small>}
    </div>
  )
  if (q.kind === 'choice' || q.kind === 'tf') {
    const ops = q.kind === 'tf' ? [{ k: true as unknown, t: en ? 'True' : 'صح' }, { k: false as unknown, t: en ? 'False' : 'خطأ' }] : q.options!.map((o) => ({ k: o.i as unknown, t: o.t }))
    return <>{show}<div className={'pt-ops' + (q.kind === 'tf' ? ' two' : '')}>{ops.map((o) => (
      <button key={String(o.k)} type="button" disabled={off} onClick={() => set(o.k)} className={off ? (o.k === sol ? 'ok' : o.k === v ? 'no' : '') : o.k === v ? 'sel' : ''}><Tx t={o.t} /></button>
    ))}</div></>
  }
  if (q.kind === 'order') {
    const cur = (off ? sol : v ?? []) as string[]
    const left = q.items!.map((t, i) => ({ t, i })).filter(({ t, i }) => { const used = cur.filter((x) => x === t).length; const before = q.items!.slice(0, i).filter((x) => x === t).length; return before >= used })
    return <div className="pt-order"><div className={'pt-line' + (off ? ' ok' : '')}>{cur.length ? cur.map((t, i) => <button key={i} type="button" disabled={off} onClick={() => set(cur.filter((_, k) => k !== i))}><Tx t={t} /></button>) : <small>{en ? 'Tap the words in order' : 'اضغط بالترتيب الصحيح'}</small>}</div>
      {!off && <div className="pt-tray">{left.map(({ t, i }) => <button key={i} type="button" className="pt-ch" onClick={() => set([...cur, t])}><Tx t={t} /></button>)}</div>}</div>
  }
  if (q.kind === 'color') {
    const cur = (v ?? []) as Region[], right = (sol ?? []) as Region[]
    const cls = Object.fromEntries((['a', 'b', 'ab', 'o'] as Region[]).map((r) => [r, off ? (right.includes(r) ? 'hit' : cur.includes(r) ? 'miss' : '') : cur.includes(r) ? 'on' : '']))
    const tog = (r: Region) => set(cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r])
    return <><Venn names={q.names!} cls={cls} region={off ? undefined : (r) => ({ role: 'button', tabIndex: 0, style: { cursor: 'pointer' }, onClick: () => tog(r), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(r) } } })} />
      {!off && <p className="pt-hint">اضغط على المنطقة لتلوينها، واضغط مرة ثانية لإزالة اللون.</p>}</>
  }
  const val = obj(off ? sol : v), mine = obj(v)
  const bad = off ? q.items!.filter((t) => String(mine[t]) !== String(val[t])) : []
  if (q.kind === 'place') return (
    <div ref={box}><Venn names={q.names!} at={val as Record<string, Region>} bad={bad} chip={off ? undefined : c.chip} region={off ? undefined : (r) => c.drop(r)} />{!off && tray(q.items!.filter((t) => val[t] === undefined))}</div>
  )
  return ( // sort
    <div ref={box} className="pt-sort"><div className="pt-bins" style={{ ['--n' as string]: q.bins!.length }}>{q.bins!.map((b, i) => (
      <div key={b} className="pt-bin" {...(off ? {} : c.drop(String(i)))}><b><Tx t={b} /></b><div>{q.items!.filter((t) => String(val[t]) === String(i)).map((t) => <button key={t} {...c.chip(t)} className={'pt-ch' + (bad.includes(t) ? ' bad' : '')}><Tx t={t} /></button>)}</div></div>
    ))}</div>{!off && tray(q.items!.filter((t) => val[t] === undefined))}</div>
  )
}

export function Feedback({ r, twin, moved, en }: { r: Verdict; twin?: boolean; moved?: boolean; en?: boolean }) {
  return (
    <div className={'pt-fb' + (r.ok ? '' : ' no')} aria-live="polite" dir={en ? 'ltr' : 'rtl'}>
      <b>{r.ok ? (twin ? (en ? 'You fixed it yourself!' : 'أصلحتها بنفسك!') : (en ? 'Correct!' : 'إجابة صحيحة')) : (en ? 'Let’s understand it' : 'لنفهمها معًا')}</b>
      {!r.ok && r.why && <p><Tx t={r.why} /></p>}
      {r.explain && <p><Tx t={r.explain} /></p>}
      {!r.ok && moved && <p className="pt-hint">{en ? 'The cards are now in the right places. The coloured ones were not.' : 'أعدنا البطاقات إلى أماكنها الصحيحة، والملوّنة هي التي كانت في غير مكانها.'}</p>}
    </div>
  )
}

/* ---------- بطاقات «فهم الفكرة» ---------- */
/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Card { t: string; title: string; body?: string; [k: string]: any }
const OPS: [string, Region[], (a: string, b: string) => string][] = [
  ['A', ['a', 'ab'], (a) => a], ['AuB', ['a', 'b', 'ab'], (a, b) => `${a} ∪ ${b}`], ['AnB', ['ab'], (a, b) => `${a} ∩ ${b}`],
  ['A-B', ['a'], (a, b) => `${a} − ${b}`], ['B-A', ['b'], (a, b) => `${b} − ${a}`], ["A'", ['b', 'o'], (a) => `~${a}~`],
]
function Lab({ c }: { c: Card }) {
  const [at, setAt] = useState<Record<string, Region>>(c.at)
  const [op, setOp] = useState<string>(c.ops[0])
  const ch = useChips((t, k) => { if (k) setAt((x) => ({ ...x, [t]: k as Region })) })
  const cur = OPS.find((o) => o[0] === op)!, on = c.names.length === 1 ? cur[1].filter((r) => r === 'a' || r === 'o') : cur[1]
  const label = (o: typeof cur) => o[2](c.names[0], c.names[1] ?? '')
  return <>
    <Venn names={c.names} at={at} chip={ch.chip} cls={Object.fromEntries(on.map((r) => [r, 'on']))} region={(r) => ch.drop(r)} />
    {c.ops.length > 1 && <div className="pt-row">{c.ops.map((k: string) => { const o = OPS.find((x) => x[0] === k)!; return <button key={k} type="button" className={'pt-pick' + (k === op ? ' on' : '')} onClick={() => setOp(k)}><Tx t={label(o)} /></button> })}</div>}
    <p className="pt-set"><Tx t={label(cur)} /> = {'{'}{Object.keys(at).filter((t) => on.includes(at[t])).join('، ') || ' '}{'}'}</p>
  </>
}
function Once({ c }: { c: Card }) {
  const [got, setGot] = useState<string[]>([]), [m, setM] = useState('اضغط على الحروف لتضعها في المجموعة.')
  return <><div className="pt-tray">{c.letters.map((x: string, i: number) => <button key={i} type="button" className="pt-ch" onClick={() => { if (got.includes(x)) setM(`الحرف ${x} موجود في المجموعة، فلا نكتبه مرة ثانية.`); else { setGot([...got, x]); setM('دخل العنصر. أكمل باقي الحروف.') } }}>{x}</button>)}</div>
    <p className="pt-set">{'{'}{got.join('، ') || ' '}{'}'}</p><p aria-live="polite">{m}</p></>
}
function Flip({ c, en }: { c: Card; en?: boolean }) {
  const [on, setOn] = useState<number[]>([])
  return <><div className="pt-flips">{c.pairs.map((p: string[], i: number) => <button key={i} type="button" className={on.includes(i) ? 'on' : ''} onClick={() => setOn(on.includes(i) ? on.filter((x) => x !== i) : [...on, i])}><b><Tx t={p[0]} /></b><span>{on.includes(i) ? <Tx t={p[1]} /> : (en ? 'Tap to see' : 'اضغط لتعرف')}</span></button>)}</div></>
}
function Check({ c, en }: { c: Card; en?: boolean }) {
  const [v, setV] = useState<number | null>(null)
  const q: PItem = { id: 0, kind: 'choice', q: c.q, options: c.options.map((t: string, i: number) => ({ i, t })) }
  return <><p><b><Tx t={c.q} /></b></p><ItemView q={q} v={v} set={(x) => setV(x as number)} verdict={v == null ? null : { ok: v === c.answer, solution: c.answer }} en={en} />{v != null && <Feedback r={{ ok: v === c.answer, explain: c.explain }} en={en} />}</>
}
export function CardView({ c, en }: { c: Card; en?: boolean }) {
  return (
    <div className="pt-fig" dir={en ? 'ltr' : 'rtl'}>
      {c.body && <p className="pt-body"><Tx t={c.body} /></p>}
      {c.ex && <ul className="pt-ex">{c.ex.map((x: string) => <li key={x}><Tx t={x} /></li>)}</ul>}
      {c.t === 'flip' && <Flip key={c.title} c={c} en={en} />}
      {c.t === 'check' && <Check key={c.title} c={c} en={en} />}
      {c.t === 'lab' && <Lab key={c.title} c={c} />}
      {c.t === 'once' && <Once key={c.title} c={c} />}
    </div>
  )
}
/** نص القراءة: يُطوى ويُفتح */
/** نص القراءة الجهرية كلمةً كلمة: عند المعلمة كل كلمة زر، وعند الطالب تتلوّن الكلمات التي تحتاج إلى تدريب.
 *  رقم الكلمة = ترتيبها بين الفراغات في النص كله (وكذلك يعدّها الخادم). */
export function MarkText({ text, marks, onWord }: { text: string; marks: number[]; onWord?: (i: number) => void }) {
  let n = -1
  return <>{text.split('\n').map((p, k) => { const ws = p.split(/\s+/).filter(Boolean); return ws.length > 0 && <p key={k}>{ws.map((w) => { const i = ++n, bad = marks.includes(i)
    return <span key={i}>{onWord && /[\p{L}\p{N}]/u.test(w) ? <button type="button" className="pt-w" aria-pressed={bad} onClick={() => onWord(i)}>{w}</button> : bad ? <mark className="pt-w">{w}</mark> : w} </span> })}</p> })}</>
}
export function Passage({ p, en, open: o0 = false }: { p: { title: string; text: string }; en?: boolean; open?: boolean }) {
  const [open, setOpen] = useState(o0)
  useEffect(() => setOpen(o0), [o0])
  return <div className="pt-pass" dir={en ? 'ltr' : 'rtl'}><button type="button" onClick={() => setOpen(!open)}>{open ? (en ? 'Hide the text' : 'أخفِ النص') : (en ? 'Read the text again' : 'ارجع إلى النص')}</button>
    {open && <article><h3>{p.title}</h3>{p.text.split('\n').map((x, i) => <p key={i}>{x}</p>)}</article>}</div>
}
