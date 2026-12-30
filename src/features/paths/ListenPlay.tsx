/** 👂 درس السماع: مراجعة ← كلمات ← سلّم الذاكرة ← السماع الأساسي ← إملاء. النص لا يظهر قبل أن يجيب، وعدد مرات السماع محدود. (نفس الملف في المستودعين) */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { player, toTop } from './readText'
import { SLOW, filesOf, kit, mix, paceOf, skillOf, wordsOf } from './listenKit'
import type { Kit, LDone, LPack, LPart, LQ, Rev, Rung } from './listenKit'
import { Keys } from './Keys'
import { Scene, nameOf, placeOf } from './Scene'
import type { Put } from './Scene'
import './listen.css'

const ar = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])
export interface LApi { ok?: () => void; no?: () => void; win?: () => void; done: (r: LDone) => Promise<{ passed?: boolean }> }
/** ما يراجعه في النهاية: جمل أخطأ فيها، يسمعها مرة أخيرة */
export interface LEnd { ok: boolean; again: [string, () => void][]; steps: number }
interface Frame { head: (at: number | undefined, n: number | undefined, back: () => void) => ReactNode; end: (x: LEnd) => ReactNode }

/** زر السماع: يعدّ المرات الباقية، ويخبر حين ينتهي المقطع */
function Ear({ left, big, label, on }: { left?: number; big?: boolean; label?: string; on: () => number }) {
  const [play, setPlay] = useState(false), t = useRef(0)
  useEffect(() => () => clearTimeout(t.current), [])
  const go = () => { const s = on(); setPlay(true); clearTimeout(t.current); t.current = window.setTimeout(() => setPlay(false), s * 1000) }
  return <button type="button" className={'lz-ear' + (big ? ' big' : '') + (play ? ' on' : '')} disabled={play || left === 0} onClick={go}><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /></svg><span>{play ? 'استمع…' : left === 0 ? 'انتهت مرات السماع' : label ?? 'اسمع'}</span>{left !== undefined && left > 0 && !play && <small>{left === 1 ? 'مرة واحدة' : left === 2 ? 'مرتان' : `${ar(left)} مرات`}</small>}</button>
}
const Next = ({ on, off, children = 'التالي' }: { on: () => void; off?: boolean; children?: ReactNode }) => <button type="button" className="lz-go" disabled={off} onClick={on}>{children}</button>
const Say = ({ ok, children }: { ok: boolean; children: ReactNode }) => <div className={'lz-say ' + (ok ? 'ok' : 'no')} role="status">{children}</div>

/** سؤال واحد. حكم الجواب الأول هو المحسوب. من أخطأ يسمع الجزء الذي فاته على مهل ويجيب ثانية، ثم يظهر له النص */
function Ask({ q, text, slow, test, heard, off, api, onDone }: { q: LQ; text: string[]; slow: () => void; /** اختبار البداية: بلا تصحيح */ test?: boolean; heard: boolean; off?: ReactNode; api: LApi; onDone: (ok: boolean) => void }) {
  const O = useMemo(() => mix(q.k === 'o' ? q.seq! : q.k === 's' ? [] : [q.a!, ...q.o!]), [q]), [no, setNo] = useState<string[]>([]), [st, setSt] = useState<'' | 'try' | 'ok' | 'end'>(''), [seq, setSeq] = useState<string[]>([]), [put, setPut] = useState<Put[]>([]), [bad, setBad] = useState(false)
  const first = useRef(true), over = st === 'ok' || st === 'end', X = q.k === 'x' ? q.q.split(/\s+/) : [], wrongAt = X.findIndex((w) => w.startsWith('*'))
  const judge = (ok: boolean, pick?: string) => {
    if (test) { onDone(ok); return }
    if (ok) { api.ok?.(); setSt('ok'); return }
    api.no?.(); if (pick) setNo([...no, pick]); if (st === 'try') { first.current = false; setSt('end'); return } first.current = false; setSt('try'); window.setTimeout(slow, 450) }
  const plain = q.q.replace(/\*/g, ''), right = q.k === 's' ? q.do!.every(([o, p]) => put.some((x) => x[0] === o && x[1] === p)) && put.length === q.do!.length && (!q.ord || q.do!.every(([o], i) => put[i][0] === o)) : false
  const opts = <div className="lz-opts" dir="ltr">{O.map((o) => <button key={o} type="button" disabled={!heard || over || no.includes(o)} className={over && o === q.a ? 'ok' : no.includes(o) ? 'no' : ''} onClick={() => judge(o === q.a, o)}>{o}</button>)}</div>
  return <div className="lz-q">
    {q.k === 'x' ? <><p className="lz-do">{bad ? 'أحسنت، هذه هي. ما الكلمة الصحيحة؟' : 'في هذه الجملة كلمة لا توافق ما سمعته. اضغط عليها.'}</p><p className="lz-line" dir="ltr">{X.map((w, i) => { const c = w.replace(/\*/g, ''); return <button key={i} type="button" disabled={!heard || bad || over} className={bad && i === wrongAt ? 'no' : no.includes(`#${i}`) ? 'off' : ''} onClick={() => { if (i === wrongAt) { api.ok?.(); setBad(true) } else if (test) onDone(false); else judge(false, `#${i}`) }}>{c}</button> })}</p>{(bad || st === 'end') && opts}</>
      : q.k === 'o' ? <><p className="lz-do">اضغط الأحداث بترتيب حدوثها.</p><ol className="lz-seq" dir="ltr">{seq.map((s, i) => <li key={s} className={over ? (q.seq![i] === s ? 'ok' : 'no') : ''}><button type="button" disabled={over} onClick={() => setSeq(seq.filter((x) => x !== s))}>{s}</button></li>)}</ol><div className="lz-opts" dir="ltr">{O.filter((o) => !seq.includes(o)).map((o) => <button key={o} type="button" disabled={!heard || over} onClick={() => setSeq([...seq, o])}>{o}</button>)}</div>{seq.length === O.length && !over && <Next on={() => { const ok = seq.every((s, i) => s === q.seq![i]); if (!ok && st !== 'try') setSeq([]); judge(ok) }}>تأكيد</Next>}</>
      : q.k === 's' ? <><Scene ob={q.ob!} put={put} set={setPut} off={over || !heard} />{!over && heard && <Next off={!put.length} on={() => { if (!right && st === 'try') setPut(q.do!); else if (!right) setPut([]); judge(right) }}>انتهيت</Next>}</>
      : <><h2 dir="ltr">{plain}</h2>{opts}</>}
    {!heard && off}
    {st === 'try' && <Say ok={false}>ليس كذلك. اسمع هذا الجزء على مهل، ثم حاول مرة أخرى.<button type="button" onClick={slow}>أعده على مهل</button></Say>}
    {st === 'ok' && <Say ok>{first.current ? 'أحسنت' : 'صحيح، التقطتها هذه المرة'}</Say>}
    {st === 'end' && <Say ok={false}>{q.k === 's' ? <>الجواب: <bdi dir="ltr">{q.do!.map(([o, p]) => `${nameOf(o)} ${placeOf(p)}`).join(', ')}</bdi></> : q.k === 'o' ? <>الترتيب: <span className="lz-ans" dir="ltr">{q.seq!.map((s, i) => <span key={s}>{i + 1}. {s}</span>)}</span></> : <>الجواب: <bdi dir="ltr">{q.a}</bdi></>}<button type="button" onClick={slow}>اسمعها مع النص</button><span className="lz-txt" dir="ltr">{text.join(' ')}</span></Say>}
    {over && <Next on={() => onDone(first.current)} />}
  </div>
}
/** مقطع وأسئلته: يقرأ الأسئلة، يسمع مرتين على الأكثر، ثم يجيب. وبعد الأسئلة يظهر النص */
function Part({ K, f, p, i, rate, test, max = 2, api, onQ, onPlay, onDone }: { K: Kit; f: string; p: LPart; /** أسماء مقاطعه في الملف */ i: (line: number) => string; rate: number; test?: boolean; max?: number; api: LApi; onQ: (q: LQ, ok: boolean) => void; onPlay: () => void; onDone: () => void }) {
  const [left, setLeft] = useState(max), [heard, setHeard] = useState(false), [n, setN] = useState(0), [show, setShow] = useState(false), t = useRef(0), q = p.q[n], end = p.l.length - 1
  useEffect(() => () => { clearTimeout(t.current); K.stop() }, [K])
  const all = () => { const s = K.play(f, i(0), i(end), rate); setLeft((x) => x - 1); if (left < max) onPlay(); clearTimeout(t.current); t.current = window.setTimeout(() => setHeard(true), Math.max(0.3, s - 0.4) * 1000); return s }
  const line = (k?: number, r = rate * SLOW) => K.play(f, i(k ?? 0), i(k ?? end), r)
  if (show) return <><p className="lz-do">والآن اقرأ ما سمعته. اضغط أي جملة لتسمعها.</p><div className="lz-tx" dir="ltr">{p.l.map(([v, s], k) => <button key={k} type="button" className={v} onClick={() => line(k, rate)}>{s}</button>)}</div><Next on={onDone} /></>
  const after = (ok: boolean) => { onQ(q, ok); if (n + 1 < p.q.length) { setN(n + 1); if (!test) toTop() } else if (!test && p.l.length > 1) { setShow(true); toTop() } else onDone() }
  return <><Ear big left={left} on={all} />
    {!heard && p.q.length > 1 ? <section className="lz-pre"><b>ستُسأل عن:</b><ul dir="ltr">{p.q.filter((x) => x.k === 'c').map((x) => <li key={x.q}>{x.q}</li>)}</ul></section>
      : <Ask key={n} q={q} test={test} heard={heard} text={(q.at === undefined ? p.l : [p.l[q.at]]).map((x) => x[1])} slow={() => { line(q.at); if (!test) onPlay() }} api={api} onDone={after} off={<p className="lz-hint">{q.k === 's' ? 'اسمع التعليمات كلها أولًا، ثم نفّذها.' : 'اقرأ السؤال، ثم اضغط «اسمع».'}</p>} />}</>
}
/** سلّم الذاكرة: جملة تُسمع مرة واحدة بلا نص، ثم تُرتَّب كلماتها من الذاكرة، ومعها كلمتان لم تُقالا */
export function Ladder({ K, rungs, span, rounds, rate, api, test, onDone }: { K: Kit; rungs: Rung[]; span: number; rounds: number; rate: number; api: LApi; test?: boolean; onDone: (r: { span: number; best: number; seen: number[]; bad: Rung[] }) => void }) {
  const lens = rungs.map((x) => x.n), lo = Math.min(...lens), hi = Math.max(...lens), S = useRef({ best: 0, seen: [] as number[], bad: [] as Rung[], miss: 0 })
  const take = (n: number) => { for (const k of [n, n - 1, n + 1, n - 2, n + 2]) { const x = rungs.find((r) => r.n === k && !S.current.seen.includes(r.i)); if (x) return x } return rungs[0] }
  const [len, setLen] = useState(Math.min(hi, Math.max(lo, span - 1))), [k, setK] = useState(1), [x, setX] = useState<Rung>(() => take(Math.min(hi, Math.max(lo, span - 1)))), [st, setSt] = useState<'' | 'on' | 'ready' | 'ok' | 'no'>(''), [put, setPut] = useState<number[]>([]), t = useRef(0)
  const W = useMemo(() => wordsOf(x.s), [x]), tiles = useMemo(() => mix([...W, ...x.d.map((d) => d.toLowerCase())]), [W, x]), said = put.map((i) => tiles[i])
  useEffect(() => () => { clearTimeout(t.current); K.stop() }, [K])
  const hear = () => { const s = K.play(`L${x.n}`, String(x.i), String(x.i), rate); setSt('on'); t.current = window.setTimeout(() => setSt('ready'), Math.max(0.3, s - 0.2) * 1000); return s }
  const next = (nl: number, end = false) => { S.current.seen.push(x.i); if (k >= rounds || end) { onDone({ ...S.current, span: S.current.best || Math.max(3, nl) }); return } setLen(nl); setX(take(nl)); setK(k + 1); setPut([]); setSt(''); if (!test) toTop() }
  const check = () => { const ok = said.length === W.length && said.every((w, i) => w === W[i]), s = S.current; let nl = len
    if (ok) { s.best = Math.max(s.best, x.n); s.miss = 0; nl = Math.min(hi, len + 1) } else { s.bad.push(x); s.miss++; if (s.miss > 1) { s.miss = 0; nl = Math.max(lo, len - 1) } }
    if (test) { next(nl); return } pend.current = nl; if (ok) api.ok?.(); else { api.no?.(); window.setTimeout(() => K.play(`L${x.n}`, String(x.i), String(x.i), rate * SLOW), 450) } setSt(ok ? 'ok' : 'no') }
  const pend = useRef(len), over = st === 'ok' || st === 'no'
  return <><p className="lz-do">سلّم الذاكرة</p><p className="lz-sub">{st === '' ? 'تسمع الجملة مرة واحدة فقط. ركّز، ثم رتّبها من ذاكرتك.' : st === 'on' ? 'احفظها في رأسك…' : over ? '' : 'رتّب ما سمعته. فيها كلمتان لم تُقالا.'}</p>
    <div className="lz-lad" aria-hidden="true">{Array.from({ length: rounds }, (_, i) => <i key={i} className={i < k - 1 || over ? (i <= k - 1 ? 'on' : '') : i === k - 1 ? 'now' : ''} />)}</div>
    {(st === '' || st === 'on') && <Ear big left={st === '' ? 1 : undefined} on={hear} />}
    {(st === 'ready' || over) && <><div className={'lz-slot ' + (over ? st : '')} dir="ltr">{put.length ? put.map((i, j) => <button key={i} type="button" disabled={over} className={over && tiles[i] !== W[j] ? 'no' : ''} onClick={() => setPut(put.filter((z) => z !== i))}>{tiles[i]}</button>) : <span dir="rtl">اضغط الكلمات بالترتيب</span>}</div>
      {!over && <><div className="lz-tiles" dir="ltr">{tiles.map((w, i) => <button key={i} type="button" disabled={put.includes(i)} onClick={() => setPut([...put, i])}>{w}</button>)}</div><Next off={!put.length} on={check}>تأكيد</Next></>}</>}
    {over && <Say ok={st === 'ok'}>{st === 'ok' ? 'أحسنت، أمسكتها كلها' : <>كانت: <bdi dir="ltr">{x.s}</bdi><button type="button" onClick={() => K.play(`L${x.n}`, String(x.i), String(x.i), rate * SLOW)}>اسمعها على مهل</button></>}</Say>}
    {over && <Next on={() => next(pend.current)} />}</>
}
function Words({ K, f, w, api, onDone }: { K: Kit; f: string; w: [string, string, string][]; api: LApi; onDone: () => void }) {
  const [i, setI] = useState(0), quiz = i >= w.length, Q = useMemo(() => mix(w.map((_, k) => k)), [w]), k = quiz ? Q[i - w.length] : i, [got, setGot] = useState<string | null>(null), O = useMemo(() => mix(w.map((x) => x[1])), [i]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = window.setTimeout(() => K.play(f, `w${k}`, `w${k}`, 0.9), 300); return () => clearTimeout(t) }, [i, k, K, f])
  const go = () => { setGot(null); if (i + 1 < w.length * 2) setI(i + 1); else onDone() }
  return <><p className="lz-do">{quiz ? 'ما معنى الكلمة التي سمعتها؟' : 'كلمات ستسمعها اليوم'}</p>
    {quiz ? <Ear big on={() => K.play(f, `w${k}`, `w${k}`, 0.9)} /> : <div className="lz-card"><span aria-hidden="true">{w[k][2]}</span><b dir="ltr">{w[k][0]}</b><p>{w[k][1]}</p><Ear on={() => K.play(f, `w${k}`, `w${k}`, 0.9)} /></div>}
    {quiz && <div className="lz-opts">{O.map((o) => <button key={o} type="button" disabled={!!got} className={got ? (o === w[k][1] ? 'ok' : o === got ? 'no' : '') : ''} onClick={() => { setGot(o); if (o === w[k][1]) api.ok?.(); else api.no?.() }}>{o}</button>)}</div>}
    {quiz && got && <Say ok={got === w[k][1]}><bdi dir="ltr">{w[k][0]}</bdi>: {w[k][1]}</Say>}
    {(!quiz || got) && <Next on={go} />}</>
}
/** إملاء جملة: يسمعها ثلاث مرات على الأكثر، ويكتبها بلوحة الحروف في الصفحة حتى لا يقترح الجهاز الكلمة */
function Dict({ K, f, s, rate, api, onPlay, onDone }: { K: Kit; f: string; s: string; rate: number; api: LApi; onPlay: () => void; onDone: (ok: boolean) => void }) {
  const [v, setV] = useState(''), [left, setLeft] = useState(3), [st, setSt] = useState<'' | 'try' | 'ok' | 'end'>(''), [heard, setHeard] = useState(false), first = useRef(true), W = wordsOf(s), G = wordsOf(v), over = st === 'ok' || st === 'end', slow = () => K.play(f, 'd', 'd', rate * SLOW)
  /** الكلمات التي لا تطابق مكانها، ولو زادت كلمة أو نقصت */
  const wrong = useMemo(() => { const n = G.length, m = W.length, D = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) D[i][j] = G[i] === W[j] ? D[i + 1][j + 1] + 1 : Math.max(D[i + 1][j], D[i][j + 1]); const ok = new Set<number>(); let i = 0, j = 0; while (i < n && j < m) if (G[i] === W[j]) { ok.add(i); i++; j++ } else if (D[i + 1][j] >= D[i][j + 1]) i++; else j++; return G.map((_, k) => k).filter((k) => !ok.has(k)) }, [v]) // eslint-disable-line react-hooks/exhaustive-deps
  const check = () => { const ok = G.join(' ') === W.join(' '); if (ok) { api.ok?.(); setSt('ok') } else { api.no?.(); first.current = false; setSt(st === 'try' ? 'end' : 'try'); window.setTimeout(slow, 450) } }
  return <><p className="lz-do">اكتب الجملة التي تسمعها</p><Ear left={left} on={() => { const x = K.play(f, 'd', 'd', rate); if (left < 3) onPlay(); setLeft(left - 1); setHeard(true); return x }} />
    <div className={'lz-write ' + (over ? (st === 'ok' ? 'ok' : 'no') : '')} dir="ltr">{st === 'try' || st === 'end' ? G.map((w, i) => <span key={i} className={wrong.includes(i) ? 'no' : ''}>{w} </span>) : v}{!over && <i aria-hidden="true" />}</div>
    {st === 'try' && <Say ok={false}>{wrong.length ? 'صحّح الكلمات الملوّنة.' : 'تنقص كلمة أو أكثر.'}<button type="button" onClick={slow}>اسمعها على مهل</button></Say>}
    {over ? <><Say ok={st === 'ok'}>{st === 'ok' ? 'أحسنت، كتبتها صحيحة' : <>الجملة: <bdi dir="ltr">{s}</bdi></>}</Say><Next on={() => onDone(first.current)} /></> : <><Keys en line="'" v={v} set={setV} off={!heard} onGo={check} /><Next off={!heard || !G.length} on={check}>تأكيد</Next></>}</>
}

const useKit = (fs: string[]) => { const P = useMemo(() => player(), []), [K, setK] = useState<Kit | null>(null), [err, setErr] = useState(false), key = [...new Set(fs)].join(), load = () => { setErr(false); kit(key.split(','), P).then(setK).catch(() => setErr(true)) }
  useEffect(() => { load(); return () => P.stop() }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return { K, wait: err ? <div className="lz-c"><p>تعذّر تحميل الأصوات. تأكد من الإنترنت.</p><Next on={load}>حاول مرة أخرى</Next></div> : <p className="lz-c">تُجهَّز الأصوات…</p> } }

export function ListenPlay({ pack, api, frame, onExit }: { pack: LPack; api: LApi; frame: Frame; onExit: () => void }) {
  const { lesson: l, review } = pack, { K, wait } = useKit(filesOf(pack)), rate = paceOf(l.stage)
  const steps = [...review.map((r) => ({ k: 'r' as const, r })), { k: 'w' as const }, { k: 'l' as const }, ...l.parts.map((p, i) => ({ k: 'p' as const, p, i })), { k: 'd' as const }]
  const [at, setAt] = useState(0), [fin, setFin] = useState<LEnd | null>(null), [err, setErr] = useState(''), S = useRef({ right: 0, n: 0, replays: 0, miss: [] as string[], fixed: [] as string[], lad: { span: pack.span, best: 0, seen: [] as number[] }, again: [] as [string, () => void][] })
  const go = () => { K?.stop(); setAt(at + 1); toTop() }, s = S.current, x = steps[at]
  const save = async () => { setErr(''); const pct = Math.round((s.right / Math.max(1, s.n)) * 100); try { const r = await api.done({ pct, span: s.lad.span, best: s.lad.best, replays: s.replays, miss: s.miss, fixed: s.fixed, seen: s.lad.seen, rseen: review.map((q) => q.i) }); const ok = r.passed ?? pct >= 80; if (ok) api.win?.(); setFin({ ok, again: s.again.slice(0, 4), steps: steps.length }) } catch (e) { setErr((e as Error).message || 'تعذّر الحفظ. حاول مرة أخرى.') } }
  const note = (text: string, play: () => void) => { if (!s.again.some((y) => y[0] === text)) s.again.push([text, play]) }
  if (fin) return <>{frame.end(fin)}</>
  const body = !K ? wait : !x ? <div className="lz-c">{err ? <><p>{err}</p><Next on={save}>احفظ مرة أخرى</Next></> : <Saving run={save} />}</div>
    : x.k === 'r' ? <><p className="lz-tag">مراجعة من درس سابق</p><Part key={at} K={K} f={`R${x.r.st}`} i={() => String(x.r.i)} p={revPart(x.r)} rate={paceOf(x.r.st)} api={api} onPlay={() => { s.replays++ }} onQ={(_, ok) => { (ok ? s.fixed : s.miss).push(x.r.skill) }} onDone={go} /></>
    : x.k === 'w' ? <Words K={K} f={l.id} w={l.w} api={api} onDone={go} />
    : x.k === 'l' ? <Ladder K={K} rungs={pack.ladder} span={pack.span} rounds={5} rate={rate} api={api} onDone={(r) => { s.lad = { span: r.span, best: r.best, seen: r.seen }; r.bad.slice(-2).forEach((b) => note(b.s, () => K.play(`L${b.n}`, String(b.i), String(b.i), rate * 0.9))); go() }} />
    : x.k === 'p' ? <Part key={at} K={K} f={l.id} i={(n) => `l${x.i}.${n}`} p={x.p} rate={rate} max={l.stage === 1 ? 3 : 2} api={api} onPlay={() => { s.replays++ }} onQ={(q, ok) => { s.n++; if (ok) s.right++; else { s.miss.push(skillOf(l.stage, q.k)); const n = q.at ?? 0; note(x.p.l[n][1], () => K.play(l.id, `l${x.i}.${n}`, `l${x.i}.${n}`, rate * 0.9)) } }} onDone={go} />
    : <Dict K={K} f={l.id} s={l.d} rate={rate} api={api} onPlay={() => { s.replays++ }} onDone={(ok) => { s.n++; if (ok) s.right++; go() }} />
  return <div className="lz">{frame.head(at, steps.length, onExit)}<main>{body}</main></div>
}
function Saving({ run }: { run: () => void }) { const one = useRef(false); useEffect(() => { if (!one.current) { one.current = true; run() } }, []); return <p>لحظة…</p> } // eslint-disable-line react-hooks/exhaustive-deps
const revPart = (r: Rev): LPart => ({ l: [['f', r.s]], q: [{ k: 'c', q: r.q, a: r.a, o: r.o, at: 0 }] })

/** اختبار البداية: يصعد درجة ما دام يصيب سؤالين من ثلاثة، ثم أربع جمل من سلّم الذاكرة */
export function ListenPlace({ items, ladder, grade, api, head, onExit, onDone, go: label = 'إلى مهامي' }: { items: Rev[]; ladder: Rung[]; grade: number; api: Omit<LApi, 'done'>; head: Frame['head']; onExit: () => void; onDone: (stage: number, span: number) => Promise<void>; go?: string }) {
  const { K, wait } = useKit([...items.map((x) => `R${x.st}`), ...ladder.map((x) => `L${x.n}`)]), [st, setSt] = useState(Math.min(4, Math.max(2, grade - 3))), [n, setN] = useState(0), [step, setStep] = useState<'in' | 'q' | 'l' | 'end'>('in'), [err, setErr] = useState(''), R = useRef({ ok: 0, no: 0, up: false, start: 1, span: 5 }), A = { ...api, done: async () => ({}) }, r = R.current
  const to = (s: number) => { r.ok = r.no = 0; setN(0); setSt(s); toTop() }, fix = (s: number) => { r.start = s; setStep('l'); toTop() }
  const ans = (ok: boolean) => { if (ok) r.ok++; else r.no++; if (r.ok < 2 && r.no < 2) { setN(n + 1); return } if (r.ok >= 2) { if (st >= 7) fix(8); else if (!r.up && st < Math.min(4, Math.max(2, grade - 3))) fix(st + 1); else { r.up = true; to(st + 1) } } else if (r.up || st === 1) fix(st); else to(st - 1) }
  const save = async () => { setErr(''); setStep('end'); try { await onDone(r.start, r.span) } catch (e) { setErr((e as Error).message) } }
  const x = items.filter((y) => y.st === st)[n]
  return <div className="lz">{head(undefined, undefined, onExit)}<main>{!K ? wait : step === 'in' ? <div className="lz-c"><h1>من أين نبدأ؟</h1><p>تسمع جملًا قصيرة بالإنجليزية وتجيب عنها، خمس دقائق تقريبًا. ليس امتحانًا، ولا علامة عليه. يصعب شيئًا فشيئًا، وهذا طبيعي.</p><p>الأفضل أن تجلس في مكان هادئ، أو تستعمل سمّاعة.</p><Next on={() => setStep('q')}>ابدأ</Next></div>
    : step === 'q' && x ? <Part key={`${st}.${n}`} K={K} f={`R${x.st}`} i={() => String(x.i)} p={revPart(x)} rate={paceOf(x.st)} test api={A} onPlay={() => {}} onQ={(_, ok) => ans(ok)} onDone={() => {}} />
    : step === 'l' ? <Ladder K={K} rungs={ladder} span={6} rounds={5} rate={0.94} test api={A} onDone={(y) => { r.span = Math.max(3, y.best || 4); save() }} />
    : <div className="lz-c"><h1>عرفنا من أين نبدأ</h1>{err ? <><p>{err}</p><Next on={save}>احفظ مرة أخرى</Next></> : <><p>درسك الأول في السماع جاهز.</p><Next on={onExit}>{label}</Next></>}</div>}</main></div>
}
