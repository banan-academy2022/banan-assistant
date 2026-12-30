/** أهداف الدرس عند المعلمة: تؤشّر ما شرحته فينزل للطلاب مهاراتٍ، وترى من أنجز ومن علق وبأي فكرة. */
import { useCallback, useEffect, useState } from 'react'
import { ConfirmDialog, LoadingState, Notice } from '../../components/ui'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { useToast } from '../../pages/admin/shared'
import { ItemView, Tx, Venn } from './item'
import { HowPic, dirOf } from './WordAsk'
import type { HowTo } from './WordAsk'
import type { PItem } from './item'
import { Lab, hasLab, labName } from './Lab'
import { NoteView } from './Note'
import type { Note } from './Note'
import { markOf, tokens } from './readText'
import type { Read } from './readText'
import { UNITS, goalFn, unitAt } from './units'
import { MathFig } from './MathAsk'

export interface G { id: string; t: string; x: string; star: boolean; at: string | null; started: number; done: number; /** كم طالبًا ثبتت عنده في «تذكّر» */ kept?: number; stuck: { student: number; name: string; ideas: string[] }[] }
export interface S { id: number; title: string; quizOpen: boolean; quizDone: number; quiz: { student: string; back: string[] }[]; goals: G[] }
export interface L { on: boolean; students: number; stations: S[] }
/** عمل على الدفتر أو تسجيل صوتي ضمن أهداف الدرس */
interface J { id: string; s: number; k: 'book' | 'rec' | 'story'; t: string; x: string; ask: boolean; note: string | null; at: string | null; sent: number; back: number; /** دفاتر تنتظر تأكيد المشرف */ sup: number; wait: { student: number; name: string; secs: number; again: boolean; texts?: string[] | null; read?: Read | null }[]; marks?: { name: string; mark: number; errs: number }[] }
export interface Pv { goal: string; body: string; ex: string[]; ideas: { n: string; how?: HowTo | null; qs: { q: PItem; sol: unknown; e: string; why: [string, string][] }[] }[] }
/** الوحدات التي لها أهداف جاهزة */
export const GOAL_UNITS = UNITS.map((u) => u.id)
/** أول درس في كل دالة من دوال الوحدة */
export const PARTS: Record<number, string[]> = Object.fromEntries(UNITS.map((u) => [u.id, u.parts]))
/** لكل درسين أو ثلاثة دالة (رقم الهدف يبدأ برقم الدرس)، كما في صفحة الطالب */
export const fn = (goal: string) => goal[0] === 'd' ? 'skills-tasks' : goal[0] === 'n' ? 'recall' : goal[0] === 's' ? 'skills-watch' : goalFn(goal)
export async function call<T>(body: Record<string, unknown>, goal: string): Promise<T> {
  const { data, error } = await supabase!.functions.invoke(fn(goal), { body })
  if (error) throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.')
  if (data?.error) throw new Error(data.error)
  return data as T
}
/** انتهى وقت كويزه قبل أن يصل إلى كل الأسئلة. un: الأهداف التي لم يصل إليها، وgot: كم سؤالًا أجاب عنه */
interface Late { station: number; student: number; name: string; un: string[]; got: number; n: number; mins: number }
export function GoalPlan({ unit, cls, demo, onOff, onProg }: { unit: number; cls: number; demo: boolean; onOff: () => void; onProg: (t: string) => void }) {
  const toast = useToast()
  const [d, setD] = useState<L | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [sel, setSel] = useState<string[]>([])
  const [open, setOpen] = useState<number | null>(null), [pv, setPv] = useState<string | null>(null), [undo, setUndo] = useState<{ id: string; t: string } | null>(null)
  const [jobs, setJobs] = useState<J[]>([]), [helped, setHelped] = useState<{ s: number; name: string; item: string }[]>([]), [own, setOwn] = useState('')
  const [late, setLate] = useState<Late[]>([]), [again, setAgain] = useState<Late | null>(null)
  const loadLate = useCallback(() => { supabase?.rpc('quiz_late', { p_class: cls }).then(({ data }) => setLate((data as Late[] | null) ?? [])) }, [cls])
  useEffect(loadLate, [loadLate])
  const redoQuiz = async (x: Late) => { setBusy(true); const { error } = await supabase!.rpc('quiz_again', { p_class: cls, p_station: x.station, p_student: x.student }); setBusy(false); if (error) toast.fail(new Error(error.message)); else toast.ok('عاد إليه الكويز بأسئلة جديدة ووقت جديد'); loadLate() }
  const put = useCallback((x: L) => {
    if (!x.on) { onOff(); return }
    setD(x); const b = x.stations.flatMap((s) => s.goals).filter((g) => !g.star)
    onProg(`${num(b.filter((g) => g.at).length)} من ${num(b.length)} هدفًا`)
    setOpen((o) => o ?? x.stations.find((s) => s.goals.some((g) => !g.star && !g.at))?.id ?? x.stations[0]?.id ?? null)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { Promise.all(PARTS[unit].map((g) => call<L>({ action: 't_list', class: cls }, g))).then((l) => put({ ...l[0], stations: l.flatMap((x) => x.stations ?? []).sort((a, b) => a.id - b.id) })).catch((e) => setErr(e.message))
    call<{ jobs: J[]; helped?: typeof helped }>({ action: 't_list', class: cls, unit }, 'd').then((x) => { setJobs(x.jobs); setHelped(x.helped ?? []) }).catch(() => {}) }, [cls, unit, put])
  const act = async (goal: string, b: Record<string, unknown>, ok: string) => { setBusy(true); try { const x = await call<L>({ ...b, class: cls }, goal); put({ ...x, stations: d!.stations.map((s) => x.stations.find((y) => y.id === s.id) ?? s) }); setSel([]); toast.ok(ok) } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  const job = async (b: Record<string, unknown>, ok: string) => { setBusy(true); try { setJobs((await call<{ jobs: J[] }>({ ...b, class: cls, unit }, 'd')).jobs); toast.ok(ok); return true } catch (e) { toast.fail(e); return false } finally { setBusy(false) } }
  /** يفتح ما أُشّر عليه: المهارات من دالتها، وأعمال الدفتر والصوت من دالتها */
  const openAll = async (l: string[]) => { const g = l.filter((x) => x[0] !== 'd'), j = l.filter((x) => x[0] === 'd'); if (j.length) { if (!await job({ action: 't_open', jobs: j, note: own }, 'نزلت للطلاب')) return; setOwn('') } if (g.length) await act(g[0], { action: 't_open', goals: g }, 'نزلت المهارات للطلاب'); else setSel([]) }
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!d) return <LoadingState rows={4} />
  const stuck = d.stations.flatMap((s) => s.goals.flatMap((g) => g.stuck.map((x) => ({ ...x, g }))))
  return (
    <>
      <section className="ps-say"><b>ماذا شرحتِ اليوم؟</b><p>ضعي صحًّا على الأهداف التي شرحتِها، ثم اضغطي «افتح للطلاب». تنزل كلها فورًا مهاراتٍ ينجزها الطالب.</p></section>
      {stuck.length > 0 && <section className="ps-st gp-stuck"><h3>يحتاجون إلى شرح منك</h3>{stuck.map((x) => <div key={`${x.g.id}${x.student}`} className="ps-task"><span><b>{x.name}</b><small className="muted"> {x.g.t}: {x.ideas.join('، ')}</small></span><button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => act(x.g.id, { action: 't_explained', goal: x.g.id, student: x.student }, 'عادت إليه المهارة بأسئلة جديدة')}>شُرح له</button></div>)}</section>}
      <Inbox jobs={jobs} busy={busy} cls={cls} unit={unit} act={job} />
      {d.stations.map((s, i) => {
        const base = s.goals.filter((g) => !g.star), on = base.filter((g) => g.at).length, star = s.goals.find((g) => g.star), js = jobs.filter((j) => j.s === s.id), mine = sel.filter((x) => base.some((g) => g.id === x) || js.some((j) => j.id === x)), needs = js.some((j) => j.ask && mine.includes(j.id)) && own.trim().length < 3, full = on === base.length
        return <section key={s.id} className={'ps-st gp' + (full ? ' done' : '')}>
          <button type="button" className="gp-h" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? 0 : s.id)}><span className="sq-n" aria-hidden="true">{full ? '✓' : num(i + 1)}</span><span><b>{s.title}</b><small className="muted">{on ? `شُرح ${num(on)} من ${num(base.length)} أهداف` : `${num(base.length)} أهداف`}</small></span></button>
          {open === s.id && <>
            {hasLab(parseInt(base[0]?.id)) && <><div className="ps-task"><span><b>المختبر: <bdi>{labName(parseInt(base[0].id))}</bdi></b><small className="muted"> يفتحه الطالب أول الدرس، ويمكنك عرضه على الشاشة في الحصة</small></span><button type="button" className="btn btn-ghost btn-sm" aria-expanded={pv === `lab${s.id}`} onClick={() => setPv(pv === `lab${s.id}` ? null : `lab${s.id}`)}>{pv === `lab${s.id}` ? 'أغلقه' : 'افتحه'}</button></div>{pv === `lab${s.id}` && <Lab station={parseInt(base[0].id)} doneLabel="أغلق المختبر" onDone={() => setPv(null)} />}</>}
            <ul className="gp-l">{base.map((g) => <li key={g.id}>
              <label><input type="checkbox" checked={!!g.at || sel.includes(g.id)} disabled={busy} onChange={() => g.at ? setUndo(g) : setSel(sel.includes(g.id) ? sel.filter((x) => x !== g.id) : [...sel, g.id])} /><span><b>{g.t}</b><small className="muted"><Tx t={g.x} /></small></span></label>
              <div className="gp-r">{g.at && <em>أنجزها {num(g.done)} من {num(d.students)}{g.kept ? `، وثبتت عند ${num(g.kept)}` : ''}</em>}<button type="button" className="btn btn-ghost btn-sm" aria-expanded={pv === g.id} onClick={() => setPv(pv === g.id ? null : g.id)}>{pv === g.id ? 'أخفِ الأسئلة' : 'شاهد الأسئلة'}</button></div>
              {pv === g.id && <Preview goal={g.id} cls={cls} />}</li>)}</ul>
            {js.length > 0 && <><h4 className="gp-sub">على الدفتر وبالصوت وبالكتابة</h4><ul className="gp-l">{js.map((j) => <li key={j.id}>
              <label><input type="checkbox" checked={!!j.at || sel.includes(j.id)} disabled={busy} onChange={() => j.at ? setUndo(j) : setSel(sel.includes(j.id) ? sel.filter((x) => x !== j.id) : [...sel.filter((x) => !(j.ask && x.endsWith('.0'))), j.id])} /><span><b>{j.t}</b><small className="muted">{j.k === 'rec' ? 'تسجيل صوتي' : j.k === 'story' ? 'كتابة على النظام' : 'على الدفتر'}: {j.note ?? j.x}</small></span></label>
              <div className="gp-r">{j.at && <em>{j.k !== 'book' ? 'أرسله' : 'أنجزه'} {num(j.sent)} من {num(d.students)}{j.sup ? `، وينتظر المشرف ${num(j.sup)}` : ''}</em>}{!j.ask && <button type="button" className="btn btn-ghost btn-sm" aria-expanded={pv === j.id} onClick={() => setPv(pv === j.id ? null : j.id)}>{pv === j.id ? 'أخفِ' : 'شاهد المطلوب'}</button>}</div>
              {j.ask && !j.at && sel.includes(j.id) && <textarea className="input gp-own" rows={2} maxLength={400} value={own} onChange={(e) => setOwn(e.target.value)} aria-label="ما سيحلّه الطالب" placeholder="مثال: صفحة ١١، الأسئلة ٢ و٣ و٥" />}
              {!!j.marks?.length && <small className="muted">علامات القراءة: {j.marks.map((m) => `${m.name} ${num(m.mark)}`).join('، ')}</small>}
              {pv === j.id && <JobPreview id={j.id} cls={cls} unit={unit} />}</li>)}</ul></>}
            {(!full || js.some((j) => !j.at)) && <button type="button" className="btn btn-primary gp-go" disabled={busy || !mine.length || needs} onClick={() => openAll(mine)}>{needs ? 'اكتبي أسئلة الكتاب أولًا' : mine.length ? `افتح للطلاب (${num(mine.length)})` : 'اختاري ما شرحتِه'}</button>}
            {star && <div className="ps-task"><span><b>★ {star.t}</b><small className="muted"> مهارة مميزة، تُفتح وحدها لمن أتقن مهارات الدرس{star.started ? `. وصل إليها ${num(star.started)}` : ''}</small></span><button type="button" className="btn btn-ghost btn-sm" onClick={() => setPv(pv === star.id ? null : star.id)}>{pv === star.id ? 'أخفِ الأسئلة' : 'شاهد الأسئلة'}</button></div>}
            {star && pv === star.id && <Preview goal={star.id} cls={cls} />}
            <div className="ps-task"><span><b>كويز الدرس</b><small className="muted"> {s.quizDone ? `أنهاه ${num(s.quizDone)} من ${num(d.students)}` : full ? 'ينزل وحده في اليوم الذي بعد إنجاز المهارات، وله وقت محدد' : 'ينزل وحده بعد شرح الأهداف كلها وإنجازها'}</small></span>{demo && full && !s.quizOpen && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(base[0].id, { action: 't_quiz', station: s.id }, 'يظهر الكويز اليوم لمن أنجز مهاراته')}>للتجربة: افتحه اليوم</button>}</div>
            {helped.some((h) => h.s === s.id) && <small className="muted">أنجزوا بمساعدة المشرف: {[...new Set(helped.filter((h) => h.s === s.id).map((h) => h.name))].join('، ')}</small>}
            {s.quiz.map((x) => <small key={x.student} className="muted">{x.student}: عادت إليه بعد الكويز: {x.back.join('، ')}</small>)}
            {late.filter((x) => x.station === s.id).map((x) => <div key={x.student} className="ps-task"><span><b>{x.name}</b><small className="muted"> انتهى وقت الكويز ({num(x.mins)} دقيقة)، وأجاب عن {num(x.got)} من {num(x.n)}. {x.un.length ? `لم يصل إلى كل أسئلة: ${x.un.map((g) => s.goals.find((y) => y.id === g)?.t ?? '').filter(Boolean).join('، ')}` : ''}</small></span><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setAgain(x)}>أعيدي له الكويز</button></div>)}
          </>}
        </section>
      })}
      <ConfirmDialog open={!!undo} title="تراجع" confirmLabel="تراجع" message={undo ? `سيُغلق هدف «${undo.t}» عن الطلاب.` : ''} onClose={() => setUndo(null)} onConfirm={() => { const g = undo!; setUndo(null); if (g.id[0] === 'd') job({ action: 't_close', job: g.id }, 'تم التراجع'); else act(g.id, { action: 't_close', goal: g.id }, 'تم التراجع') }} />
      <ConfirmDialog open={!!again} title="إعادة الكويز" confirmLabel="أعيدي الكويز" message={again ? `سيعود الكويز إلى ${again.name} بأسئلة جديدة ووقت جديد.` : ''} onClose={() => setAgain(null)} onConfirm={() => { const x = again!; setAgain(null); void redoQuiz(x) }} />
      {toast.node}
    </>
  )
}
const clock = (x: number) => `${num(Math.floor(x / 60))}:${num(Math.floor(x % 60)).padStart(2, '٠')}`
/** ما أرسله الطلاب: تسمع التسجيل أو ترى الدفتر، ثم «تمام» أو «يعيده» مع ملاحظة */
function Inbox({ jobs, busy, cls, unit, act }: { jobs: J[]; busy: boolean; cls: number; unit: number; act: (b: Record<string, unknown>, ok: string) => Promise<boolean> }) {
  const toast = useToast(), [url, setUrl] = useState<Record<string, Rec>>({}), [redo, setRedo] = useState<string | null>(null), [note, setNote] = useState('')
  const l = jobs.filter((j) => j.wait.length); if (!l.length) return null
  const hear = (j: J, st: number) => call<Rec>({ action: 't_listen', class: cls, unit, job: j.id, student: st }, 'd').then((x) => setUrl((u) => ({ ...u, [`${j.id}-${st}`]: x }))).catch((e) => toast.fail(e))
  return <section className="ps-st gp gp-in"><h3>وصل من الطلاب</h3>{l.map((j) => <details key={j.id} open={l.length === 1}><summary><b>{j.t}</b> <small className="muted">({num(j.wait.length)})</small></summary>
    {j.note && <p className="muted">{j.note}</p>}
    {j.wait.map((w) => { const k = `${j.id}-${w.student}`; return <div key={k} className="gp-w"><span><b>{w.name}</b><small className="muted"> {j.k === 'rec' ? `تسجيل ${clock(w.secs)}` : j.k === 'story' ? 'كتبه على النظام' : 'يقول إنه أنجزه في دفتره'}{w.again ? '، بعد الإعادة' : ''}{w.read ? w.read.why === 'errs' ? '، توقف بعد أكثر من ٥ أخطاء' : `، ${w.read.bad.length ? `أخطاء ${num(w.read.bad.length)}` : 'بلا أخطاء واضحة'}` : ''}</small></span>
      <div>{j.k === 'rec' && !url[k] && <button type="button" className="btn btn-ghost btn-sm" onClick={() => hear(j, w.student)}>استمعي</button>}{(j.k !== 'rec' || (url[k] && !url[k].read)) && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => act({ action: 't_ok', job: j.id, student: w.student }, 'سُجّل')}>تمام</button>}<button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { setNote(''); setRedo(redo === k ? null : k) }}>يعيده</button></div>
      {w.texts && <div className="gp-q">{w.texts.map((x, i) => <p key={i} dir="auto">{x}</p>)}</div>}
      {url[k] && <audio controls src={url[k].url} />}
      {url[k]?.read && url[k].text && <ReadCheck r={url[k].read!} text={url[k].text!} en={url[k].en} busy={busy} onOk={(bad, mark) => act({ action: 't_ok', job: j.id, student: w.student, bad, mark }, 'اعتُمدت العلامة')} />}
      {redo === k && <form onSubmit={(e) => { e.preventDefault(); act({ action: 't_redo', job: j.id, student: w.student, note }, 'عاد إلى الطالب').then((ok) => ok && setRedo(null)) }}><input className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} aria-label="ملاحظة للطالب" placeholder="ماذا يصحّح؟ (اختياري)" /><button className="btn btn-primary btn-sm" disabled={busy}>أعيديه إليه</button></form>}</div> })}
    {j.k === 'book' && j.wait.length > 1 && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act({ action: 't_all', job: j.id }, 'سُجّلت كلها')}>رأيت الدفاتر كلها، تمام</button>}</details>)}{toast.node}</section>
}
export interface Rec { url: string; read: Read | null; text: string | null; en: boolean }
/** حكم المحرّك أمام المعلمة وهي تسمع: تضغط الكلمة لتغيّر حكمها، ثم تعتمد العلامة */
export function ReadCheck({ r, text, en, busy, onOk }: { r: Read; text: string; en: boolean; busy: boolean; onOk: (bad: number[], mark: number) => void }) {
  const T = tokens(text), [bad, setBad] = useState(() => r.bad.map((x) => x.i)), [seen, setSeen] = useState<number[]>([]), [own, setOwn] = useState<number | null>(null)
  const mark = own ?? markOf(T, r.reach, bad.length), flip = (i: number) => { setOwn(null); setSeen((s) => [...s, i]); setBad((b) => (b.includes(i) ? b.filter((x) => x !== i) : [...b, i])) }
  return <div className="rt">
    <p className="rt-t" dir={en ? 'ltr' : 'rtl'} lang={en ? 'en' : 'ar'}>{T.map((t) => { if (t.i >= r.reach || !t.say.length) return <span key={t.i} className="wait">{t.w}</span>; const c = bad.includes(t.i) ? 'e' : r.maybe.includes(t.i) && !seen.includes(t.i) ? 'maybe' : 'ok', h = r.bad.find((x) => x.i === t.i); return <button key={t.i} type="button" className={c} title={h ? h.st === 'miss' ? 'لم تُقرأ' : h.h ? `سُمعت: ${h.h}` : undefined : undefined} aria-label={`${t.w}: ${c === 'e' ? 'خطأ' : c === 'maybe' ? 'غير مؤكدة' : 'صحيحة'}`} onClick={() => flip(t.i)}>{t.w}</button> })}</p>
    <small className="muted">اضغطي أي كلمة لتغيّري حكمها. المنقّطة غير مؤكدة، فاسمعيها، ولا تُحسب خطأ.{r.reach < T.length ? ` قرأ ${num(r.reach)} من ${num(T.length)} كلمة.` : ''}{r.tries > 1 ? ` هذه محاولته رقم ${num(r.tries)}.` : ''} الوقت {clock(r.secs)}.</small>
    <div className="rt-ok"><span>الأخطاء <b>{num(bad.length)}</b></span><span className="rt-m"><button type="button" aria-label="أنقصي نصف علامة" onClick={() => setOwn(Math.max(0, mark - 0.5))}>−</button><b>{num(mark)} من {num(10)}</b><button type="button" aria-label="زيدي نصف علامة" onClick={() => setOwn(Math.min(10, mark + 0.5))}>+</button></span><button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => onOk(bad, mark)}>اعتمدي العلامة</button></div>
  </div>
}
/** ما يراه الطالب من العمل، ومعه الجواب للمعلمة */
const JobPreview = ({ id, cls, unit }: { id: string; cls: number; unit: number }) => <JobView body={{ action: 't_preview', job: id, class: cls, unit }} />
export function JobView({ body }: { body: Record<string, unknown> }) {
  const [p, setP] = useState<{ steps: string[]; text: string | null; sol: string[]; en: boolean } | null>(null), [err, setErr] = useState('')
  useEffect(() => { call<NonNullable<typeof p>>(body, 'd').then(setP).catch((e) => setErr(e.message)) }, [body.job]) // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!p) return <LoadingState rows={2} />
  return <div className="gp-p"><ol>{p.steps.map((s) => <li key={s} dir="auto"><Tx t={s} /></li>)}</ol>{p.text && <div className="gp-q" dir={p.en ? 'ltr' : 'rtl'}>{p.text.split('\n').map((x) => <p key={x}>{x}</p>)}</div>}{!!p.sol.length && <div><b>الجواب (لا يظهر للطالب):</b>{p.sol.map((x) => <p key={x} dir="auto"><Tx t={x} /></p>)}</div>}</div>
}
const ans = (q: PItem, s: unknown) => q.kind === 'set' ? ((s as string[]).length ? `{${(s as string[]).join('، ')}}` : 'Ø') : q.kind === 'num' ? String(s).replace(/\d/g, (x) => '٠١٢٣٤٥٦٧٨٩'[+x]) : q.kind === 'text' ? String(s) : ''
/** سؤال مع جوابه، كما يراه الطالب */
export const QShow = ({ q, sol, en }: { q: PItem; sol: unknown; en: boolean }) => q.kind === 'set' || q.kind === 'num' || q.kind === 'text' ? <>{q.m && <MathFig m={q.m} />}{q.show && <div className="pt-show"><Venn names={q.show.names} at={q.show.at} /></div>}<p>الجواب: <b dir="auto">{ans(q, sol)}</b></p></> : <div dir={en ? 'ltr' : 'rtl'}><ItemView en={en} q={q} v={q.kind === 'shade' ? Array.from({ length: sol as number }, (_, i) => i) : q.kind === 'mark' || q.kind === 'chain' ? (sol as number[][])[0] : sol} set={() => {}} verdict={{ ok: true, solution: sol }} /></div>
/** نماذج من أسئلة الهدف كما تصل إلى الطالب، ومعها الجواب وشرح الأخطاء المتوقعة. تتغيّر أرقامها كل مرة */
function Preview({ goal, cls }: { goal: string; cls: number }) {
  const [nt, setNt] = useState<Note | null>(null)
  useEffect(() => { call<{ note: Note | null }>({ action: 't_note', goal, class: cls, unit: unitAt(parseInt(goal)).id }, 'n').then((x) => setNt(x.note)).catch(() => {}) }, [goal, cls])
  const [p, setP] = useState<Pv | null>(null), [err, setErr] = useState(''), [n, setN] = useState(0)
  useEffect(() => { call<Pv>({ action: 't_preview', goal, class: cls }, goal).then(setP).catch((e) => setErr(e.message)) }, [goal, cls, n])
  const en = unitAt(parseInt(goal)).th === 'en'
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!p) return <LoadingState rows={2} />
  return <div className="gp-p pt-light">
    <p><b>التذكير قبل الأسئلة:</b> <Tx t={p.body} /></p>
    {nt && <div><h4>على الدفتر، إن لم تعطي غيره:</h4><NoteView n={nt} /></div>}
    {p.ideas.map((i) => <div key={i.n}><h4>{i.n}</h4>{i.how && <div className="gp-q"><small className="muted">المثال المحلول الذي يراه الطالب أولًا</small><b dir={dirOf(i.how[0])}><Tx t={i.how[0]} /></b><HowPic h={i.how} done /><ol>{i.how[1].map((s) => <li key={s} dir="rtl"><Tx t={s} /></li>)}</ol><p>الجواب: <b dir={dirOf(i.how[2])}><Tx t={i.how[2]} /></b></p></div>}{i.qs.map((x, k) => <div key={`${n}${k}`} className="gp-q"><small className="muted">{['سؤال', 'الفكرة نفسها بشكل آخر', 'للمتقدّم', 'في «تذكّر»', 'في «تذكّر» للمتقدّم'][k]}</small><b dir="auto"><Tx t={x.q.q} /></b>
      <QShow q={x.q} sol={x.sol} en={en} />
      {!!x.why.length && <ul>{x.why.map(([a, b]) => <li key={a}>إذا أجاب «<bdi><Tx t={a} /></bdi>»: <Tx t={b} /></li>)}</ul>}<p className="muted"><Tx t={x.e} /></p></div>)}</div>)}
    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setN(n + 1)}>أرني أسئلة أخرى</button></div>
}
