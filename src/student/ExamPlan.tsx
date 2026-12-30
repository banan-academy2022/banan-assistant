/** «امتحانات الأسبوع»: منفصلة عن مهام اليوم. لكل امتحان خطة: خطوة بعد خطوة، وصح على كل خطوة، وبعد كل جزء اختبار مبدئي. لا علامة ولا وقت أمام الطالب. */
import { useState } from 'react'
import { dayName, inDays } from '../features/paths/exam'
import type { ExHead } from '../features/paths/exam'
import { N, SND, sb } from './core'
import { Recall } from './Recall'
import type { RQ } from './Recall'

interface Step { id: string; s: number; k: 'do' | 'test' | 'mix'; t: string; st: 'done' | 'now' | 'later'; h: string[]; note: string | null; started: boolean; /** ما أخطأ فيه وعليه أن يراجعه قبل أن يُعاد عليه */ fix: { skill: string; how: string }[] | null; stuck: string[] | null; again: boolean }
export interface Exam extends ExHead { steps: Step[] }
interface R { on: boolean; plans: Exam[]; list?: RQ[] | null }
export async function examCall(action: string, x: Record<string, unknown> = {}): Promise<R> {
  const { data, error } = await sb!.functions.invoke('exam-plan', { body: { action, ...x } })
  if (error) throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.')
  if (data?.error) throw new Error(data.error)
  return data as R
}
const left = (e: Exam) => e.steps.filter((x) => x.st !== 'done').length
const Bar = ({ e }: { e: Exam }) => <div className="dy-bar" aria-hidden="true"><i style={{ width: `${((e.steps.length - left(e)) / e.steps.length) * 100}%` }} /></div>

export function ExamList({ plans, onOpen }: { plans: Exam[]; onOpen: (id: number) => void }) {
  const week = new Date(Date.now() + 7 * 86400_000).toLocaleDateString('en-CA', { timeZone: 'Asia/Hebron' }), G = ([['امتحانات الأسبوع', plans.filter((e) => e.day <= week)], ['امتحانات بعد هذا الأسبوع', plans.filter((e) => e.day > week)]] as [string, Exam[]][]).filter((x) => x[1].length)
  return <>{G.map(([t, l0], i) => <section key={t} className="dy-sec ex-l"><h2>{t}</h2>{!i && <p>هذه مواعيد امتحاناتك، وليست من مهام اليوم. دروسك تمشي كالمعتاد.</p>}
    {l0.map((e) => { const l = left(e), n = e.steps.length; return <button key={e.id} type="button" className="ex-c" onClick={() => { SND.tap(); onOpen(e.id) }}>
      <span><b>{e.subj}</b><em>{inDays(e.day)}</em></span><small>{e.title}، {dayName(e.day)}</small><small className="ex-p"><b>الدروس المطلوبة:</b> {e.parts.map((p) => <span key={p.id}><bdi>{p.title}</bdi></span>)}</small>{l < n && <Bar e={e} />}<small>{!l ? 'أنهيت الخطة كلها ✓' : l === n ? 'خطة الدراسة هنا، افتحها متى أردت' : `أنهيت ${N(n - l)} من ${N(n)} من خطة الدراسة`}</small></button> })}</section>)}</>
}

export function ExamPlan({ plan: first, onExit }: { plan: Exam; onExit: () => void }) {
  const [e, setE] = useState(first), [busy, setBusy] = useState(false), [err, setErr] = useState(''), [test, setTest] = useState<{ t: string; list: RQ[] } | null>(null)
  const go = async (action: string, x?: Step) => {
    setBusy(true); setErr('')
    try { const r = await examCall(action, x ? { plan: e.id, step: x.id } : {}), p = r.plans.find((y) => y.id === e.id); if (p) setE(p); if (r.list && x) setTest({ t: x.t, list: r.list }); return p }
    catch (z) { setErr((z as Error).message) } finally { setBusy(false) }
  }
  const back = () => { setTest(null); go('list').then(() => setTimeout(() => document.querySelector('.ex-n')?.scrollIntoView({ block: 'center' }), 60)) }
  if (test) return <Recall exam list={test.list} title={test.t} onExit={back} />
  const parts = [...new Set(e.steps.map((x) => x.s))], l = left(e), n = e.steps.length
  return <div className="dy"><header className="dy-top"><div><b>امتحان {e.subj}</b><small>{inDays(e.day)}، {dayName(e.day)}</small></div><button type="button" onClick={onExit}>رجوع</button></header>
    <main>
      <div className="dy-h"><h1>خطة الامتحان</h1><p>{!l ? 'أنهيت الخطة كلها. أنت مستعد، نم مبكرًا.' : l === n ? `${N(n)} ${n > 10 ? 'خطوة' : 'خطوات'} بالترتيب. ابدأ بالأولى.` : `أنهيت ${N(n - l)} من ${N(n)}.`}</p><Bar e={e} /></div>
      {err && <p className="dy-err">{err}</p>}
      {parts.map((s) => { const own = e.steps.filter((x) => x.s === s), d = own.filter((x) => x.st === 'done').length; return <section key={s} className="dy-sec"><h2><span dir="auto">{e.parts.find((p) => p.id === s)?.title ?? 'آخر الخطة'}</span>{d > 0 && <small>{d === own.length ? 'أنهيته ✓' : `${N(d)} من ${N(own.length)}`}</small>}</h2>
        <ol className="dy-day">{own.map((x) => x.st === 'now' ? <li key={x.id} className="n ex-n"><i>{N(e.steps.indexOf(x) + 1)}</i><Now x={x} busy={busy} go={(a) => go(a, x)} /></li>
          : <li key={x.id} className={x.st === 'done' ? 'd' : 'z'}><i aria-label={x.st === 'done' ? 'أنهيتها' : 'لم يأتِ دورها'}>{x.st === 'done' ? '✓' : N(e.steps.indexOf(x) + 1)}</i><div className="dy-l"><b>{x.t}{!!x.stuck?.length && <small>ستشرح لك معلمتك: {x.stuck.join('، ')}</small>}</b>{x.st === 'done' && x.k === 'do' && <button type="button" disabled={busy} onClick={() => go('undo', x)}>لم أنهها</button>}</div></li>)}</ol></section> })}
    </main></div>
}
/** الخطوة الحالية: ماذا يفعل، ثم زر واحد */
function Now({ x, busy, go }: { x: Step; busy: boolean; go: (a: string) => void }) {
  const tap = (a: string) => { SND.tap(); go(a) }
  if (x.fix) return <section className="dy-next"><small>راجع هذا فقط</small><b>أخطأت في {x.fix.length === 1 ? 'فكرة واحدة' : x.fix.length === 2 ? 'فكرتين' : `${N(x.fix.length)} أفكار`}</b>
    <ul className="ex-f">{x.fix.map((f) => <li key={f.skill}><b dir="auto">{f.skill}</b><span>{f.how}</span></li>)}</ul>
    <button type="button" className="gd-hit" disabled={busy} onClick={() => tap('test')}>راجعتها، اختبرني فيها</button></section>
  return <section className="dy-next"><small>{x.k === 'do' ? 'في الكتاب والدفتر' : 'على الجهاز'}</small><b>{x.t}</b>
    <ol className="ex-h">{x.h.map((h) => <li key={h}>{h}</li>)}</ol>{x.note && <p className="ex-m"><b>من معلمتك:</b> {x.note}</p>}
    {x.k !== 'do' ? <button type="button" className="gd-hit" disabled={busy} onClick={() => tap('test')}>{x.started ? 'أكمل الاختبار' : 'ابدأ الاختبار'}</button>
      : !x.started ? <button type="button" className="gd-hit" disabled={busy} onClick={() => tap('start')}>ابدأ هذه الخطوة</button>
      : <><p className="ex-w">أنت الآن في هذه الخطوة. أغلق الجهاز إن أردت، وارجع عندما تنتهي.</p><button type="button" className="gd-hit" disabled={busy} onClick={() => { SND.win(); go('done') }}>✓ أنهيتها</button></>}</section>
}
