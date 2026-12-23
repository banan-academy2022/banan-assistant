/** مهارات الدرس: ما شرحته المعلمة ينزل مهاراتٍ. الغلط: شرح، ثم سؤالان صحيحان متتاليان على الفكرة نفسها. والكويز في آخر الدرس بلا كشف للإجابات. */
import { useEffect, useRef, useState } from 'react'
import { ItemView, Tx, Venn, complete } from '../features/paths/item'
import type { PItem } from '../features/paths/item'
import { SND as SN, N, sb, tone } from './core'
import { pilotLog } from './Paths'
import './paths.css'

const SND = { ...SN, ok: () => { tone(784, 0.1); tone(1175, 0.16, 0.08) }, no: () => tone(262, 0.2) }

export interface SkillGoal { id: string; skill: string; star: boolean; status: 'new' | 'open' | 'done' | 'stuck'; today: boolean }
export interface SkillLesson { id: number; title: string; goals: SkillGoal[]; quiz: 'open' | 'today' | 'done' | null }
export interface SkillList { on: boolean; lessons: SkillLesson[]; prog?: { done: number; total: number } }
/** الوحدة دالتان: الدروس ١–٣ في skills، و٤–٦ في skills-b (رقم الهدف يبدأ برقم الدرس) */
export async function skillsList(): Promise<SkillList> {
  const [a, b] = await Promise.all([skillsCall<SkillList>({ action: 'list' }, '1'), skillsCall<SkillList>({ action: 'list' }, '4')])
  return { on: a.on, lessons: [...a.lessons, ...b.lessons], prog: a.prog && b.prog && { done: a.prog.done + b.prog.done, total: a.prog.total + b.prog.total } }
}
async function skillsCall<T>(body: Record<string, unknown>, goal: string): Promise<T> {
  if (!sb) throw new Error('الموقع غير متصل.')
  const { data, error } = await sb.functions.invoke(+goal[0] > 3 ? 'skills-b' : 'skills', { body })
  if (error) { pilotLog(`مهارات الدرس: ${error.message} (${body.action})`); throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.') }
  if (data?.error) throw new Error(data.error)
  return data as T
}
/** المهارة التالية في الدرس: الأساسية أولًا، ثم المميزة */
export const nextGoal = (l: SkillLesson) => l.goals.find((g) => g.status === 'open' && !g.star) ?? l.goals.find((g) => g.status === 'new' && !g.star) ?? l.goals.find((g) => g.star && (g.status === 'new' || g.status === 'open'))
export const SkillTicks = ({ l }: { l: SkillLesson }) => <ul className="sk-l">{l.goals.map((g) => <li key={g.id} className={g.status === 'done' ? 'd' : g.star ? 's' : ''}><i aria-hidden="true">{g.status === 'done' ? '✓' : g.star ? '★' : ''}</i><span>{g.star ? `مهارة مميزة: ${g.skill}` : g.skill}{g.status === 'stuck' && <small>ستشرحها لك معلمتك</small>}</span></li>)}</ul>

type SQ = PItem & { num?: boolean }
interface View { k: number; q: SQ; fix: { need: number; idea: string } | null; n: number; i: number }
interface Start extends View { skill: string; star: boolean; body: string; ex: string[]; fresh: boolean; back: boolean }
interface Next { id: string; skill: string; star?: boolean }
interface Ans extends Partial<View> { ok?: boolean; again?: boolean; why?: string; more?: string; steps?: string[]; solution?: unknown; stop?: boolean; end: { fixed: string[]; stuck: string[]; next: Next | null; star: boolean } | null }

/** كتابة العناصر: يكتب العنصر ويضيفه، ويحذفه بالضغط عليه. ومعه زر للمجموعة الخالية */
function SetBox({ v, set, num, text, setText, off }: { v: unknown; set: (v: unknown) => void; num?: boolean; text: string; setText: (t: string) => void; off?: boolean }) {
  const l = (Array.isArray(v) ? v : []) as string[], box = useRef<HTMLInputElement>(null)
  const add = () => { const p = parts(text); if (!p.length) return; SND.tap(); set([...l, ...p]); setText(''); box.current?.focus() }
  return (
    <div className="sk-set">
      <div className="sk-line" aria-live="polite"><b aria-hidden="true">{'{'}</b>{l.map((x, i) => <button key={i} type="button" disabled={off} aria-label={`احذف ${x}`} onClick={() => set(l.length > 1 ? l.filter((_, k) => k !== i) : undefined)}>{x}</button>)}{!l.length && <span>{Array.isArray(v) ? 'مجموعة خالية' : ''}</span>}<b aria-hidden="true">{'}'}</b></div>
      {!off && <><form className="sk-add" onSubmit={(e) => { e.preventDefault(); add() }}><input ref={box} value={text} onChange={(e) => setText(e.target.value)} inputMode={num ? 'numeric' : 'text'} autoComplete="off" aria-label="اكتب عنصرًا" placeholder="اكتب عنصرًا" maxLength={30} /><button type="submit" className="pa-btn g">أضف</button></form>
        <div className="sk-low"><small>{l.length ? 'اضغط على العنصر لتحذفه.' : 'اكتب كل عنصر ثم اضغط «أضف».'}</small><button type="button" aria-pressed={Array.isArray(v) && !l.length} onClick={() => { SND.tap(); setText(''); set([]) }}>لا يوجد أي عنصر: Ø</button></div></>}
    </div>
  )
}
const parts = (t: string) => t.split(/[،,؛;\s{}]+/).map((x) => x.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]).trim()).filter(Boolean)

function Ask({ q, v, set, text, setText, ver }: { q: SQ; v: unknown; set: (v: unknown) => void; text: string; setText: (t: string) => void; ver: { ok: boolean; solution?: unknown } | null }) {
  const show = q.show && <div className="pt-show"><Venn names={q.show.names} at={q.show.at} /></div>
  if (q.kind === 'set') return <>{show}<SetBox v={v} set={set} num={q.num} text={text} setText={setText} off={!!ver} /></>
  if (q.kind === 'num') return <>{show}<input className="sk-num" value={text} disabled={!!ver} onChange={(e) => { const t = e.target.value.replace(/[^\d٠-٩۰-۹]/g, '').slice(0, 4).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]); setText(t); set(t || undefined) }} inputMode="numeric" autoComplete="off" aria-label="اكتب العدد" placeholder="اكتب العدد" /></>
  return <ItemView q={q} v={v} set={(x) => { SND.tap(); set(x) }} verdict={ver} />
}
const ready = (q: SQ, v: unknown, text: string) => q.kind === 'set' ? Array.isArray(v) || !!parts(text).length : q.kind === 'num' ? !!text : complete(q, v)
const value = (q: SQ, v: unknown, text: string) => q.kind === 'set' ? [...((v ?? []) as string[]), ...parts(text)] : v
const Bar = ({ n, i }: { n: number; i: number }) => <div className="pa-bar" role="img" aria-label={`${N(i + 1)} من ${N(n)}`}>{Array.from({ length: n }, (_, k) => <i key={k} className={k < i ? 'd' : ''} />)}</div>
const Top = ({ onBack, children }: { onBack: () => void; children?: React.ReactNode }) => <header className="pa-top"><button type="button" onClick={onBack}>→ واجباتي</button>{children}</header>

export function Skill({ goal, onExit }: { goal: string; onExit: () => void }) {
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
  if (end && d) {
    const stuck = end.stuck.length > 0 && !end.star, n = end.next
    return <div className="pa pt-dark th-math"><main className="pa-play pa-res">
      <h1>{stuck ? (end.stuck.length === 1 ? 'بقيت فكرة واحدة' : 'بقي القليل') : end.star ? (end.stuck.length ? 'أنهيت ألغاز اليوم' : 'بطل الألغاز ★') : end.fixed.length ? 'أنجزت المهارة ✓' : 'أحسنت! أتقنتها من أول مرة ✓'}</h1>
      <p className="sk-name">{d.skill}</p>
      {stuck && <div className="sk-box"><p>ستشرحها لك معلمتك، ثم تعود إليك:</p><ul>{end.stuck.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {!!end.fixed.length && <div className="sk-box"><p>أخطأت ثم فهمت وأصلحت:</p><ul>{end.fixed.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {n?.star && <p>فُتحت لك مهارة مميزة ★ أسئلتها أصعب.</p>}
      <div className="pa-row">{n ? <><button type="button" className="pa-btn" onClick={() => { SND.tap(); setId(n.id) }}>{n.star ? 'ابدأ المهارة المميزة' : `المهارة التالية: ${n.skill}`}</button><button type="button" className="pa-btn g" onClick={onExit}>إلى واجباتي</button></> : <button type="button" className="pa-btn" onClick={onExit}>إلى واجباتي</button>}</div>
    </main></div>
  }
  if (!d || !cur) return <div className="pa pt-dark th-math"><Top onBack={onExit} /><main className="pa-play">{err ? <p className="pa-err">{err}</p> : <div className="pa-load" />}</main></div>
  if (intro) return <div className="pa pt-dark th-math"><Top onBack={onExit}><b>{d.star ? 'مهارة مميزة ★' : 'مهارة جديدة'}</b></Top>
    <main className="pa-play"><h1>{d.skill}</h1>{d.back && <p className="pa-note">تعود إليك هذه المهارة لتثبّتها. الأسئلة على ما أخطأت فيه فقط.</p>}
      <div className="pt-fig"><p className="pt-body"><Tx t={d.body} /></p><ul className="pt-ex">{d.ex.map((x) => <li key={x}><Tx t={x} /></li>)}</ul></div>
      <div className="pa-row"><button type="button" className="pa-btn" onClick={() => { SND.tap(); setIntro(false); window.scrollTo(0, 0) }}>فهمت، ابدأ</button></div></main></div>
  const q = cur.q
  return (
    <div className="pa pt-dark th-math"><Top onBack={onExit}><Bar n={cur.n} i={cur.i} /></Top>
      <main className="pa-play">
        {cur.fix && !res && <b className="pa-twin">{cur.fix.need >= 2 ? 'الفكرة نفسها: أجب عن سؤالين صحيحين متتاليين.' : 'أحسنت، بقي سؤال واحد على هذه الفكرة.'}</b>}
        <h1 className="sk-q"><Tx t={q.q} /></h1>
        <Ask key={cur.k} q={q} v={v} set={setV} text={text} setText={setText} ver={res ? { ok: !!res.ok, solution: res.solution ?? (res.ok ? v : undefined) } : null} />
        {res && <div className={'pt-fb' + (res.ok ? '' : ' no')} aria-live="polite"><b>{res.ok ? 'إجابة صحيحة' : 'انظر أين الخطأ'}</b>
          {!res.ok && <><p><Tx t={res.why ?? ''} /></p>{!!res.steps?.length ? <ol className="sk-steps">{res.steps.map((s) => <li key={s}><Tx t={s} /></li>)}</ol> : res.more && <p><Tx t={res.more} /></p>}<Sol q={q} s={res.solution} />{res.stop && <p>هذه الفكرة ستشرحها لك معلمتك. أكمل الآن باقي الأسئلة.</p>}</>}</div>}
        {err && <p className="pa-err">{err}</p>}
        <div className="pa-row">{res ? <button type="button" className="pa-btn" onClick={next}>{res.ok || res.stop ? 'التالي' : 'فهمت، سؤال آخر'}</button> : <button type="button" className="pa-btn" disabled={busy || !ready(q, v, text)} onClick={send}>تأكيد</button>}</div>
      </main></div>
  )
}
/** الجواب الصحيح لما يُكتب كتابة (الاختيارات والأشكال يظهر جوابها عليها) */
const Sol = ({ q, s }: { q: SQ; s: unknown }) => q.kind === 'set' ? <p>الجواب: <b className="sk-a">{(s as string[]).length ? `{${(s as string[]).join('، ')}}` : 'Ø'}</b></p> : q.kind === 'num' ? <p>الجواب: <b className="sk-a">{N(Number(s))}</b></p> : null

interface QV { q: SQ | null; i: number; n: number; end?: { good: string[]; back: string[] } }
export function SkillQuiz({ lesson, part, title, onExit }: { lesson: number; /** أي هدف من الدرس */ part: string; title: string; onExit: () => void }) {
  const [c, setC] = useState<QV | null>(null), [v, setV] = useState<unknown>(), [text, setText] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { skillsCall<QV>({ action: 'quiz', station: lesson }, part).then(setC).catch((e) => setErr(e.message)) }, [lesson, part])
  const send = async () => {
    if (!c?.q || busy) return
    setBusy(true); setErr('')
    try { const r = await skillsCall<QV>({ action: 'quiz_answer', station: lesson, at: c.i, value: value(c.q, v, text) }, part); if (r.end) SND.win(); else SND.tap(); setC(r); setV(undefined); setText(''); window.scrollTo(0, 0) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  if (c?.end) return <div className="pa pt-dark th-math"><main className="pa-play pa-res"><h1>أنهيت كويز «{title}»</h1>
    {!!c.end.good.length && <div className="sk-box"><p>مهارات أثبتّها:</p><ul className="ok">{c.end.good.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    {!!c.end.back.length && <div className="sk-box"><p>مهارات ستعود إليك لتثبّتها:</p><ul>{c.end.back.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    <div className="pa-row"><button type="button" className="pa-btn" onClick={onExit}>إلى واجباتي</button></div></main></div>
  return (
    <div className="pa pt-dark th-math"><Top onBack={onExit}>{c && <Bar n={c.n} i={c.i} />}</Top>
      <main className="pa-play">{!c?.q ? (err ? <p className="pa-err">{err}</p> : <div className="pa-load" />) : <>
        <h1 className="sk-q"><Tx t={c.q.q} /></h1><Ask key={c.i} q={c.q} v={v} set={setV} text={text} setText={setText} ver={null} />{err && <p className="pa-err">{err}</p>}
        <div className="pa-row"><button type="button" className="pa-btn" disabled={busy || !ready(c.q, v, text)} onClick={send}>{c.i < c.n - 1 ? 'التالي' : 'سلّم الكويز'}</button></div></>}</main></div>
  )
}
