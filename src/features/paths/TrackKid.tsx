/** «المسارات» كما يراها الطالب: خط محطات مفتوحة كلها، وكل محطة بألوان صفحته وتفاعلها. وفي الأسفل شريط الطاقم وحده: مناسب، استبدال، تعديل، حذف، إضافة سؤال. لا يُحفظ شيء من الإجابات. */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { STAGES as MM, compute } from '../mental/stages'
import { call } from './GoalPlan'
import { ItemView, Passage, Tx } from './item'
import type { PItem } from './item'
import { PSTAGES, ProgPlay, progFn } from './ProgPlay'
import type { PLesson, Prog } from './ProgPlay'
import { ReadPlay } from './ReadPlay'
import type { RLesson } from './ReadPlay'
import { ReadJob } from './SpeedRead'
import { UNITS, unitAt } from './units'
import { MATH } from './MathAsk'
import { Arq, Demo, Hear, Steps, WORD, Where, dirOf } from './WordAsk'
import { Lab, hasLab, labName } from './Lab'
import { Route } from './Route'
import type { Stop, Theme } from './Route'
import { Board } from './Board'
import { Ask, Bar, Idea, Sol, Top, ready, theme, value } from './KidAsk'
import { SND } from './kidSound'
import { NewView, PART, QForm, VN, arn, qn, solT, split, useRevs } from './trackKit'
import type { Goal, Job, NewQ, Part, Pool, PoolQ, Rev, Revs, Try, Unit, Verdict } from './trackKit'
import './tracks.css'
import './lux.css'

const top = () => document.querySelector('.kidv')?.scrollTo(0, 0)
const Pic = ({ d }: { d: string }) => <svg className="ic" viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>
const ICON = { lab: 'M9 3h6M10 3v6L5 19a1.5 1.5 0 0 0 1.4 2h11.200A1.5 1.5 0 0 0 19 19L14 9V3M8 14h8', book: 'M4 19V5a2 2 0 0 1 2-2h13v14H6a2 2 0 0 0 0 4h13', rec: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6', story: 'M4 20l1-4L16.5 4.500a2.1 2.1 0 0 1 3 3L8 19l-4 1z', quiz: 'M13 2 5 14h6l-1 8 8-12h-6z' }
const JN = { book: 'على الدفتر', rec: 'تسجيل صوتي', story: 'أكتب بكلماتي' }

/** شاشة الطالب ملء الشاشة، وتحتها شريط الطاقم */
function Kid({ cls, bar, node, at, children }: { cls: string; bar?: ReactNode; node?: ReactNode; /** أين كان في الصفحة */ at?: { current: number }; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), b = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => { box.current!.scrollTo(0, at?.current ?? 0); const h = document.documentElement, o = h.style.overflow; h.style.overflow = 'hidden'; return () => { h.style.overflow = o } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { const el = b.current; if (!el) return; const r = new ResizeObserver(() => box.current?.style.setProperty('--tb', `${el.offsetHeight}px`)); r.observe(el); return () => r.disconnect() }, [])
  return createPortal(<div className="kidv" ref={box} dir="rtl" onScroll={(e) => { if (at) at.current = e.currentTarget.scrollTop }}><div className="lux"><div className={cls}>{children}</div></div><div ref={b} className="tkb-w">{bar && <section className="tkb" aria-label="رأيك">{bar}</section>}</div>{node}</div>, document.body)
}

interface Sec { id: string | number; title: string; note: string; stops: Stop[] }
/** خط المحطات: كل درس بمحطاته، وفوقه أزرار تنقل بين الدروس */
function MapPage({ th, back, onBack, name, title, secs, at, node, load, err }: { th: Theme; back: string; onBack: () => void; name: string; title: string; secs: Sec[]; at: { current: number }; node: ReactNode; load?: boolean; err?: string }) {
  const jump = (i: number) => { SND.tap(); document.getElementById(`tks${i}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }
  return <Kid cls={`pa pt-dark th-${th}`} at={at} node={node}><header className="pa-top"><button type="button" onClick={onBack}>→ {back}</button><b>{name}</b></header>
    <main className="pa-narrow"><div className="pa-head"><small>هكذا يراها الطالب، وكل المحطات مفتوحة لك</small><h1 dir="auto">{title}</h1></div>
      {err ? <p className="pa-err">{err}</p> : load ? <div className="pa-load" /> : <>
        {secs.length > 1 && <nav className="tk-jump" aria-label="الدروس">{secs.map((s, i) => <button key={s.id} type="button" onClick={() => jump(i)}>{!/^(الدرجة|المستوى) /.test(s.title) && <i>{num(i + 1)}</i>}<span dir="auto">{s.title}</span></button>)}</nav>}
        {secs.map((s, i) => <section key={s.id} id={`tks${i}`} className="tk-sec"><h2 dir="auto">{s.title}</h2><p>{s.note}</p><Route stops={s.stops} theme={th} /></section>)}</>}</main></Kid>
}

type At = { k: 'lab' | 'quiz'; s: number } | { k: 'goal' | 'job'; id: string }
/** وحدة من الكتاب: المختبر، ثم الأهداف، ثم الدفتر والصوت، ثم كويز الدرس */
export function UnitTrack({ u, grade, onBack }: { u: Unit; grade: string; onBack: () => void }) {
  const R = useRevs(u.track), [goals, setGoals] = useState<Goal[] | null>(null), [jobs, setJobs] = useState<Job[]>([]), [err, setErr] = useState(''), [at, setAt] = useState<At | null>(null), pos = useRef(0), un = UNITS.find((x) => x.id === u.id)!
  useEffect(() => { Promise.all(un.parts.map((p) => call<{ goals: Goal[] }>({ action: 't_pool' }, p))).then((l) => setGoals(l.flatMap((x) => x.goals).filter((g, i, a) => a.findIndex((y) => y.id === g.id) === i))).catch((e) => setErr(e.message)); call<{ jobs: Job[] }>({ action: 't_jobs', unit: u.id }, 'd').then((x) => setJobs(x.jobs)).catch(() => {}) }, [u.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const all = goals ?? [], open = (x: At) => () => { SND.tap(); setAt(x) }, back = () => { SND.tap(); setAt(null) }
  if (at?.k === 'goal') { const i = all.findIndex((x) => x.id === at.id), n = all[i + 1]; return <GoalTrack key={at.id} g={all[i]} R={R} onBack={back} next={n ? () => setAt({ k: 'goal', id: n.id }) : undefined} /> }
  if (at?.k === 'job') { const j = jobs.find((x) => x.id === at.id)!; return <JobTrack key={j.id} j={j} R={R} onBack={back} /> }
  if (at?.k === 'lab') return <Kid cls={theme(String(at.s))}><Top onBack={back}><b>المختبر</b></Top><main className="pa-play"><Lab station={at.s} sound={(k) => k === 'end' ? SND.win() : SND.ok()} doneLabel="إلى المحطات" onDone={back} /></main></Kid>
  if (at?.k === 'quiz') return <QuizTrack s={at.s} title={u.stations!.find((x) => x.id === at.s)!.title} goals={all.filter((x) => x.s === at.s && !x.star)} R={R} onBack={back} />
  const own = (id: string) => R.r.filter((r) => r.goal === id && r.status !== 'undo'), sub = (id: string, item: string) => { const l = own(id), f = l.filter((r) => r.verdict !== 'ok').length, ok = l.some((r) => r.item === item && r.verdict === 'ok'); return { ok, t: [ok && (item === 'goal' ? 'اعتُمد' : 'مناسب'), f && (f === 1 ? 'عليها ملاحظة' : `عليها ${num(f)} ملاحظات`)].filter(Boolean).join('، ') } }
  const secs = (u.stations ?? []).map((s): Sec => { const l = all.filter((x) => x.s === s.id), J = jobs.filter((x) => x.s === s.id); let n = 0
    const stop = (g: Goal): Stop => { const z = sub(g.id, 'goal'); return { key: g.id, label: g.skill, sub: <small>{[g.star && 'للمتميّز', z.t].filter(Boolean).join('، ')}</small>, mark: z.ok ? '✓' : g.star ? '★' : num(++n), state: z.ok ? 'done' : 'open', onClick: open({ k: 'goal', id: g.id }) } }
    const stops: Stop[] = [...(hasLab(s.id) ? [{ key: 'lab', label: labName(s.id), sub: <small>المختبر</small>, mark: <Pic d={ICON.lab} />, state: 'open' as const, onClick: open({ k: 'lab', s: s.id }) }] : []), ...l.filter((g) => !g.star).map(stop),
      ...J.map((j): Stop => { const z = sub(j.id, 'job'); return { key: j.id, label: j.skill ?? j.t, sub: <small>{[JN[j.k], z.t].filter(Boolean).join('، ')}</small>, mark: z.ok ? '✓' : <Pic d={ICON[j.k]} />, state: z.ok ? 'done' : 'open', onClick: open({ k: 'job', id: j.id }) } }), ...l.filter((g) => g.star).map(stop),
      ...(l.length ? [{ key: 'quiz', label: 'كويز الدرس', sub: null, mark: <Pic d={ICON.quiz} />, state: 'open' as const, onClick: open({ k: 'quiz', s: s.id }) }] : [])]
    return { id: s.id, title: s.title, note: `${num(stops.length)} ${stops.length <= 10 ? 'محطات' : 'محطة'}`, stops } })
  return <MapPage key="map" th={un.th} back="المسارات" onBack={onBack} name={`${u.subject}، ${grade}`} title={u.title} secs={secs} at={pos} node={R.toast.node} load={!goals} err={err} />
}

/** رأي في شيء كامل (مثال، دفتر، درس): مناسب أو ملاحظة */
function SayBar({ R, goal, item, t, idea = null, ask, children }: { R: Revs; goal: string; item: string; t: string; idea?: number | null; ask: string; children?: ReactNode }) {
  const m = R.r.find((r) => r.mine && r.goal === goal && r.item === item), [w, setW] = useState(false), [note, setNote] = useState('')
  return <>{children}<b className="tkb-q">{ask}</b><div className="tkb-b two"><button type="button" className="v-ok" aria-pressed={m?.verdict === 'ok'} disabled={R.busy} onClick={() => R.save(goal, idea, item, m?.verdict === 'ok' ? 'none' : 'ok', { q: { t } })}>✓ مناسب</button><button type="button" className="v-swap" aria-pressed={m?.verdict === 'note'} disabled={R.busy} onClick={() => { setNote(m?.note ?? ''); setW(!w) }}>⚑ ملاحظة</button></div>
    {m?.note && !w && <p className="tkb-n">{m.note}</p>}{m?.reply && <p className="tkb-n">رد الإدارة: {m.reply}</p>}
    {w && <form onSubmit={(e) => { e.preventDefault(); R.save(goal, idea, item, 'note', { note, q: { t } }).then((ok) => ok && setW(false)) }}><textarea className="input" rows={2} maxLength={500} required value={note} onChange={(e) => setNote(e.target.value)} aria-label="الملاحظة" placeholder="ماذا نغيّر؟" /><button className="btn btn-primary btn-sm" disabled={R.busy}>حفظ الملاحظة</button></form>}</>
}

type Step = { k: 'in' } | { k: 'how'; idea: number } | { k: 'q'; idea: number; x: PoolQ; n: number } | { k: 'own'; r: Rev } | { k: 'end' }
/** الهدف كما يفتحه الطالب: تعريف المهارة، ثم مثال كل فكرة قبل أول سؤال منها، ثم الأسئلة، ثم النهاية */
function GoalTrack({ g, R, onBack, next }: { g: Goal; R: Revs; onBack: () => void; next?: () => void }) {
  const [p, setP] = useState<Pool | null>(null), [err, setErr] = useState(''), [i, setI] = useState(0), [part, setPart] = useState<Part>('kid'), strip = useRef<HTMLElement>(null)
  useEffect(() => { call<Pool>({ action: 't_pool', goal: g.id }, g.id).then(setP).catch((e) => setErr(e.message)) }, [g.id])
  const mine = R.r.filter((r) => r.goal === g.id), own = mine.filter((r) => r.verdict === 'add' && r.status !== 'undo')
  const S = useMemo(() => (p ? split(p, g.star) : null), [p, g.star])
  const L = useMemo<Step[]>(() => { if (!p || !S) return []; let at = -1; return [...(part === 'kid' ? [{ k: 'in' as const }] : []), ...S[part].flatMap(({ idea, x }, k): Step[] => { const h = part === 'kid' && idea !== at && !!p.ideas[idea].how; at = idea; return [...(h ? [{ k: 'how' as const, idea }] : []), { k: 'q', idea, x, n: k + 1 }] }), ...(part === 'alt' ? own.map((r) => ({ k: 'own' as const, r })) : []), { k: 'end' }] }, [p, S, part, own.length]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { strip.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }) }, [i, part, p])
  const cls = theme(g.id)
  if (!p || !S) return <Kid cls={cls}><Top onBack={onBack} /><main className="pa-play">{err ? <p className="pa-err">{err}</p> : <div className="pa-load" />}</main></Kid>
  const s = L[Math.min(i, L.length - 1)], go = (k: number) => { setI(k); top() }, fwd = () => { SND.tap(); go(i + 1) }, open = (x: Part) => { setPart(x); setI(0); top() }
  const of = (x: Step): Verdict | undefined => x.k === 'q' ? mine.find((r) => r.item === x.x.key && r.status !== 'undo')?.verdict : x.k === 'how' ? mine.find((r) => r.item === `how${x.idea}`)?.verdict : x.k === 'own' ? 'add' : x.k === 'end' && mine.some((r) => r.item === 'goal') ? 'ok' : undefined
  const total = S[part].length, seen = L.filter((x) => x.k === 'q' && of(x)).length, approved = mine.some((r) => r.mine && r.item === 'goal'), size = (x: Part) => S[x].length + (x === 'alt' ? own.length : 0), more = (['kid', 'top', 'alt'] as Part[]).filter((x) => x !== part && (x === 'kid' || size(x)))
  const nav = <nav ref={strip} className="tkb-s" aria-label={PART[part].t}><b>{PART[part].t}</b>{L.map((x, k) => { const v = of(x), t = x.k === 'in' ? 'البداية' : x.k === 'how' ? 'مثال' : x.k === 'q' ? num(x.n) : x.k === 'own' ? '+' : 'النهاية'; return <button key={k} type="button" aria-current={k === i ? 'step' : undefined} className={v ? `v-${v}` : ''} aria-label={`${x.k === 'q' ? `سؤال ${t}` : x.k === 'own' ? 'سؤال مضاف' : t}${v ? `، ${VN[v]}` : ''}`} onClick={() => go(k)}>{t}</button> })}{more.map((x) => <button key={x} type="button" className="more" onClick={() => open(x)}>{PART[x].t} ({num(size(x))})</button>)}</nav>
  const bar = <Bar n={Math.max(1, size(part))} i={s.k === 'q' ? s.n - 1 : s.k === 'how' ? L.slice(0, i).filter((x) => x.k === 'q').length : s.k === 'own' ? i : 0} />, k = `${part}${i}`
  if (s.k === 'q') return <Question key={k} g={g} p={p} idea={s.idea} x={s.x} R={R} nav={nav} head={<Top onBack={onBack}>{bar}</Top>} first={part === 'kid' && L[i - 1]?.k === 'how'} onNext={fwd} />
  if (s.k === 'how') return <Kid key={k} cls={cls} node={R.toast.node} bar={<SayBar R={R} goal={g.id} item={`how${s.idea}`} idea={s.idea} t={p.ideas[s.idea].how![0]} ask="هل المثال واضح ومناسب؟">{nav}</SayBar>}><Top onBack={onBack}>{bar}</Top><main className="pa-play"><Idea at={[s.idea, p.ideas.length, p.ideas[s.idea].n]} /><Demo how={p.ideas[s.idea].how!} tap={SND.tap} onGo={fwd} /></main></Kid>
  if (s.k === 'own') return <OwnQ key={k} r={s.r} en={p.en} cls={cls} head={<Top onBack={onBack}>{bar}</Top>} onNext={fwd} node={R.toast.node} bar={<>{nav}<b className="tkb-q">سؤال أضافه الطاقم ({s.r.name})</b>{s.r.mine && <button type="button" className="btn btn-ghost btn-sm" disabled={R.busy} onClick={() => R.save(g.id, s.r.idea, s.r.item, 'none', {}, 'حُذف السؤال')}>حذف هذا السؤال</button>}</>} />
  if (s.k === 'in') return <Kid key={k} cls={cls} node={R.toast.node} bar={<>{nav}<p className="tkb-t">{g.star ? `هدف إضافي، يُفتح للمتميّز وحده بعد إتقان الدرس: ${qn(size('kid'))}.` : PART.kid.say(size('kid'))}</p></>}><Top onBack={onBack}><b>{g.star ? 'مهارة مميزة ★' : 'مهارة جديدة'}</b></Top><main className="pa-play"><h1>{p.skill}</h1>
    <div className="pt-fig"><p className="pt-body"><Tx t={p.body} /></p><ul className="pt-ex">{p.ex.map((x) => <li key={x}><bdi><Tx t={x} /></bdi></li>)}</ul></div>
    {p.passage && (g.id.endsWith('.1') ? <><p className="pa-note">اقرأ النص أولًا. ويمكنك أن تفتحه مرة أخرى مع كل سؤال.</p><article className="pa-read" dir={p.en ? 'ltr' : 'rtl'}><h2>{p.passage.title}</h2>{p.passage.text.split('\n').map((x) => <p key={x}>{x}</p>)}</article></> : <Passage p={p.passage} en={p.en} />)}
    <div className="pa-row"><button type="button" className="pa-btn" onClick={fwd}>فهمت، ابدأ</button></div></main></Kid>
  return <Kid key={k} cls={cls} node={R.toast.node} bar={<>{nav}<p className="tkb-t">{seen < total ? `أُعطي الرأي في ${num(seen)} من ${num(total)}، وما بقي يظل كما هو.` : 'أُعطي الرأي في الأسئلة كلها.'}</p>{approved ? <div className="tkb-b two"><button type="button" className="v-ok" aria-pressed="true" disabled={R.busy} onClick={() => R.save(g.id, null, 'goal', 'none', {}, 'أُلغي الاعتماد')}>✓ الهدف معتمد (إلغاء)</button></div> : <button type="button" className="btn btn-primary" disabled={R.busy} onClick={() => R.save(g.id, null, 'goal', 'ok', {}, 'اعتُمد الهدف')}>أعتمد هذا الهدف</button>}</>}>
    <main className="pa-play pa-res"><h1>{part === 'kid' ? 'أحسنت! أتقنتها من أول مرة ✓' : 'انتهى هذا القسم'}</h1><p className="sk-name">{p.skill}</p>{part !== 'kid' && <p>{PART[part].say(size(part))}</p>}
      <div className="pa-row">{next && <button type="button" className="pa-btn" onClick={() => { SND.tap(); next() }}>المحطة التالية</button>}<button type="button" className={next ? 'pa-btn g' : 'pa-btn'} onClick={onBack}>إلى المحطات</button></div></main></Kid>
}

/** السؤال كما عند الطالب، بتصحيحه وشرحه. quiz: بلا كشف للإجابات */
function Question({ g, p, idea, x, R, nav, head, first, quiz, last, onNext }: { g: Goal; p: Pool; idea: number; x: PoolQ; R: Revs; nav?: ReactNode; head: ReactNode; first?: boolean; quiz?: boolean; last?: boolean; onNext: () => void }) {
  const q = x.q, d = p.ideas[idea], dir = p.en ? 'ltr' : 'rtl', [v, setV] = useState<unknown>(), [text, setText] = useState(''), [t, setT] = useState<Try | null>(null), [seen, setSeen] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const run = async (show: boolean) => { setBusy(true); setErr(''); try {
    const val = show ? null : value(q, v, text), r = await call<Try>({ action: 't_try', goal: g.id, idea, key: x.key, value: val, show }, g.id)
    if (show) { if (q.kind === 'num' || q.kind === 'text') setText(arn(String(r.solution))); else if (q.kind === 'set') { setV(r.solution); setText('') } else setV(q.kind === 'shade' ? Array.from({ length: r.solution as number }, (_, k) => k) : [...WORD, ...MATH, 'steps'].includes(q.kind) ? undefined : r.solution) } else { if (q.kind === 'set') { setV(val); setText('') } if (r.ok) SND.ok(); else SND.no() }
    setSeen(show); setT(r); setTimeout(() => document.querySelector('.kidv .pt-fb')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60)
  } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } }
  const again = () => { SND.tap(); setT(null); setSeen(false); setV(undefined); setText('') }, h = t && solT(q, t)
  return <Kid cls={theme(g.id)} node={R.toast.node} bar={<>{nav}<Judge g={g} p={p} idea={idea} x={x} R={R} right={t?.right ?? null} onOk={onNext} onShow={t ? undefined : () => run(true)} busy={busy} /></>}>{head}<main className="pa-play">
    {!quiz && <Idea at={[idea, p.ideas.length, d.n]} />}{p.passage && <Passage p={p.passage} en={p.en} />}
    <h1 className="sk-q" dir={dir}><Tx t={q.q} /></h1><Hear t={q.hear} />{!t && (!quiz || q.arqOpen) && <Arq t={q.arq} open={q.arqOpen} />}
    <div dir={dir}><Ask en={p.en} q={q} v={v} set={setV} text={text} setText={setText} ver={t ? { ok: t.ok, solution: t.solution ?? (t.ok ? v : undefined) } : null} /></div>
    {t && <div className={'pt-fb' + (t.ok ? '' : ' no')} aria-live="polite"><b>{seen ? 'الجواب' : t.ok ? 'إجابة صحيحة' : 'انظر أين الخطأ'}</b>
      {seen ? <>{h && <p dir="auto"><b><Tx t={h} /></b></p>}{t.why && <p><Tx t={t.why} /></p>}</> : !t.ok && <><p><Tx t={t.why} /></p>{t.more && <p>{/[؀-ۿ]/.test(t.more) ? <Tx t={t.more} /> : <bdi><Tx t={t.more} /></bdi>}</p>}<Sol q={q} s={t.solution} />{q.kind !== 'mark' && <Where text={p.passage?.text} hints={[t.why, t.more, q.q]} />}</>}</div>}
    {err && <p className="pa-err">{err}</p>}
    <div className="pa-row">{t ? <><button type="button" className="pa-btn" onClick={onNext}>التالي</button><button type="button" className="pa-btn g" onClick={again}>أعد المحاولة</button></> : quiz ? <button type="button" className="pa-btn" disabled={!ready(q, v, text)} onClick={onNext}>{last ? 'سلّم الكويز' : 'التالي'}</button> : <button type="button" className="pa-btn" disabled={busy || !ready(q, v, text)} onClick={() => run(false)}>تأكيد</button>}</div>
    {unitAt(parseInt(g.id)).th === 'math' && <Board />}
    {!t && !quiz && <Steps h={{ body: p.body, ex: p.ex, how: d.how ?? null }} open={!!d.how && !!first} />}</main></Kid>
}
/** رأي الطاقم في السؤال: أثره على الطلاب فوري */
function Judge({ g, p, idea, x, R, right, onOk, onShow, busy }: { g: Goal; p: Pool; idea: number; x: PoolQ; R: Revs; right: string | null; onOk: () => void; onShow?: () => void; busy: boolean }) {
  const q = x.q, d = p.ideas[idea], [f, setF] = useState<'swap' | 'edit' | 'off' | 'add' | null>(null), [note, setNote] = useState(''), all = R.r.filter((r) => r.goal === g.id && r.item === x.key), m = all.find((r) => r.mine), others = all.filter((r) => !r.mine)
  const put = async (y: Verdict | 'none', o: { note?: string; new_q?: NewQ } = {}, ok?: string) => { if (await R.save(g.id, idea, x.key, y, { ...o, q: { t: q.q } }, ok)) { setF(null); if (y === 'ok') onOk() } }
  const pick = (y: typeof f) => { setNote(m?.note ?? ''); setF(f === y ? null : y) }
  return <><div className="tkb-b"><button type="button" className="v-ok" aria-pressed={m?.verdict === 'ok'} disabled={R.busy} onClick={() => put(m?.verdict === 'ok' ? 'none' : 'ok')}>✓ مناسب</button><button type="button" className="v-swap" aria-pressed={m?.verdict === 'swap'} aria-expanded={f === 'swap'} disabled={R.busy} onClick={() => pick('swap')}>⇄ استبدال</button><button type="button" className="v-edit" aria-pressed={m?.verdict === 'edit'} aria-expanded={f === 'edit'} disabled={R.busy} onClick={() => pick('edit')}>✎ تعديل</button><button type="button" className="v-off" aria-pressed={m?.verdict === 'off'} aria-expanded={f === 'off'} disabled={R.busy} onClick={() => pick('off')}>✕ حذف</button></div>
    <div className="tkb-l">{onShow && <button type="button" disabled={busy} onClick={onShow}>أظهر الجواب</button>}<button type="button" aria-expanded={f === 'add'} onClick={() => pick('add')}>+ إضافة سؤال</button></div>
    {f && f !== 'add' && !d.all && <p className="tkb-t">هذا نموذج: أعداده أو كلماته تتغيّر في كل مرة. الرأي يشمل النوع كله، فاكتب المطلوب تغييره.</p>}
    {(f === 'swap' || f === 'off') && <form onSubmit={(e) => { e.preventDefault(); put(f, { note }, f === 'off' ? 'لن يظهر هذا السؤال للطلاب' : 'سُجّل، ويأتي مكانه سؤال بديل للطلاب') }}><textarea className="input" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} aria-label="السبب" placeholder={f === 'off' ? `سبب الحذف${d.all ? ' (اختياري)' : ''}` : `ما المقترح مكانه؟${d.all ? ' (اختياري)' : ''}`} /><button className="btn btn-primary btn-sm" disabled={R.busy || (!d.all && !note.trim())}>{f === 'off' ? 'تأكيد الحذف' : 'تأكيد الاستبدال'}</button></form>}
    {f === 'edit' && <QForm busy={R.busy} en={p.en} from={m?.new_q ?? { k: q.kind === 'tf' ? 'tf' : q.kind === 'text' ? 'text' : 'choice', q: q.q, o: q.options ? [...q.options.filter((y) => y.t === right), ...q.options.filter((y) => y.t !== right)].map((y) => y.t) : undefined }} sure={q.kind === 'choice' && !right && !m?.new_q} onSave={(n, nt) => put('edit', { new_q: n, note: nt }, 'حُفظ التعديل، ويظهر للطلاب بدل القديم')} />}
    {f === 'add' && <Add p={p} idea={idea} R={R} g={g} onDone={() => setF(null)} />}
    {m && m.verdict !== 'ok' && !f && <div className="tkb-m"><b>{VN[m.verdict]}{m.status === 'done' ? '، عولج' : m.status === 'undo' ? '، لم تعتمده الإدارة' : ''}</b>{m.note && <p>{m.note}</p>}{m.new_q && <NewView q={m.new_q} />}{m.reply && <p>رد الإدارة: {m.reply}</p>}<button type="button" className="btn btn-ghost btn-sm" disabled={R.busy} onClick={() => put('none', {}, 'أُلغي هذا الرأي')}>إلغاء هذا الرأي</button></div>}
    {!f && others.map((r) => <p key={r.id} className="tkb-n">{r.name}: {VN[r.verdict]}{r.note ? `، ${r.note}` : ''}</p>)}</>
}
function Add({ p, idea, R, g, onDone }: { p: Pool; idea: number; R: Revs; g: Goal; onDone: () => void }) {
  const [at, setAt] = useState(idea)
  return <><label className="trv-f">على أي فكرة؟<select className="input" value={at} onChange={(e) => setAt(Number(e.target.value))}>{p.ideas.map((d, k) => <option key={k} value={k}>{d.n}</option>)}</select></label><QForm busy={R.busy} en={p.en} onSave={async (q, note) => { if (await R.save(g.id, at, `new:${crypto.randomUUID()}`, 'add', { new_q: q, note }, 'أُضيف السؤال إلى الأسئلة البديلة، ويظهر للطلاب')) onDone() }} /></>
}
/** سؤال كتبته معلمة، بشكله عند الطالب */
function OwnQ({ r, en, cls, head, bar, node, onNext }: { r: Rev; en: boolean; cls: string; head: ReactNode; bar: ReactNode; node: ReactNode; onNext: () => void }) {
  const n = r.new_q!, [v, setV] = useState<unknown>(), [text, setText] = useState(''), [t, setT] = useState<boolean | null>(null), dir = en ? 'ltr' : 'rtl'
  const [q] = useState<PItem>(() => ({ id: 0, kind: n.k, q: n.q, ...(n.k === 'choice' ? { options: n.o!.map((x, i) => ({ i, t: x })).sort(() => Math.random() - 0.5) } : {}) })), sol = n.k === 'choice' ? 0 : n.a, flat = (x: unknown) => String(x ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
  const go = () => { const ok = n.k === 'text' ? flat(text) === flat(n.a) : v === (n.k === 'tf' ? n.a !== false : 0); if (ok) SND.ok(); else SND.no(); setT(ok) }
  return <Kid cls={cls} bar={bar} node={node}>{head}<main className="pa-play"><h1 className="sk-q" dir={dirOf(n.q)}><Tx t={n.q} /></h1><div dir={dir}>{n.k === 'text' ? <Ask en={en} q={q} v={v} set={setV} text={text} setText={setText} ver={t === null ? null : { ok: t }} /> : <ItemView en={en} q={q} v={v} set={(x) => { SND.tap(); setV(x) }} verdict={t === null ? null : { ok: t, solution: sol }} />}</div>
    {t !== null && <div className={'pt-fb' + (t ? '' : ' no')}><b>{t ? 'إجابة صحيحة' : 'انظر أين الخطأ'}</b>{!t && n.e && <p>{n.e}</p>}{!t && n.k === 'text' && <p>الجواب: <b dir="auto">{String(n.a)}</b></p>}</div>}
    <div className="pa-row">{t === null ? <button type="button" className="pa-btn" disabled={n.k === 'text' ? !text.trim() : v === undefined} onClick={go}>تأكيد</button> : <button type="button" className="pa-btn" onClick={onNext}>التالي</button>}</div></main></Kid>
}

/** نموذج من كويز الدرس: ٣ أسئلة من كل هدف، تختلف من طالب إلى آخر */
function QuizTrack({ s, title, goals, R, onBack }: { s: number; title: string; goals: Goal[]; R: Revs; onBack: () => void }) {
  const [l, setL] = useState<{ g: Goal; p: Pool; idea: number; x: PoolQ }[] | null>(null), [i, setI] = useState(0), [err, setErr] = useState('')
  useEffect(() => { Promise.all(goals.map((g) => call<Pool>({ action: 't_pool', goal: g.id }, g.id))).then((P) => { const used = new Set<PoolQ>(), out: NonNullable<typeof l> = []
    for (let k = 0; k < 3; k++) P.forEach((p, n) => { const a = k % p.ideas.length, free = p.ideas[a].qs.filter((x) => !used.has(x)), x = free.find((y) => y.at === undefined && y.form < 2) ?? free.find((y) => y.at === undefined) ?? free[0]; if (x) { used.add(x); out.push({ g: goals[n], p, idea: a, x }) } })
    setL(out) }).catch((e) => setErr(e.message)) }, [s]) // eslint-disable-line react-hooks/exhaustive-deps
  const c = l?.[i], cls = theme(String(s))
  if (l && !c) return <Kid key="end" cls={cls}><main className="pa-play pa-res"><h1>أنهيت كويز «{title}»</h1><div className="sk-box"><p>مهارات أثبتّها:</p><ul className="ok">{goals.map((g) => <li key={g.id}>{g.skill}</li>)}</ul></div><div className="pa-row"><button type="button" className="pa-btn" onClick={onBack}>إلى المحطات</button></div></main></Kid>
  if (!c) return <Kid key="load" cls={cls}><Top onBack={onBack} /><main className="pa-play">{err ? <p className="pa-err">{err}</p> : <div className="pa-load" />}</main></Kid>
  return <Question key={i} g={c.g} p={c.p} idea={c.idea} x={c.x} R={R} quiz last={i === l!.length - 1} head={<Top onBack={onBack}><Bar n={l!.length} i={i} /></Top>} onNext={() => { SND.tap(); setI(i + 1) }} nav={<p className="tkb-t">نموذج من الكويز: {num(3)} أسئلة من كل هدف، تختلف من طالب إلى آخر، ولا يرى الطالب التصحيح أثناءه.</p>} />
}

/** مهمة دفتر أو صوت أو كتابة، كما يفتحها الطالب. لا يُرسل شيء */
function JobTrack({ j, R, onBack }: { j: Job; R: Revs; onBack: () => void }) {
  const [plain, setPlain] = useState(false), [n, setN] = useState(0), [done, setDone] = useState(false), h = j.skill ?? j.t, end = () => { SND.win(); setDone(true); top() }
  const bar = <SayBar R={R} goal={j.id} item="job" t={j.t} ask="هل هذه المهمة مناسبة؟">{!!j.sol.length && <p className="tkb-t"><b>الجواب:</b> {j.sol.map((z) => <span key={z} style={{ display: 'block' }}><bdi><Tx t={z} /></bdi></span>)}</p>}</SayBar>
  if (done) return <Kid key="end" cls={theme(j.id)} bar={bar} node={R.toast.node}><main className="pa-play pa-res"><h1>{j.k === 'book' ? 'أحسنت، سُجّل أنك أنجزته' : j.k === 'story' ? 'وصلت كتابتك إلى معلمتك' : 'وصل تسجيلك إلى معلمتك'}</h1><p className="sk-name">{h}</p><p>(تجربة: لم يُرسل شيء)</p><div className="pa-row"><button type="button" className="pa-btn" onClick={onBack}>إلى المحطات</button></div></main></Kid>
  const read = j.k === 'rec' && !!j.text && !plain
  return <Kid key={read ? 'read' : 'job'} cls={theme(j.id)} bar={bar} node={R.toast.node}><Top onBack={onBack}><b>{JN[j.k]}</b></Top><main className="pa-play">
    {read ? <ReadJob text={j.text!} en={j.en} title={h} note={null} onWin={SND.win} onPlain={() => setPlain(true)} onSend={async () => end()} /> : <><h1>{h}</h1>
      <ol className="sk-do">{j.steps.map((x, i) => <li key={x}><i aria-hidden="true">{num(i + 1)}</i><span dir="auto"><Tx t={x} /></span></li>)}</ol>
      {j.ask && <article className="pa-read" dir={j.en ? 'ltr' : 'rtl'}>{j.ask.map((x) => <p key={x}>{x.split('\n').map((y) => <span key={y} dir={dirOf(y)} style={{ display: 'block' }}>{y}</span>)}</p>)}</article>}
      {j.text && <article className="pa-read" dir={j.en ? 'ltr' : 'rtl'}>{j.text.split('\n').map((x) => <p key={x}>{x}</p>)}</article>}
      <div className="pa-row"><button type="button" className="pa-btn" onClick={() => { if (n) end(); else { SND.tap(); setN(1) } }}>{n ? 'انتهيت' : j.k === 'book' ? 'ابدأ الآن' : j.k === 'rec' ? 'ابدأ التسجيل' : 'هيا نبدأ'}</button></div></>}</main></Kid>
}

interface Brief { id: string; stage: number; title: string; lv?: string; ready?: boolean }
/** الحساب الذهني وبرامج القراءة والكتابة والإملاء والقواعد: محطات مفتوحة، والرأي على الدرس */
export function ExtraTrack({ t, name, onBack }: { t: string; name: string; onBack: () => void }) {
  const R = useRevs(t), [l, setL] = useState<Brief[] | null>(t === 'mental' ? MM.map((m) => ({ id: String(m.n), stage: m.level, title: m.title })) : null), [err, setErr] = useState(''), [open, setOpen] = useState<Brief | null>(null), [play, setPlay] = useState<unknown>(null), [busy, setBusy] = useState(false), pos = useRef(0), prog = t.slice(2) as Prog, lang = t.slice(2) as 'ar' | 'en', read = t.startsWith('rd'), th: Theme = t === 'mental' || t === 'pgm' ? 'math' : t === 'rden' ? 'en' : 'ar', cls = `pa pt-dark th-${th}`
  const fn = async <T,>(f: string, body: Record<string, unknown>) => { const { data, error } = await supabase!.functions.invoke(f, { body }); if (error || data?.error) throw new Error(data?.error ?? 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.'); return data as T }
  useEffect(() => { if (t === 'mental') return; (read ? fn<{ lessons: Record<string, Brief[]> }>('reading', { action: 't_home' }).then((x) => x.lessons[lang]) : fn<{ lessons: Brief[] }>(progFn(prog, { action: 't_home' }), { action: 't_home' }).then((x) => x.lessons)).then(setL).catch((e) => setErr(e.message)) }, [t]) // eslint-disable-line react-hooks/exhaustive-deps
  const go = async (b: Brief) => { if (busy) return; SND.tap(); if (t === 'mental') { setOpen(b); return } setBusy(true); try { const body = { action: 't_lesson', lesson: b.id }, x = await fn<{ lesson: unknown }>(read ? 'reading' : progFn(prog, body), body); setOpen(b); setPlay(x.lesson) } catch (e) { R.toast.fail(e) } finally { setBusy(false) } }
  const v = (id: string) => R.r.find((r) => r.goal === id && r.status !== 'undo')?.verdict
  if (open) { const out = () => setPlay(null), say = <SayBar key={open.id} R={R} goal={open.id} item="lesson" t={open.title} ask="هل هذا الدرس مناسب؟ اكتب رقم السؤال إن كانت الملاحظة على سؤال." />, back = () => { SND.tap(); setOpen(null); setPlay(null) }
    if (play) return createPortal(<div className="lux"><div className="rpl-full rpl-try"><p className="rpl-tag">تجربة: ترى الدرس كما يراه الطالب، ولا يُحفظ شيء. والرأي بعد الخروج منه.</p>{read ? <ReadPlay key={open.id} l={play as RLesson} gate={false} api={{ done: async (d) => d.pct >= 80 && d.read !== 'weak', send: async () => {} }} onExit={out} /> : <ProgPlay key={open.id} l={play as PLesson} api={{ done: async (d) => d.pct >= 80, text: async () => {} }} onExit={out} />}</div></div>, document.body)
    return <Kid key={`o${open.id}`} cls={cls} bar={say} node={R.toast.node}><Top onBack={back}><b>{name}</b></Top>{t === 'mental' ? <Mental n={Number(open.id)} /> : <main className="pa-play pa-res"><h1 dir="auto">{open.title}</h1><p>ما الرأي في هذا الدرس؟</p><div className="pa-row"><button type="button" className="pa-btn" onClick={back}>إلى المحطات</button><button type="button" className="pa-btn g" disabled={busy} onClick={() => go(open)}>افتح الدرس مرة أخرى</button></div></main>}</Kid> }
  const secs = [...new Set((l ?? []).map((x) => x.stage))].map((s): Sec => { const y = l!.filter((x) => x.stage === s); return { id: s, title: `${t === 'mental' ? 'المستوى' : 'الدرجة'} ${num(s)}${t.startsWith('pg') ? `: ${PSTAGES[prog][s - 1]}` : ''}`, note: `${num(y.length)} ${y.length > 10 ? 'محطة' : 'محطات'}`, stops: y.map((x, i): Stop => { const z = v(x.id); return { key: x.id, label: x.title, ltr: dirOf(x.title) === 'ltr', sub: <small>{[x.lv, z && VN[z]].filter(Boolean).join('، ')}</small>, mark: z === 'ok' ? '✓' : z ? '⚑' : num(i + 1), state: z === 'ok' ? 'done' : 'open', onClick: () => go(x) } }) } })
  return <MapPage key="map" th={th} back="المسارات" onBack={onBack} name={name} title={name} secs={secs} at={pos} node={R.toast.node} load={!l} err={err} />
}
function Mental({ n }: { n: number }) {
  const S = MM.find((m) => m.n === n)!, [l, setL] = useState(() => Array.from({ length: 8 }, () => S.gen())), [i, setI] = useState(0), [x, setX] = useState(''), [t, setT] = useState<boolean | null>(null), q = l[i], a = q && compute(q)
  const reset = () => { setL(Array.from({ length: 8 }, () => S.gen())); setI(0); setT(null); setX(''); top() }
  if (!q) return <main className="pa-play pa-res"><h1>أحسنت!</h1><p className="sk-name">{S.title}</p><div className="pa-row"><button type="button" className="pa-btn" onClick={reset}>أسئلة أخرى</button></div></main>
  const go = (e: React.FormEvent) => { e.preventDefault(); if (t !== null) { setT(null); setX(''); setI(i + 1); return } const ok = Number(x.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))) === a; if (ok) SND.ok(); else SND.no(); setT(ok) }
  return <main className="pa-play"><Bar n={l.length} i={i} /><div className="pt-fig"><b>{S.tip.title}</b><ul className="pt-ex">{S.tip.lines.map((y) => <li key={y}>{y}</li>)}</ul></div>
    <form className="tk-mm" onSubmit={go}><h1 dir={q.text ? 'rtl' : 'ltr'}>{q.text ?? arn(q.op === 'ضعف' || q.op === 'نصف' ? `${q.op} ${q.a}` : `${q.b} ${q.op} ${q.a}`)}</h1><input className="sk-num" inputMode="numeric" autoComplete="off" value={x} disabled={t !== null} onChange={(e) => setX(arn(e.target.value.replace(/[^\d٠-٩]/g, '')).slice(0, 6))} aria-label="الجواب" placeholder="اكتب العدد" />
      {t !== null && <div className={'pt-fb' + (t ? '' : ' no')}><b>{t ? 'إجابة صحيحة' : `الجواب: ${arn(String(a))}`}</b></div>}<button className="pa-btn" disabled={!x}>{t === null ? 'تأكيد' : 'التالي'}</button></form></main>
}
