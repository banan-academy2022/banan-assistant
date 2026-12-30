/** مهارات الدرس: ما شرحته المعلمة ينزل مهاراتٍ. الغلط: شرح، ثم سؤالان صحيحان متتاليان على الفكرة نفسها. والكويز في آخر الدرس بلا كشف للإجابات. */
import { useEffect, useRef, useState } from 'react'
import { Passage, Tx } from '../features/paths/item'
import { SND, sb } from './core'
import { N } from '../features/paths/kidSound'
import { pilotLog } from './Paths'
import { Arq, Demo, Hear, Steps, Where } from '../features/paths/WordAsk'
import type { HowTo } from '../features/paths/WordAsk'
import { UNITS, goalFn, unitAt } from '../features/paths/units'
import { Lab, hasLab, labName } from '../features/paths/Lab'
import { Board } from '../features/paths/Board'
import { Ask, Bar, Idea, Sol, Top, ready, theme, value } from '../features/paths/KidAsk'
import type { Pass, SQ } from '../features/paths/KidAsk'

export interface SkillGoal { id: string; skill: string; star: boolean; /** أفكار الهدف بالترتيب */ ideas?: string[]; status: 'new' | 'open' | 'done' | 'stuck'; today: boolean; /** على الدفتر، أو تسجيل صوتي */ job?: 'book' | 'rec' | 'story'; back?: 'sup' | 'teacher' | false }
export interface SkillLesson { id: number; title: string; subj: string; en: boolean; goals: SkillGoal[]; quiz: 'open' | 'today' | 'done' | null }
export interface SkillList { on: boolean; lessons: SkillLesson[]; /** تقدّم كل مادة */ progs: { subj: string; done: number; total: number }[] }
/** لكل درسين أو ثلاثة دالة (رقم الهدف يبدأ برقم الدرس). تعطّل واحدة لا يُخفي باقي المواد */
export const skillFn = (goal: string) => goal[0] === 'd' ? 'skills-tasks' : goal[0] === 'b' ? 'recall' : goalFn(goal)
/** وحدات صفّه كما كانت آخر مرة، حتى لا نسأل دوال الصفوف الأخرى. تتغيّر وحدها حين تتغيّر عند الخادم */
const UK = 'banan-units', known = (): number[] => { try { const l = JSON.parse(localStorage.getItem(UK) ?? ''); return Array.isArray(l) && l.length ? l : UNITS.map((u) => u.id) } catch { return UNITS.map((u) => u.id) } }
export async function skillsList(): Promise<SkillList> {
  type Part = { on: boolean; subj?: string; units?: number[]; lessons: SkillLesson[]; prog?: { done: number; total: number } }
  const had = known(), get = (g: string) => skillsCall<Part>({ action: 'list' }, g).catch(() => ({ on: false, lessons: [] }) as Part), parts = (ids: number[]) => UNITS.filter((u) => ids.includes(u.id)).flatMap((u) => u.parts)
  const l = await Promise.all([...parts(had), 'd'].map(get)), units = l[l.length - 1].units
  if (units) { const more = parts(units.filter((u) => !had.includes(u))); if (more.length) l.unshift(...await Promise.all(more.map(get))); try { localStorage.setItem(UK, JSON.stringify(units)) } catch { /* */ } }
  const progs: SkillList['progs'] = []
  for (const x of l) if (x.on && x.prog && x.subj) { const o = progs.find((y) => y.subj === x.subj); if (o) { o.done += x.prog.done; o.total += x.prog.total } else progs.push({ subj: x.subj, ...x.prog }) }
  // مهام الدفتر والتسجيل تأتي بعد مهارات الدرس نفسه
  const lessons = l.slice(0, -1).flatMap((x) => x.lessons).sort((a, b) => a.id - b.id)
  for (const j of l[l.length - 1].lessons) { const o = lessons.find((x) => x.id === j.id); if (o) o.goals = [...o.goals.filter((g) => !g.star), ...j.goals, ...o.goals.filter((g) => g.star)]; else lessons.push({ ...j, quiz: null }) }
  return { on: l.some((x) => x.on), lessons, progs }
}
export async function skillsCall<T>(body: Record<string, unknown>, goal: string): Promise<T> {
  if (!sb) throw new Error('الموقع غير متصل.')
  const { data, error } = await sb.functions.invoke(skillFn(goal), { body })
  if (error) { pilotLog(`مهارات الدرس: ${error.message} (${body.action})`); throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.') }
  if (data?.error) throw new Error(data.error)
  return data as T
}
/** المهارة التالية في الدرس: الأساسية أولًا، ثم المميزة */
export const nextGoal = (l: SkillLesson) => l.goals.find((g) => g.status === 'open' && !g.star) ?? l.goals.find((g) => g.status === 'new' && !g.star) ?? l.goals.find((g) => g.star && (g.status === 'new' || g.status === 'open'))
export const BACK = { teacher: 'أعادتها إليك معلمتك لتحسّنها', sup: 'أعادها إليك مشرفك لتكملها' }
export const SkillTicks = ({ l }: { l: SkillLesson }) => <ul className="sk-l">{l.goals.map((g) => <li key={g.id} className={g.status === 'done' ? 'd' : g.star ? 's' : ''}><i aria-hidden="true">{g.status === 'done' ? '✓' : g.star ? '★' : ''}</i><span>{g.star ? 'مهارة مميزة: ' : g.job === 'book' ? 'على الدفتر: ' : g.job === 'story' ? 'اكتب: ' : g.job ? 'بصوتك: ' : ''}{g.skill}{g.back && <small>{BACK[g.back]}</small>}{g.status === 'stuck' && <small>ستشرحها لك معلمتك</small>}</span></li>)}</ul>

interface View { /** أي فكرة من الهدف: رقمها، وعدد الأفكار، واسمها */ at?: [number, number, string]; /** مثال محلول لهذه الفكرة، وfirst: لم يره بعد */ how?: HowTo | null; first?: boolean; k: number; q: SQ; fix: { need: number; idea: string } | null; n: number; i: number }
interface Start extends View { en: boolean; passage: Pass | null; skill: string; star: boolean; body: string; ex: string[]; fresh: boolean; back: boolean }
interface Next { id: string; skill: string; star?: boolean }
interface Ans extends Partial<View> { ok?: boolean; again?: boolean; why?: string; more?: string; steps?: string[]; solution?: unknown; stop?: boolean; end: { fixed: string[]; stuck: string[]; next: Next | null; star: boolean } | null }

export function Skill({ goal, onExit }: { goal: string; onExit: () => void }) {
  const [lab, setLab] = useState(false) // المختبر اختياري، من زره
  const [saw, setSaw] = useState(-1) // السؤال الذي شاهد مثاله
  const [id, setId] = useState(goal), [d, setD] = useState<Start | null>(null), [cur, setCur] = useState<View | null>(null), [intro, setIntro] = useState(true)
  const [v, setV] = useState<unknown>(), [text, setText] = useState(''), [res, setRes] = useState<Ans | null>(null), [end, setEnd] = useState<NonNullable<Ans['end']> | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { let on = true; setD(null); setEnd(null); setRes(null); setV(undefined); setText(''); setErr(''); window.scrollTo(0, 0); skillsCall<Start>({ action: 'start', goal: id }, id).then((x) => { if (on) { setD(x); setCur(x); setIntro(x.fresh) } }).catch((e) => on && setErr(e.message)); return () => { on = false } }, [id])
  const send = async () => {
    if (!cur || busy) return
    setBusy(true); setErr('')
    try {
      const val = value(cur.q, v, text), a = await skillsCall<Ans>({ action: 'answer', goal: id, k: cur.k, value: val }, id)
      if (a.again) { setCur(a as View); setV(undefined); setText(''); return }
      if (cur.q.kind === 'set') { setV(val); setText('') }
      if (a.ok) SND.ok(); else SND.no()
      setRes(a); setTimeout(() => document.querySelector('.pt-fb')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const next = () => { const a = res!; setRes(null); setV(undefined); setText(''); window.scrollTo(0, 0); if (a.end) { if (!a.end.stuck.length) SND.win(); setEnd(a.end) } else setCur(a as View) }
  const cls = theme(id)
  if (end && d) {
    const stuck = end.stuck.length > 0 && !end.star, n = end.next
    return <div className={cls}><main className="pa-play pa-res">
      <h1>{stuck ? (end.stuck.length === 1 ? 'بقيت فكرة واحدة' : 'بقي القليل') : end.star ? (end.stuck.length ? 'أنهيت ألغاز اليوم' : 'بطل الألغاز ★') : end.fixed.length ? 'أنجزت المهارة ✓' : 'أحسنت! أتقنتها من أول مرة ✓'}</h1>
      <p className="sk-name">{d.skill}</p>
      {stuck && <div className="sk-box"><p>ستشرحها لك معلمتك، ثم تعود إليك:</p><ul>{end.stuck.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {!!end.fixed.length && <div className="sk-box"><p>أخطأت ثم فهمت وأصلحت:</p><ul>{end.fixed.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {n?.star && <p>فُتحت لك مهارة مميزة ★ أسئلتها أصعب.</p>}
      <div className="pa-row">{n ? <><button type="button" className="pa-btn" onClick={() => { SND.tap(); setId(n.id) }}>{n.star ? 'ابدأ المهارة المميزة' : `الهدف التالي: ${n.skill}`}</button><button type="button" className="pa-btn g" onClick={onExit}>إلى خطوات اليوم</button></> : <button type="button" className="pa-btn" onClick={onExit}>إلى خطوات اليوم</button>}</div>
    </main></div>
  }
  if (!d || !cur) return <div className={cls}><Top onBack={onExit} /><main className="pa-play">{err ? <p className="pa-err">{err}</p> : <div className="pa-load" />}</main></div>
  const st = parseInt(id), toLab = hasLab(st) && <button type="button" className="sk-lab" onClick={() => { SND.tap(); setLab(true); window.scrollTo(0, 0) }}>المختبر، جرّب بيدك: <bdi>{labName(st)}</bdi></button>
  if (lab) return <div className={cls}><Top onBack={onExit}><b>المختبر</b></Top><main className="pa-play"><Lab station={st} sound={(k) => k === 'end' ? SND.win() : SND.ok()} doneLabel={intro ? 'إلى الأسئلة' : 'أكمل المهارة'} onDone={() => { setLab(false); window.scrollTo(0, 0) }} /></main></div>
  if (intro) return <div className={cls}><Top onBack={onExit}><b>{d.star ? 'مهارة مميزة ★' : 'مهارة جديدة'}</b></Top>
    <main className="pa-play"><h1>{d.skill}</h1>{d.back && <p className="pa-note">تعود إليك هذه المهارة لتثبّتها. الأسئلة على ما أخطأت فيه فقط.</p>}
      <div className="pt-fig"><p className="pt-body"><Tx t={d.body} /></p><ul className="pt-ex">{d.ex.map((x) => <li key={x}><bdi><Tx t={x} /></bdi></li>)}</ul></div>
      {d.passage && (id.endsWith('.1') ? <><p className="pa-note">اقرأ النص أولًا. ويمكنك أن تفتحه مرة أخرى مع كل سؤال.</p><article className="pa-read" dir={d.en ? 'ltr' : 'rtl'}><h2>{d.passage.title}</h2>{d.passage.text.split('\n').map((x) => <p key={x}>{x}</p>)}</article></> : <Passage p={d.passage} en={d.en} />)}
      <div className="pa-row"><button type="button" className="pa-btn" onClick={() => { SND.tap(); setIntro(false); window.scrollTo(0, 0) }}>فهمت، ابدأ</button></div>{toLab}</main></div>
  const q = cur.q
  if (cur.how && cur.first && saw !== cur.k && !res) return <div className={cls}><Top onBack={onExit}><Bar n={cur.n} i={cur.i} /></Top><main className="pa-play"><Idea at={cur.at} /><Demo key={cur.k} how={cur.how} tap={SND.tap} onGo={() => { SND.tap(); setSaw(cur.k); window.scrollTo(0, 0) }} /></main></div>
  return (
    <div className={cls}><Top onBack={onExit}><Bar n={cur.n} i={cur.i} /></Top>
      <main className="pa-play"><Idea at={cur.at} />
        {cur.fix && !res && <b className="pa-twin">{cur.fix.need >= 2 ? 'الفكرة نفسها: أجب عن سؤالين صحيحين متتاليين.' : 'أحسنت، بقي سؤال واحد على هذه الفكرة.'}</b>}
        {d.passage && <Passage p={d.passage} en={d.en} />}
        <h1 className="sk-q" dir={d.en ? 'ltr' : 'rtl'}><Tx t={q.q} /></h1><Hear key={`e${cur.k}`} t={q.hear} />{!res && <Arq key={`a${cur.k}`} t={q.arq} open={q.arqOpen} />}
        <div dir={d.en ? 'ltr' : 'rtl'} key={cur.k}><Ask en={d.en} q={q} v={v} set={setV} text={text} setText={setText} ver={res ? { ok: !!res.ok, solution: res.solution ?? (res.ok ? v : undefined) } : null} /></div>
        {res && <div className={'pt-fb' + (res.ok ? '' : ' no')} aria-live="polite"><b>{res.ok ? 'إجابة صحيحة' : 'انظر أين الخطأ'}</b>
          {!res.ok && <><p><Tx t={res.why ?? ''} /></p>{!!res.steps?.length ? <ol className="sk-steps">{res.steps.map((s) => <li key={s} dir="auto"><Tx t={s} /></li>)}</ol> : res.more && <p>{/[؀-ۿ]/.test(res.more) ? <Tx t={res.more} /> : <bdi><Tx t={res.more} /></bdi>}</p>}<Sol q={q} s={res.solution} />{q.kind !== 'mark' && <Where text={d.passage?.text} hints={[res.why, res.more, q.q]} />}{res.stop && <p>هذه الفكرة ستشرحها لك معلمتك. أكمل الآن باقي الأسئلة.</p>}</>}</div>}
        {err && <p className="pa-err">{err}</p>}
        <div className="pa-row">{res ? <button type="button" className="pa-btn" onClick={next}>{res.ok || res.stop ? 'التالي' : 'فهمت، سؤال آخر'}</button> : <button type="button" className="pa-btn" disabled={busy || !ready(q, v, text)} onClick={send}>تأكيد</button>}</div>
        {unitAt(st).th === 'math' && <Board key={`b${cur.k}`} />}
        {!res && <Steps key={`s${cur.k}`} h={{ body: d.body, ex: d.ex, how: cur.how ?? null }} open={!!cur.fix || !!(cur.how && cur.first)} />}
        {!res && toLab}
      </main></div>
  )
}
interface QV { /** معاني الكلمات: بلا نص */ hide?: boolean; en?: boolean; passage?: Pass | null; q: SQ | null; i: number; n: number; end?: { good: string[]; back: string[] } }
/** وقت الكويز: عند الخادم (quiz_time)، فلا يتوقف إن خرج الطالب. بلا رد يبقى الكويز بلا وقت */
interface QT { mins: number | null; n: number; left: number | null; end: { good: string[]; back: string[]; un: string[] } | null }
const quizTime = async (s: number, go = false): Promise<QT | null> => { try { return ((await sb?.rpc('quiz_time', { p_station: s, p_go: go }))?.data as QT | null) ?? null } catch { return null } }
/** ٣ إلى ١٠ دقائق، وما زاد دقيقة */
const minutes = (n: number) => n === 1 ? 'دقيقة واحدة' : n === 2 ? 'دقيقتان' : `${N(n)} ${n <= 10 ? 'دقائق' : 'دقيقة'}`
const asked = (n: number) => `${N(n)} ${n <= 10 ? 'أسئلة' : 'سؤالًا'}`
const SOON = 180
export function SkillQuiz({ lesson, part, title, onExit }: { lesson: number; /** أي هدف من الدرس */ part: string; title: string; onExit: () => void }) {
  const [c, setC] = useState<QV | null>(null), [v, setV] = useState<unknown>(), [text, setText] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [ps, setPs] = useState<Pass | null>(null), cls = theme(part)
  const [wait, setWait] = useState<QT | null>(null), [stop, setStop] = useState<number | null>(null), [left, setLeft] = useState<number | null>(null), [late, setLate] = useState<{ good: string[]; back: string[]; un: string[] } | null>(null)
  const clock = (x: QT | null) => { if (x?.left != null) { setStop(Date.now() + x.left * 1000); setLeft(x.left) } }
  /** أسماء المهارات من القائمة: الخادم يعيد أرقامها */
  const over = async (e: NonNullable<QT['end']>) => { const l = await skillsCall<{ lessons: SkillLesson[] }>({ action: 'list' }, part).catch(() => null), g = l?.lessons.find((x) => x.id === lesson)?.goals ?? [], f = (a: string[]) => a.map((i) => g.find((x) => x.id === i)?.skill ?? '').filter(Boolean); setStop(null); setLate({ good: f(e.good), back: f(e.back), un: f(e.un) }) }
  useEffect(() => { (async () => {
    const was = await quizTime(lesson); if (was?.end) return over(was.end) // انتهى وقته وهو خارج الصفحة
    const x = await skillsCall<QV>({ action: 'quiz', station: lesson }, part); setPs(x.passage ?? null)
    const now = was?.mins ? was : await quizTime(lesson); if (now?.mins && now.left == null) setWait(now); else clock(now)
    setC(x) })().catch((e) => setErr(e.message)) }, [lesson, part]) // eslint-disable-line react-hooks/exhaustive-deps
  /** عند «ابدأ» يخلط الخادم ترتيب الأسئلة لكل طالب، فتُقرأ من جديد */
  const begin = async () => { setBusy(true); setErr(''); const x = await quizTime(lesson, true), q = x?.left != null ? await skillsCall<QV>({ action: 'quiz', station: lesson }, part).catch(() => null) : null; setBusy(false); if (x?.left == null || !q?.q) { setErr('تعذّر الاتصال. تأكد من الإنترنت، ثم اضغط «ابدأ» مرة أخرى.'); return } setC(q); clock(x); setWait(null); window.scrollTo(0, 0) }
  const send = async () => {
    if (!c?.q || busy) return
    setBusy(true); setErr('')
    try { const r = await skillsCall<QV>({ action: 'quiz_answer', station: lesson, at: c.i, value: value(c.q, v, text) }, part); if (r.end) { SND.win(); setStop(null) } else SND.tap(); setC(r); setV(undefined); setText(''); window.scrollTo(0, 0) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  /** انتهى الوقت: الجواب المكتوب أمامه يُرسل، ثم يُسلَّم الكويز */
  const finish = async () => {
    if (c?.q && !busy && ready(c.q, v, text)) { const r = await skillsCall<QV>({ action: 'quiz_answer', station: lesson, at: c.i, value: value(c.q, v, text) }, part).catch(() => null); if (r?.end) { setC(r); return } }
    for (let k = 0; k < 20; k++) { const x = await quizTime(lesson); if (x?.end) return over(x.end); if (x?.left) return clock(x); await new Promise((r) => setTimeout(r, 1500)) }
    setErr('انتهى الوقت، وسيُسلَّم الكويز وحده حين يعود الإنترنت.')
  }
  const fin = useRef(finish); fin.current = finish
  useEffect(() => { if (stop === null) return; let done = false; const t = setInterval(() => { const l = Math.max(0, Math.ceil((stop - Date.now()) / 1000)); setLeft(l); if (!l && !done) { done = true; clearInterval(t); void fin.current() } }, 500); return () => clearInterval(t) }, [stop])
  const end = late ?? c?.end
  if (end) return <div className={cls}><main className="pa-play pa-res"><h1>{late ? 'انتهى وقت الكويز' : `أنهيت كويز «${title}»`}</h1>{late && <p>سُلّم ما أجبت عنه في «{title}».</p>}
    {!!end.good.length && <div className="sk-box"><p>مهارات أثبتّها:</p><ul className="ok">{end.good.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    {!!late?.un.length && <div className="sk-box"><p>مهارات لم تصل إلى كل أسئلتها. ستراها معلمتك:</p><ul>{late.un.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    {!!end.back.length && <div className="sk-box"><p>مهارات ستعود إليك لتثبّتها:</p><ul>{end.back.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    <div className="pa-row"><button type="button" className="pa-btn" onClick={onExit}>إلى واجباتي</button></div></main></div>
  if (wait) return <div className={cls}><Top onBack={onExit} /><main className="pa-play pa-res"><h1>كويز «{title}»</h1><div className="sk-box qz-in"><p><b>{asked(wait.n)}</b> في <b>{minutes(wait.mins!)}</b></p><ul><li>الوقت للكويز كله، لا لكل سؤال.</li><li>لا تقف طويلًا عند سؤال واحد. أجب بأفضل ما عندك، ثم أكمل.</li><li>إذا خرجت من الصفحة لا يتوقف الوقت.</li><li>حين ينتهي الوقت يُسلَّم الكويز وحده.</li></ul></div>{err && <p className="pa-err">{err}</p>}
    <div className="pa-row"><button type="button" className="pa-btn" disabled={busy} onClick={begin}>ابدأ</button></div></main></div>
  const soon = left !== null && left <= SOON
  return (
    <div className={cls}><Top onBack={onExit}>{c && <Bar n={c.n} i={c.i} />}{left !== null && c && <span className={`qz-t${soon ? ' on' : ''}`} role="timer">{left > 60 ? `بقي ${minutes(Math.ceil(left / 60))}` : `بقي ${N(left)} ثانية`}</span>}</Top>
      <main className="pa-play">{!c?.q ? (err ? <p className="pa-err">{err}</p> : <div className="pa-load" />) : <>
        {soon && <p className="qz-soon" role="status">اقترب انتهاء الوقت. أكمل ما بقي من الأسئلة.</p>}
        {ps && !c.hide && <Passage p={ps} en={c.en} />}<h1 className="sk-q" dir={c.en ? 'ltr' : 'rtl'}><Tx t={c.q.q} /></h1><Hear key={`e${c.i}`} t={c.q.hear} /><Arq key={`a${c.i}`} t={c.q.arq} open={c.q.arqOpen} /><div dir={c.en ? 'ltr' : 'rtl'} key={c.i}><Ask en={c.en} q={c.q} v={v} set={setV} text={text} setText={setText} ver={null} /></div>{err && <p className="pa-err">{err}</p>}
        <div className="pa-row"><button type="button" className="pa-btn" disabled={busy || left === 0 || !ready(c.q, v, text)} onClick={send}>{c.i < c.n - 1 ? 'التالي' : 'سلّم الكويز'}</button></div>{unitAt(parseInt(part)).th === 'math' && <Board key={`b${c.i}`} />}</>}</main></div>
  )
}
