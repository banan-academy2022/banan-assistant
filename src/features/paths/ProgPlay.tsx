/** درس من برنامج الكتابة أو الإملاء أو القواعد: يجرّب ← يفهم القاعدة ← يتدرّب ← يكتب في دفتره. مطلوب واحد في كل شاشة، وما يخطئ فيه يعود إليه حتى يصيب. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { bank, naskh, player, voices, toTop } from './readText'
import type { Voices } from './readText'
import { DrawPad } from './DrawPad'
import { Keys } from './Keys'
import { ProbStep, Show } from './ProbStep'
import type { Prob } from './ProbStep'
import { AskStep, Guess, LookStep, ReadText } from './TextStep'
import type { Ask, Look, Txt } from './TextStep'
import './readprog.css'
import './progplay.css'

export type PStep =
  | { k: 'try'; ask: string; b: string[]; r: string[][]; end: string } | { k: 'card'; t: string; p: string[]; ex?: [string, string][] }
  | { k: 'bins'; ask: string; b: string[]; w: string[]; i: [string, number][]; n: number }
  | { k: 'tap' | 'pick' | 'type'; ask: string; w: string; i: string[][]; n: number } | { k: 'order' | 'hear'; ask: string; w: string; i: string[]; n: number }
  | { k: 'lines' | 'form'; ask: string; i: string[]; n: number; seq?: boolean } | { k: 'draw'; i: [string, string][] } | { k: 'book'; ask: string; i: string[] }
  | { k: 'essay'; ask: string; f: { k: string; l: string; s?: string; m: number }[]; see: string[]; model: string }
  | { k: 'show'; p: Prob } | { k: 'prob'; i: Prob[]; m: number[]; spare: Prob[] } | { k: 'guess'; o: string[] } | { k: 'text' } | ({ k: 'look' } & Look) | { k: 'ask'; i: Ask[]; spare: Ask[] }
export interface PLesson { id: string; stage: number; title: string; steps: PStep[]; /** نص فهم المقروء */ tx?: Txt }
export type Prog = 'w' | 'd' | 'g' | 'm' | 'f'
export const PROGS: Prog[] = ['f', 'm', 'w', 'd', 'g']
const PFN: Record<Prog, string> = { w: 'prog-write', d: 'prog-spell', g: 'prog-gram', m: 'prog-prob', f: 'prog-fahm' }, PARTS: Record<Prog, number> = { w: 4, d: 4, g: 2, m: 8, f: 2 }
/** محتوى كل برنامج موزّع على دوال بحسب الدرجة (pack.ts)، وما لا يخصّ درسًا يذهب إلى الأولى */
export const progFn = (g: Prog, b: Record<string, unknown>) => { const s = typeof b.lesson === 'string' && b.action !== 't_start' ? +b.lesson[1] : /probe$/.test(String(b.action)) ? Number(b.stage) : 1, k = Math.floor((s - 1) / PARTS[g]); return PFN[g] + (k ? '-' + 'abcd'[k] : '') }
export interface ProgApi { done: (d: { pct: number; weak: string[] }) => Promise<boolean>; text: (parts: Record<string, string>, send: boolean) => Promise<void>; ok?: () => void; no?: () => void; win?: () => void; tap?: () => void }
export const PNAME: Record<Prog, string> = { w: 'الكتابة', d: 'الإملاء', g: 'القواعد', m: 'حل المسائل', f: 'فهم المقروء' }
/** مادة البرنامج */
export const PSUBJ = (g: Prog) => (g === 'm' ? 'الرياضيات' : 'اللغة العربية')
export const PSTAGES: Record<Prog, string[]> = {
  w: ['رسم الحروف', 'الحرف في الكلمة', 'النسخ والخط', 'الجملة', 'جمل أغنى', 'الفقرة', 'أكتب عن حياتي', 'أشرح وأقنع وأتخيّل'],
  d: ['المقاطع والمدود', 'كلمات كما نسمعها', 'الحروف المتشابهة', 'الشدّة واللام', 'أواخر الكلمات', 'الهمزات', 'الجملة وعلامات الترقيم', 'إملاء نص كامل'],
  g: ['اسم وفعل وحرف', 'أنواع الاسم', 'المعارف', 'أزمنة الفعل', 'بناء الجملة', 'علامات الإعراب', 'كان وإنّ وأنواع الخبر', 'مكمّلات الجملة'],
  m: ['نجمع ونطرح', 'نقارن بين كميتين', 'نضرب ونقسم', 'أيّ عملية؟', 'معلومة زائدة أو ناقصة', 'مسائل بخطوتين', 'نقود ووقت وقياس', 'كسور وخطوات كثيرة'],
  f: ['أجد المعلومة', 'أفهم الكلمة من الجملة', 'أرتّب الأحداث', 'السبب والنتيجة', 'الفكرة العامة', 'أقرأ ما بين السطور', 'حقيقة أم رأي؟', 'كل المهارات معًا'],
}
const mix = <T,>(a: T[]) => a.map((x) => ({ x, r: Math.random() })).sort((p, q) => p.r - q.r).map((y) => y.x)
const num = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])
const bare = (t: string) => t.replace(/[\u064B-\u0652\u0670\u0640]/g, '')
const NC = new Set('اأإآدذرزوؤءىة') // لا تتصل بما بعدها
/** النص وفيه [ما يُبرز]، والحركة تُبرز مع حرفها. و▢ فراغ */
export const Rich = ({ t }: { t: string }) => <>{t.replace(/([\u0621-\u064A][\u064B-\u0652]?)ـ?\[([\u064B-\u0652]+)\]/g, '[$1$2]').split(/(\[[^\]]*\])/).map((x, i) => (x[0] === '[' ? <mark key={i} className={x === '[▢]' ? 'pp-box' : 'pp-m'}>{x === '[▢]' ? '\u00a0' : x.slice(1, -1)}</mark> : x))}</>
const Next = ({ on, t = 'التالي', off }: { on: () => void; t?: string; off?: boolean }) => <button type="button" className="rp-go" disabled={off} onClick={on}>{t}</button>
const Say = ({ ok, children }: { ok: boolean; children: ReactNode }) => <div className={'rp-say ' + (ok ? 'ok' : 'no')} role="status">{children}</div>
const Ear = ({ on }: { on: () => void }) => <button type="button" className="rp-ear pp-ear" onClick={on} aria-label="اسمع"><svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>

interface Q { score: (ok: boolean, weak: string) => void; api: ProgApi; /** فحص البداية: بلا إعادة */ once?: boolean; onDone: () => void }
/** طابور الأسئلة: ما أخطأ فيه يعود في آخره، وأول محاولة وحدها تُحسب */
function useQueue<T>(items: T[], { score, api, once, onDone }: Q) {
  const [L, setL] = useState(() => items.map((x) => ({ x, first: true }))), [i, setI] = useState(0), [res, setRes] = useState<boolean | null>(null)
  const mark = (ok: boolean, weak: string) => { if (res !== null) return; const c = L[i]; setRes(ok); if (c.first) score(ok, weak); if (ok) api.ok?.(); else { api.no?.(); if (!once) setL([...L, { x: c.x, first: false }]) } }
  const next = () => { setRes(null); if (i + 1 < L.length) { setI(i + 1); toTop() } else onDone() }
  return { x: L[i].x, i, res, mark, next, left: <small>{num(i + 1)} من {num(L.length)}</small> }
}

export function StepView({ s, small, say, tx, ...q }: { s: PStep; tx?: Txt; /** لوحة حروف قليلة: لدروس رسم الحرف */ small?: boolean; say: (t: string) => void } & Q) {
  if (s.k === 'try') return <Try s={s} onDone={q.onDone} tap={q.api.tap} />
  if (s.k === 'card') return <Card s={s} onDone={q.onDone} />
  if (s.k === 'bins') return <Bins s={s} {...q} />
  if (s.k === 'pick') return <Pick s={s as Items} {...q} />
  if (s.k === 'tap') return <Tap s={s as Items} {...q} />
  if (s.k === 'order') return <Order s={s as Words} {...q} />
  if (s.k === 'type') return <Type ask={s.ask} why={s.w} items={(s as Items).i.map(([p, a, w]) => ({ p, a: a.split('|'), w }))} {...q} />
  if (s.k === 'hear') return <Type ask={s.ask} why={s.w} say={say} small={small} items={(s as Words).i.map((w) => ({ p: '', a: [bare(w)], key: w }))} {...q} />
  if (s.k === 'lines') return <Lines s={s} {...q} />
  if (s.k === 'form') return <Pick s={{ k: 'pick', ask: s.ask, w: 'انظر إلى جارَي الحرف: أيّهما يمسك يده؟', n: s.n, i: s.i.map(formQ) }} letters {...q} />
  if (s.k === 'draw') return <DrawPad items={s.i} onDone={q.onDone} />
  if (s.k === 'book') return <Book s={s} onDone={q.onDone} />
  if (s.k === 'show') return <Show p={s.p} onDone={q.onDone} tap={q.api.tap} />
  if (s.k === 'prob') return <ProbStep items={s.i} modes={s.m} spare={s.spare} {...q} />
  if (tx) { if (s.k === 'guess') return <Guess t={tx.t} o={s.o} onDone={q.onDone} tap={q.api.tap} />; if (s.k === 'text') return <ReadText x={tx} onDone={q.onDone} />; if (s.k === 'look') return <LookStep x={tx} d={s} onDone={q.onDone} tap={q.api.tap} />; if (s.k === 'ask') return <AskStep x={tx} items={s.i} spare={s.spare} {...q} /> }
  return null
}
type Items = { k: 'pick' | 'tap' | 'type'; ask: string; w: string; i: string[][]; n: number }
type Words = { k: 'order' | 'hear'; ask: string; w: string; i: string[]; n: number }
/** «بيت:1» ← الكلمة ناقصة حرفًا، وأشكاله */
function formQ(t: string): string[] {
  const [w, k] = t.split(':'), i = +k, c = w[i], p = i > 0 && !NC.has(w[i - 1]), n = i < w.length - 1 && !NC.has(c), T = 'ـ', f = (a: boolean, b: boolean) => (a ? T : '') + c + (b ? T : '')
  const all = NC.has(c) ? [f(true, false), f(false, false)] : [f(false, true), f(true, true), f(true, false), f(false, false)], a = f(p, n)
  return [`${w.slice(0, i)}${p ? T : ''}[▢]${n ? T : ''}${w.slice(i + 1)}`, a, ...mix(all.filter((x) => x !== a)).slice(0, 2), `#${w}`]
}

/** يضغط كل زر ويرى ما يحدث للكلمة، ثم تظهر الخلاصة */
function Try({ s, onDone, tap }: { s: Extract<PStep, { k: 'try' }>; onDone: () => void; tap?: () => void }) {
  const [i, setI] = useState(0), [hit, setHit] = useState<number[]>([]), [cur, setCur] = useState(-1), r = s.r[i], full = hit.length === s.b.length
  if (i >= s.r.length) return <div className="rp-c"><p className="pp-lbl">ماذا لاحظت؟</p><p className="rp-tip">{s.end}</p><Next on={onDone} t="فهمت" /></div>
  return <div className="rp-c"><p className="rp-do">{s.ask}</p><div className="pp-w">{r[0]}</div>
    <div className="pp-btns">{s.b.map((b, k) => <button key={b} type="button" className={(hit.includes(k) ? 'on' : '') + (cur === k ? ' cur' : '')} onClick={() => { tap?.(); setCur(k); if (!hit.includes(k)) setHit([...hit, k]) }}>{b}</button>)}</div>
    <div className={'pp-res' + (cur >= 0 && !r[cur + 1] ? ' bad' : '')} role="status"><span>{cur < 0 ? 'اضغط زرًّا' : r[cur + 1] ? <Rich t={r[cur + 1]} /> : 'لا تصحّ'}</span></div>
    <Next on={() => { setI(i + 1); setHit([]); setCur(-1) }} off={!full} /><small>{num(i + 1)} من {num(s.r.length)}</small></div>
}
const TINT: Record<string, string> = { اسم: 'a', فعل: 'b', حرف: 'c' }
function Card({ s, onDone }: { s: Extract<PStep, { k: 'card' }>; onDone: () => void }) {
  return <div className="rp-c"><h1>{s.t}</h1><div className="rp-tip pp-ps">{s.p.map((x) => <p key={x}><Rich t={x} /></p>)}</div>
    {s.ex && <ul className="pp-ex">{s.ex.map(([a, b], i) => <li key={i} className={TINT[b.split(' ')[0]] ?? ''}><b>{a}</b><span>{b}</span></li>)}</ul>}<Next on={onDone} t="فهمت" /></div>
}
function Bins({ s, ...q }: { s: Extract<PStep, { k: 'bins' }> } & Q) {
  const Z = useMemo(() => s.i, [s]), { x, res, mark, next, left } = useQueue(Z, q), [got, setGot] = useState(-1)
  return <div className="rp-c"><p className="rp-do">{s.ask}</p><div className="pp-w"><Rich t={x[0]} /></div>
    <div className={'pp-bins' + (s.b.length === 2 ? ' two' : '')}>{s.b.map((b, k) => <button key={b} type="button" disabled={res !== null} className={res === null ? '' : k === x[1] ? 'ok' : k === got ? 'no' : ''} onClick={() => { setGot(k); mark(k === x[1], x[0].replace(/[[\]]/g, '')) }}>{b}</button>)}</div>
    {res === null ? left : <><Say ok={res}>{res ? 'صحيح. ' : ''}{s.w[x[1]]}</Say><Next on={next} /></>}</div>
}
function Pick({ s, letters, ...q }: { s: Items; letters?: boolean } & Q) {
  const Z = useMemo(() => s.i.map((r) => { const y = r.at(-1)![0] === '#' ? r.at(-1)!.slice(1) : '', o = r.slice(1).filter((z) => z[0] !== '#'); return { q: r[0], a: o[0], o: mix(o), y } }), [s]), { x, res, mark, next, left } = useQueue(Z, q), [got, setGot] = useState('')
  const emo = !/[\u0600-\u06FF]/.test(x.q), len = Math.max(...x.o.map((o) => o.replace(/[\u064B-\u0652]/g, '').length)), long = len > 16
  return <div className="rp-c">{s.ask !== x.q && !(emo && !s.ask) && <p className="rp-do">{s.ask}</p>}{emo ? <span className="rp-emo" aria-hidden="true">{x.q}</span> : letters ? <div className="pp-w pp-nk"><Rich t={x.q} /></div> : <h2 className="pp-q"><Rich t={x.q.replace(/_{3,}/g, '[▢]').replace(/_/g, '[▢]')} /></h2>}
    <div className={'rp-opts' + (long ? ' long' : len > 7 ? ' mid' : '') + (letters ? ' pp-nk' : '')}>{x.o.map((o) => <button key={o} type="button" disabled={res !== null} className={res === null ? '' : o === x.a ? 'ok' : o === got ? 'no' : ''} onClick={() => { setGot(o); mark(o === x.a, letters ? x.y : x.a) }}>{o}</button>)}</div>
    {res === null ? left : <><Say ok={res}>{letters ? <>{res ? 'صحيح. ' : ''}الكلمة: <bdi className="pp-nk">{x.y}</bdi>{!res && <><br />{s.w}</>}</> : <>{res ? 'صحيح' : <>الجواب: <bdi>{x.a}</bdi></>}{(x.y || !res) && <><br />{x.y || s.w}</>}</>}</Say><Next on={next} /></>}</div>
}
function Tap({ s, ...q }: { s: Items } & Q) {
  const Z = useMemo(() => s.i.map(([t, y]) => ({ W: t.split(' ').map((w) => ({ w: w.replace(/\*/g, ''), hit: w[0] === '*' })), y })), [s]), { x, res, mark, next, left } = useQueue(Z, q), [on, setOn] = useState<number[]>([]), n = x.W.filter((w) => w.hit).length
  const check = () => mark(x.W.every((w, k) => w.hit === on.includes(k)), x.W.filter((w) => w.hit).map((w) => w.w).join('، '))
  return <div className="rp-c"><p className="rp-do">{s.ask}{n > 1 ? ` (${n === 2 ? 'كلمتان' : `${num(n)} كلمات`})` : ''}</p>
    <div className="pp-line">{x.W.map((w, k) => <button key={k} type="button" disabled={res !== null} aria-pressed={on.includes(k)} className={res === null ? (on.includes(k) ? 'on' : '') : w.hit ? 'ok' : on.includes(k) ? 'no' : ''} onClick={() => setOn(on.includes(k) ? on.filter((y) => y !== k) : n === 1 ? [k] : [...on, k])}>{w.w}</button>)}</div>
    {res === null ? <><Next on={check} t="تحقّق" off={!on.length} />{left}</> : <><Say ok={res}>{res ? 'صحيح' : 'انظر إلى الأخضر'}{(x.y || !res) && <><br />{x.y || s.w}</>}</Say><Next on={() => { setOn([]); next() }} /></>}</div>
}
function Order({ s, ...q }: { s: Words } & Q) {
  const { x, i, res, mark, next, left } = useQueue(s.i, q), A = x.split('|'), T = useMemo(() => mix(A[0].split(' ')), [i]), [put, setPut] = useState<number[]>([]), got = put.map((k) => T[k]).join(' ') // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="rp-c"><p className="rp-do">{s.ask}</p><div className={'rp-slot s' + (res === null ? '' : res ? ' ok' : ' no')} aria-live="polite">{got || '…'}</div>
    <div className="rp-tiles s">{T.map((p, k) => <button key={k} type="button" disabled={put.includes(k) || res !== null} onClick={() => { const l = [...put, k]; setPut(l); if (l.length === T.length) mark(A.includes(l.map((y) => T[y]).join(' ')), '') }}>{p}</button>)}</div>
    {res === null ? <><button type="button" className="rp-low" disabled={!put.length} onClick={() => setPut(put.slice(0, -1))}>أرجع آخر كلمة</button>{left}</> : <><Say ok={res}>{res ? 'صحيح' : <><bdi>{A[0]}</bdi><br />{s.w}</>}</Say><Next on={() => { setPut([]); next() }} /></>}</div>
}

/** سبب الخطأ بكلمات قصيرة، أو فارغ */
export function whyWrong(g: string, r: string): string {
  const hz = (t: string) => t.replace(/[أإآ]/g, 'ا').replace(/[ؤئء]/g, 'ء'), md = (t: string) => t.replace(/[اوي]/g, '')
  if (g === r) return ''
  if (hz(g) === hz(r)) return 'انتبه إلى مكان الهمزة.'
  if (r.endsWith('ة') && (g === r.slice(0, -1) + 'ه' || g === r.slice(0, -1) + 'ت' || g === r.slice(0, -1))) return 'في آخرها تاء مربوطة ة.'
  if (g.endsWith('ة') && g.slice(0, -1) === r.slice(0, -1)) return `آخرها «${r.at(-1)}» وليس تاء مربوطة.`
  if (g === r + 'ن' || (r.endsWith('ا') && g === r.slice(0, -1) + 'ن')) return 'النون هنا تنوين: نسمعها ولا نكتبها.'
  if (/^ال/.test(r) && g === 'ا' + r.slice(2)) return 'اكتب اللام وإن لم تسمعها.'
  if (/[ىيا]$/.test(g) && /[ىيا]$/.test(r) && g.slice(0, -1) === r.slice(0, -1)) return `آخرها «${r.at(-1)}».`
  if (g.length > r.length && g.replace(/(.)\1/g, '$1') === r) return 'الحرف المشدّد نكتبه مرة واحدة.'
  if (md(g) === md(r)) return g.length > r.length ? 'زدت حرف مدّ، والصوت قصير.' : g.length < r.length ? 'نقص حرف مدّ: الصوت طويل.' : 'انتبه إلى حرف المدّ.'
  if (g.length === r.length) { const d = [...r].flatMap((c, i) => (c !== g[i] ? [i] : [])); if (d.length === 1) return `كتبت «${g[d[0]]}» والصحيح «${r[d[0]]}».`; if (d.length === 2 && g[d[0]] === r[d[1]] && g[d[1]] === r[d[0]]) return 'بدّلت بين حرفين. قطّع الكلمة إلى مقاطع.' }
  return g.length < r.length ? 'نقص حرف. قطّع الكلمة إلى مقاطع.' : g.length > r.length ? 'زاد حرف. اسمعها مرة أخرى.' : ''
}
interface TI { p: string; a: string[]; w?: string; key?: string }
function Type({ ask, why, items, say, small, ...q }: { ask: string; why: string; items: TI[]; say?: (t: string) => void; small?: boolean } & Q) {
  const { x, i, res, mark, next, left } = useQueue(items, q), [v, setV] = useState(''), t = useRef(0)
  const only = useMemo(() => small ? [...new Set([...items.map((y) => y.a[0]), ...mix([...'بتحجدرسصعقكلمن']).slice(0, 3)])].sort((a, b) => a.localeCompare(b, 'ar')).join('') : undefined, [items, small]), more = useMemo(() => items.some((y) => /[ءأإآؤئةى]/.test(y.a[0])), [items])
  useEffect(() => { if (x.key && say) t.current = window.setTimeout(() => say(x.key!), 300); return () => clearTimeout(t.current) }, [i]) // eslint-disable-line react-hooks/exhaustive-deps
  const go = () => mark(x.a.includes(v.trim()), x.a[0]), emo = /^\p{Extended_Pictographic}/u.test(x.p)
  return <div className="rp-c"><p className="rp-do">{ask}</p>{x.key && say ? <Ear on={() => say(x.key!)} /> : <div className="pp-w">{emo ? <><span className="rp-emo" aria-hidden="true">{x.p.split(' ')[0]}</span> <Rich t={x.p.split(' ').slice(1).join(x.p.includes(' _ ') ? '' : ' ').replace('_', '[▢]')} /></> : x.p}</div>}
    <div className={'rp-slot' + (res === null ? '' : res ? ' ok' : ' no')} aria-live="polite">{v || '…'}</div>
    {res === null ? <><Keys v={v} set={setV} more={more} only={only} onGo={go} /><Next on={go} t="تحقّق" off={!v.trim()} />{left}</> : <><Say ok={res}>{res ? 'صحيح' : <>الصحيح: <bdi>{x.a[0]}</bdi></>}{!res && <><br />{x.w || whyWrong(v.trim(), x.a[0]) || why}</>}</Say><Next on={() => { setV(''); next() }} t={res || q.once ? 'التالي' : 'فهمت'} /></>}</div>
}
const MARKS = /[.،؟!:«»؛]/g
/** جملة يسمعها ويكتبها. يُقبل خطأ واحد في الجملة الطويلة، ويُرى كل خطأ */
function Lines({ s, ...q }: { s: Extract<PStep, { k: 'lines' | 'form' }> } & Q) {
  const { x, i, res, mark, next, left } = useQueue(s.i, q), P = useMemo(() => player(), []), [V, setV] = useState<Voices | null>(null), [v, set] = useState(''), full = s.ask.includes('علامت')
  useEffect(() => { let on = true; setV(null); voices(x, false).then((y) => { if (!on) return; setV(y); if (y) setTimeout(() => { if (on) P.all(y, 0.85, () => {}) }, 300) }); return () => { on = false; P.stop() } }, [i, x, P])
  const R = bare(x).replace(MARKS, '').split(/\s+/).filter(Boolean), G = v.replace(MARKS, '').trim().split(/\s+/).filter(Boolean), end = bare(x).at(-1)!, okEnd = !full || v.trim().endsWith(end), bad = new Set(diff(R, G)), miss = Math.max(bad.size, Math.abs(R.length - G.length))
  const go = () => mark(miss <= (R.length >= 5 ? 1 : 0) && okEnd, [...bad].map((k) => R[k]).slice(0, 3).join('، ') || (okEnd ? '' : 'علامة الترقيم'))
  return <div className="rp-c"><p className="rp-do">{s.ask}</p><div className="rp-row"><Ear on={() => { if (V) P.all(V, 0.85, () => {}) }} /><button type="button" className="rp-low" disabled={!V} onClick={() => { if (V) P.all(V, 0.6, () => {}) }}>أبطأ</button></div>
    <div className={'rp-slot s pp-sent' + (res === null ? '' : res ? ' ok' : ' no')} aria-live="polite">{v || '…'}</div>
    {res === null ? <><Keys v={v} set={set} line="،.؟!" onGo={go} /><Next on={go} t="تحقّق" off={G.length < 2} />{left}</> : <><Say ok={res}>{res && !bad.size ? 'صحيح' : res ? 'أحسنت، وانتبه إلى الملوّن:' : 'قارن بما كتبت:'}<p className="pp-cmp">{x.split(/\s+/).map((w, k) => <span key={k} className={bad.has(k) ? 'no' : ''}>{w} </span>)}</p>{!okEnd && `في آخرها «${end}».`}{bad.size === 1 && G.length === R.length && whyWrong(G[[...bad][0]], R[[...bad][0]])}</Say><Next on={() => { set(''); next() }} /></>}</div>
}
/** أرقام كلمات النص التي لم يكتبها صحيحة (أطول تتابع مشترك) */
export function diff(R: string[], G: string[]): number[] {
  const n = R.length, m = G.length, L = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0)); for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = R[i] === G[j] ? 1 + L[i + 1][j + 1] : Math.max(L[i + 1][j], L[i][j + 1])
  const ok = new Set<number>(); let i = 0, j = 0; while (i < n && j < m) if (R[i] === G[j]) { ok.add(i); i++; j++ } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++
  return R.flatMap((_, k) => (ok.has(k) ? [] : [k]))
}
function Book({ s, onDone }: { s: Extract<PStep, { k: 'book' }>; onDone: () => void }) {
  const [st, setSt] = useState(0); useEffect(() => { naskh() }, [])
  return <div className="rp-c"><p className="pp-lbl">في دفترك</p><h2 className="pp-q">{s.ask}</h2>{s.i.length > 0 && <div className="pp-book">{s.i.map((x) => <p key={x}>{x}</p>)}</div>}
    {!st ? <Next on={() => setSt(1)} t="كتبتها" /> : <><p className="rp-tip">{s.i.length ? 'قارن خطّك بالمكتوب هنا: هل الحروف على السطر؟ هل النقاط في مكانها؟ أعد ما لم يعجبك.' : 'اقرأ ما كتبت بصوت منخفض، وصحّح ما تجده.'}</p><Next on={onDone} t="راجعتها" /></>}</div>
}
const count = (t: string) => t.split(/\s+/).filter((w) => /[\u0621-\u064A]/.test(w)).length
/** يكتب فقرته جزءًا جزءًا، ثم يراجعها ويرسلها إلى معلمته */
function Essay({ s, old, api, note, onDone }: { s: Extract<PStep, { k: 'essay' }>; old: Record<string, string> | null; api: ProgApi; note?: string | null; onDone: () => void }) {
  const [p, setP] = useState<Record<string, string>>(() => Object.fromEntries(s.f.map((f) => [f.k, old?.[f.k] ?? f.s ?? '']))), [i, setI] = useState(note ? s.f.length : -1), [see, setSee] = useState<number[]>([]), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const f = s.f[i], go = async () => { setBusy(true); setErr(''); try { await api.text(p, true); onDone() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } }
  if (i < 0) return <div className="rp-c"><h1>{s.ask}</h1><p>سنكتبها معًا، جزءًا بعد جزء.</p><details className="rp-back"><summary>اقرأ مثالًا أولًا</summary><p>{s.model}</p></details><Next on={() => setI(0)} t="ابدأ" /></div>
  if (f) { const n = count(p[f.k]); return <div className="rp-c"><h2 className="pp-q">{f.l}</h2><textarea className="pp-ta" rows={5} value={p[f.k]} maxLength={1200} autoCorrect="off" autoCapitalize="off" spellCheck={false} aria-label={f.l} onChange={(e) => setP({ ...p, [f.k]: e.target.value })} /><small>{n < f.m ? `كتبت ${num(n)}، والمطلوب ${num(f.m)} كلمات على الأقل` : 'يمكنك أن تزيد إن أردت'}</small>
    <div className="rp-row">{i > 0 && <button type="button" className="rp-low" onClick={() => setI(i - 1)}>السابق</button>}<Next off={n < f.m} on={() => { api.text(p, false).catch(() => {}); setI(i + 1); toTop() }} /></div><small>الجزء {num(i + 1)} من {num(s.f.length)}</small></div> }
  return <div className="rp-c">{note && <p className="rp-note"><b>ملاحظة معلمتك:</b> {note}</p>}<h1>راجع ما كتبت</h1><div className="pp-paper">{s.f.map((y, k) => <button key={y.k} type="button" onClick={() => setI(k)}>{p[y.k]}</button>)}</div><small>اضغط أي جزء لتعدّله</small>
    <div className="pp-see">{s.see.map((y, k) => <button key={y} type="button" aria-pressed={see.includes(k)} onClick={() => setSee(see.includes(k) ? see.filter((z) => z !== k) : [...see, k])}><i aria-hidden="true">{see.includes(k) ? '✓' : ''}</i>{y}</button>)}</div>{err && <p className="rp-err">{err}</p>}<Next on={go} off={busy || see.length < s.see.length} t={busy ? 'لحظة…' : 'أرسلها إلى معلمتي'} />{see.length < s.see.length && <small>ضع علامة بجانب كل ما تأكّدت منه</small>}</div>
}

/** ما يحتاج إلى صوت في الدرس */
const audio = (S: PStep[]) => S.flatMap((s) => (s.k === 'hear' ? (s.i as string[]) : []))
/** يأخذ n سؤالًا من بنك الخطوة، بترتيب جديد كل مرة */
const deal = (s: PStep): PStep => (s.k === 'bins' ? { ...s, i: spread(s.i, s.n) } : 'n' in s && !('seq' in s) ? { ...s, i: mix(s.i as string[]).slice(0, s.n) } as PStep : s)
/** من كل سلة نصيبها */
function spread(I: [string, number][], n: number) { const by = new Map<number, [string, number][]>(); mix(I).forEach((x) => by.set(x[1], [...(by.get(x[1]) ?? []), x])); const out: [string, number][] = [], L = [...by.values()]; for (let k = 0; out.length < Math.min(n, I.length); k++) for (const l of L) if (l[k] && out.length < n) out.push(l[k]); return mix(out) }
const Shell = ({ title, dots, at, onExit, children }: { title: string; dots?: number; at?: number; onExit: () => void; children: ReactNode }) => <div className="rp"><header className="rp-top"><button type="button" onClick={onExit}>→ رجوع</button>{dots ? <span className="rp-dots" aria-label={`الخطوة ${at! + 1} من ${dots}`}>{Array.from({ length: dots }, (_, i) => <i key={i} className={i < at! ? 'on' : i === at ? 'now' : ''} />)}</span> : <span />}<b>{title}</b></header><main>{children}</main></div>
function useBank(list: string[]) {
  const P = useMemo(() => player(), []), [B, setB] = useState<Awaited<ReturnType<typeof bank>> | null>(null), [err, setErr] = useState(''), k = list.join(' ')
  useEffect(() => { let on = true; const L = k ? k.split(' ') : []; if (!L.length) { setB({ has: () => false, say: () => {} }); return } setB(null); bank(L, P).then((b) => { if (on) setB(b) }).catch(() => { if (on) setErr('تعذّر تنزيل الأصوات. تأكد من الإنترنت وحاول مرة أخرى.') }); return () => { on = false; P.stop() } }, [k, P])
  return { B, err, stop: P.stop }
}
export function ProgPlay({ l, api, note, parts, sent, onExit }: { l: PLesson; api: ProgApi; note?: string | null; parts?: Record<string, string> | null; sent?: boolean; onExit: () => void }) {
  const steps = useMemo(() => l.steps.filter((s) => !(sent && s.k === 'essay')).map(deal), [l, sent]), { B, err: bad, stop } = useBank(useMemo(() => audio(l.steps), [l]))
  const [at, setAt] = useState(0), S = useRef({ right: 0, total: 0, weak: new Set<string>() }), [res, setRes] = useState<boolean | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const finish = async () => { const s = S.current; setBusy(true); setErr(''); try { const ok = await api.done({ pct: s.total ? Math.round((s.right / s.total) * 100) : 100, weak: [...s.weak].filter(Boolean) }); setRes(ok); if (ok) api.win?.() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } }
  const next = () => { stop(); toTop(); setAt(at + 1); if (at + 1 >= steps.length) finish() }
  const s = steps[at], W = (x: ReactNode) => <Shell title={l.title} dots={steps.length} at={at} onExit={onExit}>{x}</Shell>, hasEssay = l.steps.some((y) => y.k === 'essay')
  if (at >= steps.length) return W(res === null ? <div className="rp-c">{busy ? <p>لحظة…</p> : <><p className="rp-err">{err}</p><Next on={finish} t="حاول مرة أخرى" /></>}</div> : <div className="rp-c rp-end"><h1>{res ? 'أحسنت!' : 'اقتربت كثيرًا'}</h1><p>{hasEssay ? 'وصلت كتابتك إلى معلمتك.' : res ? <>أتقنت «{l.title}». سينفتح الدرس الذي بعده.</> : 'سنعيد هذا الدرس مرة أخرى حتى تتقنه.'}</p><Next on={onExit} t="إلى مهامي" /></div>)
  if (bad) return W(<div className="rp-c"><p className="rp-err">{bad}</p><Next on={onExit} t="رجوع" /></div>)
  if (!B) return W(<div className="rp-c"><p>لحظة، نجهّز الأصوات…</p></div>)
  if (s.k === 'essay') return W(<Essay s={s} old={parts ?? null} api={api} note={note} onDone={next} />)
  return W(<>{note && at === 0 && <p className="rp-note"><b>ملاحظة معلمتك:</b> {note}</p>}<StepView key={at} s={s.k === 'hear' ? { ...s, i: (s.i as string[]).filter(B.has) } : s} tx={l.tx} small={l.id.startsWith('w1')} say={B.say} api={api} onDone={next} score={(ok, w) => { S.current.total++; if (ok) S.current.right++; else S.current.weak.add(w) }} /></>)
}
/** فحص البداية: ٦ أسئلة لكل درجة. يصعد ما دام يصيب، ويقف عند أول درجة لم يتقنها */
export function ProgPlace({ g, grade, get, onDone, onExit, api }: { g: Prog; grade: number; get: (stage: number) => Promise<{ stage: number; steps: PStep[]; tx?: Txt }>; onDone: (stage: number, log: { stage: number; pct: number }[]) => Promise<void>; onExit: () => void; api: ProgApi }) {
  const [go, setGo] = useState(false), [d, setD] = useState<{ stage: number; steps: PStep[]; tx?: Txt; n: number } | null>(null), [at, setAt] = useState(0), [fin, setFin] = useState(false), [err, setErr] = useState(''), R = useRef({ right: 0, log: [] as { stage: number; pct: number }[], n: 0 }), { B, err: bad } = useBank(useMemo(() => audio(d?.steps ?? []), [d]))
  const end = async (s: number) => { setD(null); setFin(true); setErr(''); try { await onDone(s, R.current.log) } catch (e) { setErr((e as Error).message) } }
  const load = async (s: number) => { setD(null); setErr(''); try { const x = await get(s); R.current.right = 0; setAt(0); setD({ ...x, n: ++R.current.n }); toTop() } catch (e) { setErr((e as Error).message) } }
  // حل المسائل للثالث: أربع درجات
  const top = g === 'm' && grade <= 3 ? 4 : 8
  // الإملاء من الرابع فما فوق: لا يبدأ من الحروف والمقاطع. ثلاث محطات: الشدّة واللام، ثم الهمزات، ثم إملاء نص
  const jump = g === 'd' && grade >= 4 ? [4, 6, 8] : null
  const hop = (s: number, ok: boolean) => { const i = jump!.indexOf(s); if (ok && i < 2) load(jump![i + 1]); else end(ok ? 8 : [4, 5, 7][i]) }
  // حل المسائل وفهم المقروء: غلطتان تكفيان للنزول درجة، وثلاثة نصوص على الأكثر
  const fast = g === 'm' || g === 'f'
  const next = () => { if (at + 1 < d!.steps.length && !(fast && at + 1 - R.current.right >= 2)) { setAt(at + 1); return } const r = R.current, s = d!.stage, pct = Math.round((r.right / d!.steps.length) * 100), ok = pct >= 75, was = (n: number) => r.log.some((y) => y.stage === n); r.log.push({ stage: s, pct }); if (jump) hop(s, ok); else if (g === 'f' && r.log.length >= 3) end(ok ? Math.min(top, s + 1) : Math.max(1, s - 1)); else if (ok) { if (s >= top || was(s + 1)) end(Math.min(top, s + 1)); else load(s + 1) } else if (s > 1 && !was(s - 1)) load(s - 1); else end(s) }
  const W = (x: ReactNode) => <Shell title="من أين نبدأ؟" onExit={onExit}>{x}</Shell>
  if (fin) return W(<div className="rp-c rp-end">{err ? <p className="rp-err">{err}</p> : <><h1>عرفنا من أين نبدأ</h1><p>درسك الأول جاهز في مهامك.</p></>}<Next on={onExit} t="إلى مهامي" /></div>)
  if (!go) return W(<div className="rp-c"><h1>{PNAME[g]}</h1><p className="rp-tip">أسئلة قصيرة حتى نعرف من أين نبدأ. ليس امتحانًا، ولا علامة عليه. وإذا لم تعرف فاختر ما تظنّه.</p><Next on={() => { setGo(true); load(jump ? 4 : g === 'm' ? Math.min(6, Math.max(2, grade - 1)) : g === 'f' ? (grade >= 7 ? 4 : 3) : g === 'g' ? (grade <= 4 ? 1 : grade === 5 ? 2 : 3) : Math.min(5, Math.max(1, grade))) }} t="ابدأ" /></div>)
  if (err || bad) return W(<div className="rp-c"><p className="rp-err">{err || bad}</p><Next on={onExit} t="رجوع" /></div>)
  if (!d || !B) return W(<div className="rp-c"><p>لحظة…</p></div>)
  return W(<StepView key={`${d.n}.${at}`} s={d.steps[at]} tx={d.tx} small={g === 'w' && d.stage === 1} say={B.say} api={api} once onDone={next} score={(ok) => { if (ok) R.current.right++ }} />)
}
