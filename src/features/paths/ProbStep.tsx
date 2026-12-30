/** «حل المسائل»: المعطيات ← المطلوب ← الرسم ← العملية ← الحل والوحدة ← التأكد. الخطوات تخفّ من درس إلى الذي بعده، ومن أخطأ وحده تعود إليه الخطوات على المسألة نفسها، ثم مسألة غيرها. (نفس الملف في المستودعين) */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { ProgApi } from './ProgPlay'
import { toTop } from './readText'
import './probtext.css'

export type Pic = ['parts' | 'comp' | 'groups', string, string, string]
interface Opt { o: string[]; why: string }
/** أول كل قائمة خيارات هو الصحيح، والشاشة تخلطها */
export interface Prob { t: string[]; q: number; miss?: Opt; pic?: Pic[]; first?: Opt; op?: Opt; calc: { l: string; e: string; a: number }[]; u: string[]; chk?: Opt; bad: [number, string][]; sol: string }
type Sub = { k: 'given' | 'asked' | 'miss' | 'first' | 'pic' | 'op' | 'chk' } | { k: 'calc'; i: number }
const NAME: Record<Sub['k'], string> = { given: 'المعطيات', asked: 'المطلوب', miss: 'هل تكفي؟', first: 'أولًا', pic: 'الرسم', op: 'العملية', calc: 'الحل', chk: 'التأكد' }
const WEAK: Record<Sub['k'], string> = { given: 'أخذ المعطيات من المسألة', asked: 'معرفة المطلوب', miss: 'المعلومة الناقصة', first: 'معرفة ما نحسبه أولًا', pic: 'رسم المسألة', op: 'اختيار العملية', calc: 'الحساب', chk: 'التأكد من الجواب' }
const ar = (n: number | string) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]), num = (s: string) => Number(s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))))
const mix = <T,>(a: T[]) => a.map((x) => ({ x, r: Math.random() })).sort((p, q) => p.r - q.r).map((y) => y.x)
const Go = ({ on, t = 'التالي', off }: { on: () => void; t?: string; off?: boolean }) => <button type="button" className="rp-go" disabled={off} onClick={on}>{t}</button>

/** رسم المسألة: كل وجزآن، أو مقارنة، أو مجموعات متساوية */
export function PicView({ p: [k, a, b, c] }: { p: Pic }) {
  const V = ({ x }: { x: string }) => <b className={x === '؟' ? 'ask' : ''}>{x}</b>
  if (k === 'parts') return <span className="pb-bar"><span className="all"><V x={c} /></span><span className="two"><i><V x={a} /></i><i><V x={b} /></i></span></span>
  if (k === 'comp') return <span className="pb-cmp"><span className="big"><V x={a} /></span><span className="low"><i><V x={b} /></i><em><V x={c} /></em></span></span>
  const n = num(a), m = Number.isFinite(n) ? Math.min(n, 6) : 4
  return <span className="pb-grp"><span className="all">الكل <V x={c} /></span><span className="row">{Array.from({ length: m }, (_, i) => <i key={i}><V x={b} /></i>)}{(!Number.isFinite(n) || n > 6) && <u>…</u>}</span><small>عدد المجموعات <V x={a} /></small></span>
}
/** نص المسألة: {يلزم} و<لا يلزم>. on ما اختاره، وtap ليضغط العدد أو الجملة */
function Text({ p, on, tap, line, hitQ, show }: { p: Prob; on?: Set<string>; tap?: (k: string) => void; line?: (i: number) => void; hitQ?: boolean; show?: boolean }) {
  return <div className="pb-t">{p.t.map((s, i) => { const x = s.split(/(\{[^}]*\}|<[^>]*>)/).filter(Boolean).map((z, j) => { const k = `${i}.${j}`, v = z.slice(1, -1); return z[0] !== '{' && z[0] !== '<' ? z : tap ? <button key={k} type="button" aria-pressed={!!on?.has(k)} onClick={() => tap(k)}>{v}</button> : <b key={k} className={show && z[0] === '{' ? 'need' : ''}>{v}</b> })
    return line ? <button key={i} type="button" className="line" onClick={() => line(i)}>{x}</button> : <span key={i} className={hitQ && i === p.q ? 'askd' : ''}>{x} </span> })}</div>
}
const keys = (p: Prob, need: boolean) => p.t.flatMap((s, i) => s.split(/(\{[^}]*\}|<[^>]*>)/).filter(Boolean).flatMap((z, j) => (z[0] === (need ? '{' : '<') ? [`${i}.${j}`] : [])))
/** لوحة أرقام في الصفحة حتى لا تغطي لوحة الجهاز المسألة */
function Pad({ v, set, onGo }: { v: string; set: (v: string) => void; onGo: () => void }) {
  const R = useRef({ v, set, onGo }); useEffect(() => { R.current = { v, set, onGo } })
  useEffect(() => { const f = (e: KeyboardEvent) => { const r = R.current; if (e.metaKey || e.ctrlKey || e.altKey) return; if (/^[0-9٠-٩]$/.test(e.key)) { e.preventDefault(); r.set((r.v + ar(e.key)).slice(0, 6)) } else if (e.key === 'Backspace') { e.preventDefault(); r.set(r.v.slice(0, -1)) } else if (e.key === 'Enter' && (e.target as HTMLElement)?.tagName !== 'BUTTON') { e.preventDefault(); r.onGo() } }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [])
  return <div className="pb-pad" dir="ltr" aria-label="لوحة الأرقام">{[...'١٢٣٤٥٦٧٨٩'].map((d) => <button key={d} type="button" onClick={() => set((v + d).slice(0, 6))}>{d}</button>)}<button type="button" className="w" disabled={!v} onClick={() => set(v.slice(0, -1))}>امسح</button><button type="button" onClick={() => set((v + '٠').slice(0, 6))}>٠</button></div>
}
/** مثال محلول: يظهر خطوة بعد خطوة */
export function Show({ p, onDone, tap }: { p: Prob; onDone: () => void; tap?: () => void }) {
  const [n, setN] = useState(0), end = useRef<HTMLDivElement>(null)
  const L: [string, ReactNode][] = [['ماذا عندي؟', 'لوّنتُ الأعداد التي نحتاج إليها.' + (keys(p, false).length ? ' وتركتُ عددًا لا يلزم السؤال.' : '')], ['ما المطلوب؟', p.t[p.q].replace(/[{}<>]/g, '')],
    ...(p.miss ? [['هل المعلومات تكفي؟', <>{p.miss.o[0] === 'المعلومات تكفي' ? 'نعم، تكفي.' : <>لا. ينقصنا: <b>{p.miss.o[0]}</b>.</>} {p.miss.why}</>] as [string, ReactNode]] : []), ...(p.first ? [['ماذا أحسب أولًا؟', <><b>{p.first.o[0]}</b>. {p.first.why}</>] as [string, ReactNode]] : []),
    ...(p.pic ? [['أرسم المسألة', <PicView p={p.pic[0]} />] as [string, ReactNode]] : []), ...(p.op ? [['أيّ عملية؟', p.op.o[0]] as [string, ReactNode]] : []),
    ...(p.calc.length ? [['أحسب', <>{p.calc.map((c) => <span key={c.e} className="pb-eq">{c.l && <small>{c.l}</small>}<bdi dir="rtl">{c.e} <b>{ar(c.a)}</b></bdi></span>)}<span>الجواب: <b>{ar(p.calc.at(-1)!.a)}</b>، والوحدة: <b>{p.u[0]}</b></span></>] as [string, ReactNode]] : []), ...(p.chk ? [['أتأكد', <><bdi dir="rtl" className="pb-eq"><b>{p.chk.o[0]}</b></bdi>{p.chk.why}</>] as [string, ReactNode]] : [])]
  const more = () => { tap?.(); if (n + 1 >= L.length) { onDone(); return } setN(n + 1); setTimeout(() => end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 40) }
  return <div className="rp-c"><p className="rp-do">شاهد كيف نحلّها، خطوة خطوة</p><Text p={p} show hitQ={n >= 1} /><ol className="pb-ex">{L.slice(0, n + 1).map(([t, x], i) => <li key={t}><i aria-hidden="true">{ar(i + 1)}</i><div><b>{t}</b><div>{x}</div></div></li>)}</ol><div ref={end} className="pb-end"><Go on={more} t={n + 1 >= L.length ? 'فهمت، دوري الآن' : 'الخطوة التالية'} /></div></div>
}

const subs = (p: Prob, m: number): Sub[] => [...(m === 0 ? [...(keys(p, true).length ? [{ k: 'given' as const }] : []), { k: 'asked' as const }] : []), ...(p.miss ? [{ k: 'miss' as const }] : []),
  ...(m < 2 ? [...(p.first ? [{ k: 'first' as const }] : []), ...(p.pic ? [{ k: 'pic' as const }] : []), ...(p.op ? [{ k: 'op' as const }] : []), ...p.calc.map((_, i) => ({ k: 'calc' as const, i }))] : p.calc.length ? [{ k: 'calc' as const, i: p.calc.length - 1 }] : []), ...(m === 0 && p.chk ? [{ k: 'chk' as const }] : [])]
interface Q { score: (ok: boolean, weak: string) => void; api: ProgApi; once?: boolean; onDone: () => void }
export function ProbStep({ items, modes, spare, score, api, once, onDone }: { items: Prob[]; modes: number[]; spare: Prob[] } & Q) {
  const [L, setL] = useState(() => items.map((p, i) => ({ p, m: modes[i] ?? 2, back: false }))), [S, setS] = useState(spare), [i, setI] = useState(0), [s, setS2] = useState(0), c = L[i], U = useMemo(() => subs(c.p, c.m), [c])
  const u = U[s], solo = c.m === 2
  const step = () => { if (s + 1 < U.length) { setS2(s + 1); return } if (i + 1 < L.length) { setI(i + 1); setS2(0); toTop() } else onDone() }
  /** أخطأ وحده: الخطوات كلها على المسألة نفسها، ثم مسألة غيرها وحده */
  const help = () => { const n = [...L]; n[i] = { p: c.p, m: 0, back: true }; if (S.length) { n.push({ p: S[0], m: 2, back: true }); setS(S.slice(1)) } setL(n); setS2(0); toTop() }
  const mark = (ok: boolean) => { if (!c.back) score(ok, WEAK[u.k]); if (once) onDone() }
  return <div className="rp-c pb">
    {!solo && <ol className="pb-rail" aria-label="خطوات الحل">{U.filter((x, k) => U.findIndex((y) => y.k === x.k) === k).map((x) => { const f = U.findIndex((y) => y.k === x.k), l = U.map((y) => y.k).lastIndexOf(x.k); return <li key={x.k} className={l < s ? 'on' : f <= s ? 'now' : ''} aria-current={f <= s && s <= l ? 'step' : undefined}>{l < s ? '✓ ' : ''}{NAME[x.k]}</li> })}</ol>}
    <Turn key={`${i}.${c.m}.${s}`} p={c.p} u={u} solo={solo} once={once} api={api} mark={mark} next={step} help={help} />
    {!once && <small>المسألة {ar(i + 1)} من {ar(L.length)}</small>}</div>
}
/** خطوة واحدة من مسألة */
function Turn({ p, u, solo, once, api, mark, next, help }: { p: Prob; u: Sub; solo: boolean; once?: boolean; api: ProgApi; mark: (ok: boolean) => void; next: () => void; help: () => void }) {
  const [on, setOn] = useState<Set<string>>(new Set()), [bad, setBad] = useState<string[]>([]), [ok, setOk] = useState(false), [say, setSay] = useState(''), [v, setV] = useState(''), [un, setUn] = useState(''), tried = useRef(false)
  const opt = u.k === 'miss' ? p.miss! : u.k === 'first' ? p.first! : u.k === 'op' ? p.op! : u.k === 'chk' ? p.chk! : null
  const O = useMemo(() => mix(opt?.o ?? []), [opt]), P = useMemo(() => mix(p.pic ?? []), [p]), US = useMemo(() => mix(p.u), [p]), first = (r: boolean) => { if (!tried.current) { tried.current = true; mark(r) } }
  const good = (t: string) => { first(true); api.ok?.(); setOk(true); setSay(t) }, no = (t: string) => { first(false); api.no?.(); setSay(t) }
  const out = (t: string, btn = 'التالي', fn = next) => <><div className={'rp-say ' + (ok ? 'ok' : 'no')} role="status">{t}</div><Go on={fn} t={btn} /></>
  if (u.k === 'given') {
    const N = keys(p, true), go = () => { const extra = [...on].some((k) => !N.includes(k)), less = N.some((k) => !on.has(k)); if (!extra && !less) good('هذه هي المعطيات التي نحتاج إليها.'); else no(extra ? 'فيما اخترته عدد لا يلزم السؤال. اقرأ السؤال مرة أخرى.' : 'بقي معطى نحتاج إليه.') }
    return <><p className="rp-do">اضغط على كل ما تحتاج إليه لتحلّ المسألة</p><Text p={p} on={on} tap={ok ? () => {} : (k) => { api.tap?.(); setSay(''); const n = new Set(on); if (n.has(k)) n.delete(k); else n.add(k); setOn(n) }} />{ok ? out(say) : <>{say && <div className="rp-say no" role="status">{say}</div>}<Go on={go} t="تحقّق" off={!on.size} /></>}</>
  }
  if (u.k === 'asked') return <><p className="rp-do">اضغط على الجملة التي فيها المطلوب</p><Text p={p} show hitQ={ok} line={ok ? undefined : (i) => (i === p.q ? good('هذا هو المطلوب.') : no('هذه جملة تعطينا معلومة. ابحث عن الجملة التي تسأل.'))} />{ok ? out(say) : say && <div className="rp-say no" role="status">{say}</div>}</>
  const head = (t: string) => <><Text p={p} show={!solo} hitQ={!solo} /><p className="rp-do">{t}</p></>
  if (u.k === 'pic') return <>{head('أيّ رسم يمثّل المسألة؟')}<div className="pb-pics">{P.map((x, i) => <button key={i} type="button" disabled={ok || bad.includes(String(i))} className={ok && x === p.pic![0] ? 'ok' : bad.includes(String(i)) ? 'no' : ''} onClick={() => { if (x === p.pic![0]) good('هذا الرسم يطابق المسألة.'); else { setBad([...bad, String(i)]); no('انظر أين وُضعت علامة السؤال، وأين وُضع كل عدد. ثم جرّب رسمًا آخر.') } }}><PicView p={x} /></button>)}</div>{ok ? out(say) : say && <div className="rp-say no" role="status">{say}</div>}</>
  if (opt) return <>{head(u.k === 'miss' ? 'هل المعلومات تكفي لنحلّ المسألة؟' : u.k === 'first' ? 'ماذا نحسب أولًا؟' : u.k === 'op' ? 'كيف نحلّها؟' : `الجواب ${ar(p.calc.at(-1)!.a)}. أيّ عملية تؤكد أنه صحيح؟`)}
    <div className={'rp-opts long' + (u.k === 'chk' ? ' pb-eqs' : '')}>{O.map((x) => <button key={x} type="button" disabled={ok || bad.includes(x)} className={ok && x === opt.o[0] ? 'ok' : bad.includes(x) ? 'no' : ''} onClick={() => { if (x === opt.o[0]) good(opt.why); else if (once) first(false); else { setBad([...bad, x]); no(u.k === 'chk' ? 'حسابها صحيح، لكنها لا ترجعنا إلى عدد من أعداد المسألة.' : u.k === 'first' ? 'هذا لا يوصلنا إلى المطلوب. جرّب غيره.' : u.k === 'miss' ? 'اقرأ السؤال: ماذا نحتاج حتى نجيب عنه؟' : 'ارجع إلى المسألة: هل نضمّ، أم نأخذ، أم عندنا مجموعات متساوية؟') } }}>{u.k === 'chk' ? <bdi dir="rtl">{x}</bdi> : x}</button>)}</div>
    {ok ? out(say) : say && <div className="rp-say no" role="status">{say}</div>}</>
  if (u.k !== 'calc') return null
  const c = p.calc[u.i], last = u.i === p.calc.length - 1, chips = last && p.u.length > 0
  const go = () => { if (!v || (chips && !un) || ok) return; const n = num(v)
    if (n === c.a && (!chips || un === p.u[0])) { good(last ? `الجواب: ${ar(c.a)}، والوحدة: ${p.u[0]}.` : 'صحيح. بقيت خطوة.'); return }
    if (once) { first(false); return }
    no(n === c.a ? `العدد صحيح، لكنّ الوحدة ليست «${un}». عن ماذا يسأل السؤال؟` : (last && p.bad.find((b) => b[0] === n)?.[1]) || 'الحساب ليس صحيحًا. أعده في دفترك.') }
  const wrong = !!say && !ok, solve = solo && wrong
  return <>{head(solo ? 'احسب في دفترك، ثم اكتب الجواب ووحدته' : c.l || 'احسب، ثم اختر الوحدة')}
    {!solo && <bdi dir="rtl" className="pb-eq big">{c.e}</bdi>}<div className={'rp-slot pb-slot' + (ok ? ' ok' : wrong ? ' no' : '')} aria-live="polite">{v || '…'}{chips && un ? <small>{un}</small> : null}</div>
    {ok ? <>{out(say)}{solo && <bdi dir="rtl" className="pb-sol">{p.sol}</bdi>}</> : solve ? out(say, 'أحلّها خطوة خطوة', help) : <>{say && <div className="rp-say no" role="status">{say}</div>}
      {chips && <div className="pb-u" role="group" aria-label="الوحدة">{US.map((x) => <button key={x} type="button" aria-pressed={un === x} onClick={() => { api.tap?.(); setUn(x); setSay('') }}>{x}</button>)}</div>}<Pad v={v} set={(y) => { setV(y); setSay('') }} onGo={go} /><Go on={go} t="تحقّق" off={!v || (chips && !un)} /></>}</>
}
