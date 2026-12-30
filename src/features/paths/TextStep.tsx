/** «فهم المقروء»: يتوقّع من العنوان ← يقرأ وحده ويضغط الكلمة الصعبة ← مثال محلول ← أسئلة على النص نفسه، وعند الغلط يتلوّن مكان الجواب ثم يأتي سؤال آخر. (نفس الملف في المستودعين) */
import { Fragment, useMemo, useRef, useState } from 'react'
import type { ProgApi } from './ProgPlay'
import { toTop } from './readText'
import './probtext.css'

export interface Txt { t: string; p: string[][]; w: [string, string][] }
export type Ask = { q: string; e: string; at: number[] } & ({ k: 'c'; o: string[] } | { k: 's' } | { k: 'w'; a: string[] } | { k: 'o'; i: string[] } | { k: 'b'; b: string[]; i: [string, number][] })
export interface Look { q: string; s: string[]; a: string; at: number[] }
const num = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]), mix = <T,>(a: T[]) => a.map((x) => ({ x, r: Math.random() })).sort((p, q) => p.r - q.r).map((y) => y.x)
const bare = (t: string) => t.replace(/[\u064B-\u0652]/g, ''), core = (t: string) => bare(t).replace(/[^\u0621-\u064A]/g, '')
const Go = ({ on, t = 'التالي', off }: { on: () => void; t?: string; off?: boolean }) => <button type="button" className="rp-go" disabled={off} onClick={on}>{t}</button>

/** النص: hit جمل ملوّنة، وline يضغط الجملة، وword يضغط الكلمة، وgloss معاني الكلمات */
function Page({ x, hit = [], line, word, on, gloss }: { x: Txt; hit?: number[]; line?: (i: number) => void; word?: (k: string, w: string) => void; on?: (k: string, w: string) => string; gloss?: boolean }) {
  const [g, setG] = useState<[string, string] | null>(null); let n = -1
  // المعنى قد يكون لعبارة: «دائمة الخضرة»
  const G = useMemo(() => x.w.map(([w, m]) => ({ w, m, t: w.split(' ').map((y) => core(y).replace(/^ال/, '')) })), [x]), like = (a: string, b: string) => { const y = core(a); return y === b || y === 'ال' + b || y === 'و' + b || y === 'وال' + b || y === 'ف' + b || y === 'ب' + b || y === 'بال' + b || y === 'لل' + b }
  const draw = (s: string, i: number) => { const W = s.split(' '); const out = []; for (let j = 0; j < W.length; j++) { const k = `${i}.${j}`, w = W[j]
      if (word) { out.push(<button key={k} type="button" className={'tw ' + (on?.(k, w) ?? '')} onClick={() => word(k, w)}>{w}</button>, ' '); continue }
      const y = gloss ? G.find((z) => z.t.every((t, q) => W[j + q] && like(W[j + q], t))) : undefined
      if (y) { out.push(<button key={k} type="button" className="tg" aria-pressed={g?.[0] === y.w} onClick={() => setG(g?.[0] === y.w ? null : [y.w, y.m])}>{W.slice(j, j + y.t.length).join(' ')}</button>, ' '); j += y.t.length - 1 } else out.push(<Fragment key={k}>{w} </Fragment>) } return out }
  return <article className={'tx' + (line ? ' pick' : '')}><h2>{x.t}</h2>{x.p.map((p, a) => <p key={a}>{p.map((s) => { n++; const i = n; return line ? <button key={i} type="button" className="ts" onClick={() => line(i)}>{s} </button> : <span key={i} className={hit.includes(i) ? 'hit' : ''}>{draw(s, i)}</span> })}</p>)}{g && <div className="tgl" role="status"><b>{g[0]}:</b> {g[1]}</div>}</article>
}
export function Guess({ t, o, onDone, tap }: { t: string; o: string[]; onDone: () => void; tap?: () => void }) {
  const [v, setV] = useState(''), O = useMemo(() => mix(o), [o])
  return <div className="rp-c"><p className="pp-lbl">قبل أن تقرأ</p><h1>«{t}»</h1><p className="rp-do">من العنوان: عمّ سيتحدث النص؟</p><div className="rp-opts long">{O.map((x) => <button key={x} type="button" className={v === x ? 'sel' : ''} aria-pressed={v === x} onClick={() => { tap?.(); setV(x) }}>{x}</button>)}</div>{v && <><p className="rp-tip">هذا توقّعك. اقرأ النص لترى هل أصبت.</p><Go on={onDone} t="أقرأ النص" /></>}</div>
}
export function ReadText({ x, onDone }: { x: Txt; onDone: () => void }) {
  return <div className="rp-c"><p className="rp-do">اقرأ النص على مهل. {x.w.length > 0 && 'اضغط الكلمة التي تحتها خط لترى معناها.'}</p><Page x={x} gloss /><Go on={onDone} t="قرأت النص" /></div>
}
export function LookStep({ x, d, onDone, tap }: { x: Txt; d: Look; onDone: () => void; tap?: () => void }) {
  const [n, setN] = useState(0), S = x.p.flat(), end = useRef<HTMLDivElement>(null), done = n >= d.s.length
  return <div className="rp-c"><p className="rp-do">شاهد كيف نجد الجواب</p><h2 className="pp-q">{d.q}</h2><blockquote className="tq">{d.at.map((i) => <span key={i}>{S[i]} </span>)}</blockquote>
    <ol className="pb-ex">{d.s.slice(0, n + 1).map((t, i) => <li key={t}><i aria-hidden="true">{num(i + 1)}</i><div>{t}</div></li>)}</ol>{done && <div className="rp-say ok">الجواب: {d.a}</div>}
    <div ref={end} className="pb-end"><Go on={() => { tap?.(); if (done) onDone(); else { setN(n + 1); setTimeout(() => end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 40) } }} t={done ? 'فهمت، دوري الآن' : n + 1 < d.s.length ? 'ثم ماذا؟' : 'إذن الجواب'} /></div></div>
}

interface Q { score: (ok: boolean, weak: string) => void; api: ProgApi; once?: boolean; onDone: () => void }
export function AskStep({ x, items, spare, score, api, once, onDone }: { x: Txt; items: Ask[]; spare: Ask[] } & Q) {
  const [L, setL] = useState(() => items.map((q) => ({ q, first: true }))), [S, setS] = useState(spare), [i, setI] = useState(0), c = L[i]
  const mark = (ok: boolean) => { if (c.first) score(ok, c.q.q.slice(0, 60)); if (once) { onDone(); return } if (ok) { api.ok?.(); return } api.no?.()
    // سؤال آخر من النوع نفسه إن وُجد، وإلا البديل الباقي، وإلا السؤال نفسه
    const n = S.find((q) => q.k === c.q.k) ?? S[0]; if (n) setS(S.filter((q) => q !== n)); setL([...L, { q: n ?? c.q, first: false }]) }
  return <One key={i} x={x} q={c.q} once={once} tap={api.tap} mark={mark} left={once ? '' : `${num(i + 1)} من ${num(L.length)}`} next={() => { if (i + 1 < L.length) { setI(i + 1); toTop() } else onDone() }} />
}
function One({ x, q, once, tap, mark, next, left }: { x: Txt; q: Ask; once?: boolean; tap?: () => void; mark: (ok: boolean) => void; next: () => void; left: string }) {
  const [res, setRes] = useState<boolean | null>(null), [v, setV] = useState(''), [put, setPut] = useState<number[]>([]), [bin, setBin] = useState<number[]>([]), [open, setOpen] = useState(() => !!once || window.innerWidth >= 900), S = x.p.flat(), box = useRef<HTMLDivElement>(null)
  const end = (ok: boolean) => { if (res !== null) return; if (!once) { setRes(ok); setTimeout(() => box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60) } mark(ok) }
  const O = useMemo(() => (q.k === 'c' ? mix(q.o) : []), [q]), T = useMemo(() => (q.k === 'o' ? mix(q.i.map((_, i) => i)) : []), [q]), B = useMemo(() => (q.k === 'b' ? mix(q.i) : []), [q]), own = q.k === 's' || q.k === 'w'
  const need = q.k === 'w' ? q.a.map(bare) : [], isHit = (w: string) => need.includes(core(w)) || need.includes(bare(w.replace(/[^\u0621-\u0652]/g, '')))
  return <div className={'rp-c' + (own ? '' : ' tx2')}>
    {own ? <><h2 className="pp-q">{q.q}</h2>{q.k === 's' ? <Page x={x} line={res === null ? (i) => { setV(String(i)); end(q.at.includes(i)) } : undefined} hit={res === null ? [] : q.at} /> : <Page x={x} word={(k, w) => { if (res !== null) return; setV(k); end(isHit(w)) }} on={(k, w) => (res === null ? '' : isHit(w) ? 'ok' : k === v ? 'no' : '')} />}</>
      : <><div className="tx-s"><button type="button" className="rp-low" aria-expanded={open} onClick={() => { tap?.(); setOpen(!open) }}>{open ? 'أخفِ النص' : 'ارجع إلى النص'}</button>{open && <Page x={x} gloss={!once} hit={res === false ? q.at : []} />}</div>
      <div className="rp-c tx-q"><h2 className="pp-q">{q.q}</h2>
        {q.k === 'c' && <div className="rp-opts long">{O.map((o) => <button key={o} type="button" disabled={res !== null} className={res === null ? '' : o === q.o[0] ? 'ok' : o === v ? 'no' : ''} onClick={() => { setV(o); end(o === q.o[0]) }}>{o}</button>)}</div>}
        {q.k === 'o' && <><p className="pp-hint">اضغط ما حدث أولًا، ثم الذي بعده.</p><div className="to">{T.map((i) => { const at = put.indexOf(i); return <button key={i} type="button" disabled={res !== null} className={res === null ? (at >= 0 ? 'on' : '') : at === i ? 'ok' : 'no'} onClick={() => { tap?.(); setPut(at >= 0 ? put.slice(0, at) : [...put, i]) }}><i>{at >= 0 ? num(at + 1) : ''}</i>{q.i[i]}</button> })}</div>{res === null && <Go t="تحقّق" off={put.length < q.i.length} on={() => end(put.every((p, i) => p === i))} />}</>}
        {q.k === 'b' && <><div className="tb">{B.map(([t, k], i) => <div key={t} className={res === null ? '' : bin[i] === k ? 'ok' : 'no'}><b>{t}</b><span role="group" aria-label={t}>{q.b.map((b, n) => <button key={b} type="button" disabled={res !== null} aria-pressed={bin[i] === n} className={res !== null && n === k ? 'is' : ''} onClick={() => { tap?.(); const z = [...bin]; z[i] = n; setBin(z) }}>{b}</button>)}</span></div>)}</div>{res === null && <Go t="تحقّق" off={B.some((_, i) => bin[i] === undefined)} on={() => end(B.every(([, k], i) => bin[i] === k))} />}</>}
      </div></>}
    {res !== null && <div ref={box} className="rp-c tx-f"><div className={'rp-say ' + (res ? 'ok' : 'no')} role="status">{res ? 'صحيح. ' : 'انظر إلى النص. '}{q.e}</div>
      {!res && q.k === 'o' && <ol className="tol">{q.i.map((t) => <li key={t}>{t}</li>)}</ol>}{!res && !own && !open && q.k !== 'o' && <blockquote className="tq">{q.at.map((i) => <span key={i}>{S[i]} </span>)}</blockquote>}<Go on={next} t={res ? 'التالي' : 'فهمت'} /></div>}
    {res === null && left && <small>{left}</small>}</div>
}
