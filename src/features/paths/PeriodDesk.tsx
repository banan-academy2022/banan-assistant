/** شاشة المعلمة بعد الحصة. مغلقة وقت الحصة، وتُفتح قبل نهايتها بخمس دقائق وتبقى عشرًا بعد الجرس، وما لم يكتمل ينتظرها في قائمة.
 *  الأهداف تنزل للطلاب من دوالها (skills)، وكل ما عداها من دوال period_* في القاعدة. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { LoadingState, Notice } from '../../components/ui'
import { addDays, num, parseLocal, todayISO } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { useToast } from '../../pages/admin/shared'
import { PARTS, QShow, call, fn } from './GoalPlan'
import type { G, L, Pv, S } from './GoalPlan'
import { Tx } from './item'
import './paths-staff.css'

type Kind = 'lesson' | 'review' | 'test' | 'none'
export interface Row { class: number; real: number; cname: string; subject: number; sname: string; week: number; day: string; period: number; exam: boolean; log: { kind: Kind; goals: string[]; note: string | null; at: string } | null; from: number; to: number }
interface Test { id: number; kind: 'daily' | 'unit'; title: string; after: string; held: string | null; given: string | null; marked: string | null; due: string | null; max: number | null; ready: boolean; marks: Record<string, number | null> }
interface Kid { id: number; name: string; n: number }
interface Hw { id: number; title: string; due: string; said: number[] }
interface Info { unit: number | null; next: string; students: Kid[]; tests: Test[]; extra: { id: number; title: string; max: number; n: number }[]; given: { id: number; title: string; due: string }[]; hw: Hw[] }
export interface Open { id: number; title: string; class: number; subject: number; cname: string; sname: string; held: string; late: boolean }
type HwSt = 'done' | 'partial' | 'redo' | 'not_done'

/** تُفتح قبل نهاية الحصة بكذا دقيقة، وتبقى بعدها كذا */
// eslint-disable-next-line react-refresh/only-export-components
export const EARLY = 5, AFTER = 10
// eslint-disable-next-line react-refresh/only-export-components
export const rpc = async <T,>(f: string, a: Record<string, unknown> = {}): Promise<T> => { const { data, error } = await supabase!.rpc(f, a); if (error) throw new Error(/fetch|network/i.test(error.message) ? 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.' : error.message); return data as T }
const ar = (s: string) => s.replace(/\d/g, (x) => num(+x))
// eslint-disable-next-line react-refresh/only-export-components
export const clock = (m: number) => ar(`${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')}`)
// eslint-disable-next-line react-refresh/only-export-components
export const wd = (d: string) => { const x = parseLocal(d); return `${x.toLocaleDateString('ar', { weekday: 'long' })} ${num(x.getDate())}/${num(x.getMonth() + 1)}` }
const dayT = (d: string) => d === todayISO() ? 'اليوم' : wd(d)
// eslint-disable-next-line react-refresh/only-export-components
export const ORD = ['', 'الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة']
const key = (r: Row) => `${r.day}|${r.period}|${r.class}`
const min = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5)
/** علامة مكتوبة بأرقام عربية أو إنجليزية */
const mark = (v: string) => { const s = v.trim().replace(/[٠-٩]/g, (x) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(x))).replace(/[٫،,]/g, '.'); return s === '' ? null : /^\d+(\.\d+)?$/.test(s) ? +s : NaN }

/* eslint-disable @typescript-eslint/no-explicit-any */
/** وقت كل حصة من الجرس، ومنه بداية اليوم الخاصة واليوم الاستثنائي */
function times(S: any, w: any, r: { day: string; period: number; real: number }): [number, number] {
  const d = Math.round((parseLocal(r.day).getTime() - parseLocal(w.week_start).getTime()) / 86400_000), g = w.special?.[d]?.groups?.find((x: any) => x.classIds?.includes(r.real) && x.mode !== 'activity')
  let t = min(g?.start ?? w.day_starts?.[d] ?? S.start_time)
  const ev = g ? null : w.day_events?.[d]; if (ev?.at === 'start' && !ev.inline) t = Math.max(t, min(ev.from ?? w.day_starts?.[d] ?? S.start_time) + ev.minutes) // فعالية أول اليوم تؤخّر الحصص
  for (let p = 1; ; p++) {
    const len = g ? g.minutes : S.period_lengths?.[p - 1] || S.period_minutes
    if (p === r.period) return [t, t + len]
    const br = g ? (g.breakAfter === p ? g.breakMinutes : 0) : (S.breaks ?? []).find((x: any) => x.after === p)?.minutes
    t += len + (br || (g ? 0 : S.passing_minutes ?? 0))
  }
}
const board = async (from: string, to: string): Promise<Row[]> => withTimes((await rpc<Omit<Row, 'from' | 'to'>[]>('period_board', { p_from: from, p_to: to })).filter((r) => !r.exam))
// eslint-disable-next-line react-refresh/only-export-components
export async function withTimes<T extends { week: number; day: string; period: number; real: number }>(l: T[]): Promise<(T & { from: number; to: number })[]> {
  if (!l.length) return []
  const [s, w] = await Promise.all([supabase!.from('tt_settings').select('*').eq('id', 1).maybeSingle(), supabase!.from('tt_weeks').select('id, week_start, day_starts, day_events, special').in('id', [...new Set(l.map((r) => r.week))])])
  if (s.error || w.error || !s.data) throw new Error('تعذّر تحميل أوقات الحصص.')
  return l.flatMap((r) => { const k = (w.data as any[]).find((x) => x.id === r.week); if (!k) return []; const [a, b] = times(s.data, k, r); return [{ ...r, from: a, to: b }] })
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/** preview: للإدارة، تجرّب أي حصة من الأسبوع بلا انتظار وقتها */
export function PeriodDesk({ preview }: { preview?: boolean }) {
  const [rows, setRows] = useState<Row[] | null>(null), [tests, setTests] = useState<Open[]>([]), [err, setErr] = useState(''), [sel, setSel] = useState<string | null>(null), [tsel, setTsel] = useState<number | null>(null), [now, setNow] = useState(() => new Date())
  const load = useCallback(async () => { try { const t = todayISO(), [a, b] = await Promise.all([board(addDays(t, preview ? -3 : -13), preview ? addDays(t, 7) : t), rpc<Open[]>('period_late')]); setRows(a); setTests(b); setErr('') } catch (e) { setErr((e as Error).message) } }, [preview])
  useEffect(() => { load(); const f = () => { setNow(new Date()); if (!document.hidden) load() }, i = setInterval(() => setNow(new Date()), 15_000); document.addEventListener('visibilitychange', f); return () => { clearInterval(i); document.removeEventListener('visibilitychange', f) } }, [load])
  if (err) return preview ? <Notice tone="warn">{err}</Notice> : null
  if (!rows) return preview ? <LoadingState rows={3} /> : null
  if (!rows.length) return preview ? <Notice>لا حصص منشورة في جدول هذا الأسبوع.</Notice> : null
  const m = now.getHours() * 60 + now.getMinutes(), t = todayISO(now), mine = rows.filter((r) => r.day === t)
  const live = mine.filter((r) => m >= r.to - EARLY && m < r.to + AFTER), active = live.find((r) => !r.log) ?? live[live.length - 1], inClass = preview ? undefined : mine.find((r) => m >= r.from && m < r.to - EARLY)
  const wait = rows.filter((r) => !r.log && (r.day < t || (r.day === t && m >= r.to + AFTER))), next = mine.find((r) => m < r.from), picked = rows.find((r) => key(r) === sel)
  const done = () => { setSel(null); load() }
  const test = tests.find((x) => x.id === tsel)
  if (preview) return <div className="pd">
    <div className="chips">{rows.map((r) => <button key={key(r)} type="button" className="mg-pick mg-chip" aria-pressed={sel === key(r)} onClick={() => setSel(sel === key(r) ? null : key(r))}>{r.log ? '✓ ' : ''}{r.sname}، {wd(r.day)}، الحصة {num(r.period)}</button>)}</div>
    {picked ? <Fill key={key(picked)} r={picked} onDone={load} head={`انتهت الحصة ${ORD[picked.period]}`} /> : <p className="muted">اختر حصة لترى ما يظهر للمعلمة عند نهايتها. وما تسجّله هنا ينزل للصف التجريبي وحده.</p>}</div>
  // وقت الحصة: الشاشة مغلقة، إلا إن كانت مهلة الحصة السابقة قائمة ولم تُغلق
  if (inClass && !(active && !active.log)) return <section className="pd"><div className="ps-say pd-lock"><b>الحصة {ORD[inClass.period]}: {inClass.cname}، {inClass.sname}</b><p>الشاشة مغلقة وقت الحصة. تُفتح الساعة {clock(inClass.to - EARLY)}، قبل نهايتها بخمس دقائق.</p></div></section>
  const cur = picked ?? active
  return <section className="pd">
    {test ? <TestMarks o={test} onClose={() => { setTsel(null); load() }} /> : cur ? <Fill key={key(cur)} r={cur} onDone={done} onBack={picked && picked !== active ? () => setSel(null) : undefined} head={cur.day !== t ? `${wd(cur.day)}، الحصة ${ORD[cur.period]}` : m < cur.to ? `الحصة ${ORD[cur.period]} تنتهي الساعة ${clock(cur.to)}` : `انتهت الحصة ${ORD[cur.period]}${active === cur ? `. الشاشة مفتوحة حتى ${clock(cur.to + AFTER)}` : ''}`} />
      : next ? <Next r={next} /> : null}
    {!test && !picked && (wait.length > 0 || tests.length > 0) && <div className="ps-st pd-wait"><h3>بانتظارك</h3>
      {wait.map((r) => <div key={key(r)} className="ps-task"><span><b>{r.cname}، {r.sname}</b><small className="muted"> {dayT(r.day)}، الحصة {ORD[r.period]}</small></span><button type="button" className="btn btn-primary btn-sm" onClick={() => setSel(key(r))}>أكمليها</button></div>)}
      {tests.map((x) => <div key={x.id} className="ps-task"><span><b>{ar(x.title)}: {x.cname}، {x.sname}</b><small className={x.late ? 'pd-late' : 'muted'}> {x.late ? 'متأخر' : 'بانتظار التصحيح'}، أُعطي {wd(x.held)}</small></span><button type="button" className="btn btn-primary btn-sm" onClick={() => setTsel(x.id)}>أدخلي العلامات</button></div>)}</div>}
  </section>
}
/** قبل الحصة: موعدها، وفكرة أول خمس دقائق إن وُجدت */
function Next({ r }: { r: Row }) {
  const [st, setSt] = useState<S[]>([])
  useEffect(() => { let on = true; rpc<Info>('period_info', { p_class: r.class, p_subject: r.subject, p_day: r.day }).then((i) => i.unit ? goals(i.unit, r.class) : []).then((x) => on && setSt(x)).catch(() => {}); return () => { on = false } }, [r.class, r.subject, r.day])
  return <><div className="ps-say"><b>حصتك القادمة: {r.cname}، {r.sname}</b><p>الحصة {ORD[r.period]}، الساعة {clock(r.from)}</p></div><Idea st={st} cls={r.class} /></>
}
const goals = async (unit: number, cls: number) => (await Promise.all(PARTS[unit].map((g) => call<L>({ action: 't_list', class: cls }, g)))).flatMap((x) => x.stations ?? []).sort((a, b) => a.id - b.id)

/** الفكرة التي علق فيها أكبر عدد، واحدة فقط في كل حصة */
function Idea({ st, cls, onDone }: { st: S[]; cls: number; onDone?: (g: string, students: number[]) => Promise<void> }) {
  const [pv, setPv] = useState<Pv | null>(null), [busy, setBusy] = useState(false)
  const top = useMemo(() => { const l: { g: G; idea: string; who: { id: number; name: string }[] }[] = []
    for (const g of st.flatMap((s) => s.goals)) for (const k of g.stuck) for (const i of k.ideas) { const o = l.find((x) => x.g.id === g.id && x.idea === i); if (o) o.who.push({ id: k.student, name: k.name }); else l.push({ g, idea: i, who: [{ id: k.student, name: k.name }] }) }
    return l.sort((a, b) => b.who.length - a.who.length)[0] }, [st])
  const gid = top?.g.id
  useEffect(() => { setPv(null); if (gid && !onDone) call<Pv>({ action: 't_preview', goal: gid, class: cls }, gid).then(setPv).catch(() => {}) }, [gid, cls]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!top) return null
  const q = pv?.ideas.find((i) => i.n === top.idea)?.qs[1] ?? pv?.ideas.find((i) => i.n === top.idea)?.qs[0], en = parseInt(top.g.id) >= 11 && parseInt(top.g.id) <= 14
  return <div className="ps-st gp-stuck"><h3>{onDone ? 'هل شرحتِ هذه الفكرة في أول الحصة؟' : 'ابدئي بخمس دقائق'}</h3>
    <p><b>{top.idea}</b><br /><small className="muted">{top.g.t}. علق فيها: {top.who.map((w) => w.name).join('، ')}</small></p>
    {q && <div className="gp-q pt-light"><small className="muted">سؤال جاهز للوح</small><b dir="auto"><Tx t={q.q.q} /></b><QShow q={q.q} sol={q.sol} en={en} /></div>}
    {onDone && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => { setBusy(true); onDone(top.g.id, top.who.map((w) => w.id)).finally(() => setBusy(false)) }}>شرحتها</button>}</div>
}

const NONE: [Kind, string][] = [['review', 'مراجعة'], ['test', 'اختبار'], ['none', 'لم تُعطَ']]
export function Fill({ r, head, onDone, onBack }: { r: Row; head: string; onDone: () => void; onBack?: () => void }) {
  const toast = useToast(), [i, setI] = useState<Info | null>(null), [st, setSt] = useState<S[] | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const [pick, setPick] = useState<string[]>([]), [kind, setKind] = useState<Kind | null>(null), [note, setNote] = useState(r.log?.note ?? ''), [more, setMore] = useState(0), [add, setAdd] = useState<'mark' | 'hw' | null>(null), [edit, setEdit] = useState(false)
  const load = useCallback(async () => { try { const x = await rpc<Info>('period_info', { p_class: r.class, p_subject: r.subject, p_day: r.day }); setI(x); setSt(x.unit ? await goals(x.unit, r.class) : []); setErr('') } catch (e) { setErr((e as Error).message) } }, [r.class, r.subject, r.day])
  useEffect(() => { load() }, [load])
  const run = async (f: () => Promise<unknown>, ok: string, re = true) => { setBusy(true); try { await f(); toast.ok(ok); if (re) await load(); return true } catch (e) { toast.fail(e); return false } finally { setBusy(false) } }
  const base = (s: S) => s.goals.filter((g) => !g.star), closed = r.log && !edit
  const at = st ? Math.max(0, st.findIndex((s) => base(s).some((g) => !g.at))) : 0, all = !!st?.length && st.every((s) => base(s).every((g) => g.at)), mineG = (g: string) => !!r.log?.goals.includes(g)
  const show = st?.filter((s, k) => (!all && k >= at && k <= at + more) || base(s).some((g) => mineG(g.id))) ?? []
  const send = () => run(async () => {
    const by: Record<string, string[]> = {}; pick.forEach((g) => { (by[fn(g)] ??= []).push(g) })
    for (const l of Object.values(by)) await call({ action: 't_open', goals: l, class: r.class }, l[0])
    await rpc('period_close', { p_class: r.class, p_subject: r.subject, p_day: r.day, p_period: r.period, p_kind: pick.length ? 'lesson' : kind ?? r.log?.kind ?? 'lesson', p_goals: pick, p_note: note || null })
  }, pick.length ? 'سُجّلت الحصة، ونزلت المهارات للطلاب' : 'سُجّلت الحصة', false).then((ok) => { if (ok) { setPick([]); setEdit(false); onDone(); load() } })
  const title = <div className="ps-say pd-h">{onBack && <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>رجوع</button>}<b>{r.cname}، {r.sname}</b><p>{head}</p></div>
  if (err) return <>{title}<Notice tone="warn">{err} <button type="button" className="btn btn-ghost btn-sm" onClick={load}>حاولي مرة أخرى</button></Notice></>
  if (!i || !st) return <>{title}<LoadingState rows={4} /></>
  const names = st.flatMap((s) => s.goals).filter((g) => mineG(g.id)).map((g) => g.t)
  const can = pick.length > 0 || !!kind || !i.unit || (edit && !!r.log)
  return <>
    {title}
    {closed && <div className="ps-st pd-ok"><b>✓ سُجّلت هذه الحصة</b><span>{names.length ? names.join('، ') : r.log!.note || NONE.find(([k]) => k === r.log!.kind)?.[1] || 'حصة عادية'}</span><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(true)}>أضيفي أو عدّلي</button></div>}
    {!closed && <Idea st={st} cls={r.class} onDone={async (g, who) => { await run(async () => { for (const s of who) await call({ action: 't_explained', class: r.class, goal: g, student: s }, g) }, 'عادت إليهم أسئلة جديدة على الفكرة نفسها') }} />}
    {!closed && <div className="ps-st pd-g"><h3>{i.unit ? 'ماذا شرحتِ في هذه الحصة؟' : 'ماذا أعطيتِ في هذه الحصة؟'}</h3>
      {!i.unit && <input className="input" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} aria-label="موضوع الحصة" placeholder="اختياري، مثال: درس آداب المجلس" />}
      {show.map((s) => <div key={s.id}><h4 className="gp-sub">{s.title}</h4><ul className="gp-l">{base(s).map((g) => <li key={g.id}><label><input type="checkbox" checked={!!g.at || pick.includes(g.id)} disabled={busy || !!g.at} onChange={() => { setKind(null); setPick(pick.includes(g.id) ? pick.filter((x) => x !== g.id) : [...pick, g.id]) }} /><span><b>{g.t}</b>{g.at && <small className="muted">{mineG(g.id) ? 'في هذه الحصة' : 'شُرح من قبل'}</small>}</span></label></li>)}</ul></div>)}
      {all && <p className="muted">شُرحت أهداف الوحدة كلها.</p>}
      {!all && at + more < st.length - 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMore(more + 1)}>وشرحتِ من الدرس التالي أيضًا؟</button>}
      {i.unit && !pick.length && <div className="pd-k"><span className="muted">لا أهداف جديدة؟</span>{NONE.map(([k, n]) => <button key={k} type="button" className="mg-pick mg-chip" aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)}>{n}</button>)}</div>}
    </div>}
    {i.hw.map((h) => <HwCheck key={h.id} h={h} kids={i.students} busy={busy} save={(x) => run(() => rpc('period_hw_check', { p_id: h.id, p_st: x }), 'سُجّل فحص الواجب')} />)}
    <Tests r={r} i={i} busy={busy} run={run} />
    <div className="ps-st pd-more"><div className="chips"><button type="button" className="btn btn-ghost" aria-expanded={add === 'mark'} onClick={() => setAdd(add === 'mark' ? null : 'mark')}>علامة قراءة أو إملاء أو تسميع</button><button type="button" className="btn btn-ghost" aria-expanded={add === 'hw'} onClick={() => setAdd(add === 'hw' ? null : 'hw')}>واجب على الدفتر</button></div>
      {i.extra.map((x) => <small key={x.id} className="muted">✓ {x.title}: نزلت علامات {num(x.n)} من {num(i.students.length)}</small>)}{i.given.map((x) => <small key={x.id} className="muted">✓ الواجب: {x.title}، يُفحص {wd(x.due)}</small>)}
      {add === 'mark' && <Extra kids={i.students} busy={busy} save={(k, max, l) => run(() => rpc('period_marks', { p_class: r.class, p_subject: r.subject, p_day: r.day, p_kind: k, p_max: max, p_marks: l }), 'حُفظت العلامات').then((ok) => ok && setAdd(null))} />}
      {add === 'hw' && <NewHw next={i.next} from={r.day} busy={busy} save={(t, mn, due) => run(() => rpc('period_hw_add', { p_class: r.class, p_subject: r.subject, p_day: r.day, p_title: t, p_minutes: mn, p_due: due }), 'نزل الواجب للطلاب').then((ok) => ok && setAdd(null))} />}</div>
    {!closed && <button type="button" className="btn btn-primary gp-go" disabled={busy || !can} onClick={send}>{!can ? 'ضعي صحًّا على ما شرحتِه' : 'أنهيت الحصة'}</button>}
    {toast.node}
  </>
}
/** اختبارات الخطة: موعدها، ثم «أُعطي»، ثم علاماتها */
function Tests({ r, i, busy, run }: { r: Row; i: Info; busy: boolean; run: (f: () => Promise<unknown>, ok: string) => Promise<boolean> }) {
  const [form, setForm] = useState<number | null>(null), [day, setDay] = useState('')
  const wait = i.tests.filter((t) => t.given && !t.marked), next = i.tests.find((t) => !t.given), last = [...i.tests].reverse().find((t) => t.marked && t.held && t.held >= addDays(r.day, -7)), l = [...wait, ...(last ? [last] : []), ...(next ? [next] : [])]
  if (!l.length) return null
  const step = (t: Test, s: string, d: string | null, ok: string) => run(() => rpc('period_test', { p_id: t.id, p_step: s, p_day: d }), ok)
  return <>{l.map((t) => { const book: ReactNode = <form className="pd-b" onSubmit={(e) => { e.preventDefault(); step(t, 'book', day || t.held, 'حُجز يوم الاختبار') }}><label>يوم الاختبار <input className="input" type="date" min={todayISO()} value={day || t.held || ''} onChange={(e) => setDay(e.target.value)} /></label><button className="btn btn-ghost btn-sm" disabled={busy || !(day || t.held)}>احجزي اليوم</button></form>
    const now = <><button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => step(t, 'given', r.day, 'سُجّل، وهو الآن بانتظار التصحيح')}>أُعطي في هذه الحصة</button>{book}</>
    // لم يحن وقته ولم يُحجز: سطر واحد فقط
    if (!t.given && !t.ready && !t.held) return <details key={t.id} className="ps-st pd-t pd-n"><summary>القادم في الخطة: {ar(t.title)} بعد درس «{t.after}»</summary>{now}</details>
    return <div key={t.id} className="ps-st pd-t"><div className="ps-sth"><h3>{ar(t.title)}</h3><span className="pi-state">{t.marked ? 'نزلت العلامات' : t.given ? (t.due! < todayISO() ? 'متأخر' : 'بانتظار التصحيح') : t.held ? `يوم ${wd(t.held)}` : t.ready ? 'حان وقته' : 'لم يحن وقته'}</span></div>
      <small className="muted">{t.given ? `أُعطي ${wd(t.held!)}${t.marked ? '' : `، والعلامات قبل نهاية ${wd(t.due!)}`}` : `في الخطة بعد درس «${t.after}»`}</small>
      {t.given ? (form === t.id ? <Marks kids={i.students} max={t.max ?? 10} init={t.marks} busy={busy} save={(max, m) => run(() => rpc('period_marks', { p_class: r.class, p_subject: r.subject, p_day: t.held, p_kind: 'daily', p_max: max, p_marks: m, p_test: t.id }), 'نزلت العلامات في دفتر العلامات').then((ok) => ok && setForm(null))} /> : <div className="chips"><button type="button" className={`btn btn-sm ${t.marked ? 'btn-ghost' : 'btn-primary'}`} onClick={() => setForm(t.id)}>{t.marked ? 'عدّلي العلامات' : 'أدخلي العلامات'}</button>{!t.marked && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => step(t, 'clear', null, 'تم التراجع')}>تراجع</button>}</div>)
        : now}</div> })}</>
}
/** علامات اختبار من قائمة «بانتظارك»، دون فتح حصة */
export function TestMarks({ o, onClose }: { o: Open; onClose: () => void }) {
  const toast = useToast(), [i, setI] = useState<Info | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { rpc<Info>('period_info', { p_class: o.class, p_subject: o.subject, p_day: o.held }).then(setI).catch((e) => setErr(e.message)) }, [o.class, o.subject, o.held])
  return <><div className="ps-say pd-h"><button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>رجوع</button><b>{ar(o.title)}</b><p>{o.cname}، {o.sname}، أُعطي {wd(o.held)}</p></div>
    {err ? <Notice tone="warn">{err}</Notice> : !i ? <LoadingState rows={3} /> : <div className="ps-st"><Marks kids={i.students} max={10} init={{}} busy={busy} save={(max, m) => { setBusy(true); rpc('period_marks', { p_class: o.class, p_subject: o.subject, p_day: o.held, p_kind: 'daily', p_max: max, p_marks: m, p_test: o.id }).then(onClose).catch((e) => { toast.fail(e); setBusy(false) }) }} /></div>}{toast.node}</>
}
/** علامة واحدة لكل طالب. الفارغ يبقى فارغًا */
function Marks({ kids, max: m0, init, busy, save, count }: { kids: Kid[]; max: number; init: Record<string, number | null>; busy: boolean; save: (max: number, m: Record<number, number | null>) => void; count?: boolean }) {
  const [max, setMax] = useState(String(m0)), [v, setV] = useState<Record<number, string>>(() => Object.fromEntries(kids.map((k) => [k.id, init[k.id] == null ? '' : String(init[k.id])])))
  const M = mark(max), bad = (id: number) => { const x = mark(v[id] ?? ''); return x !== null && (Number.isNaN(x) || (!!M && x > M)) }, n = kids.filter((k) => mark(v[k.id] ?? '') !== null).length, ok = !!M && n > 0 && !kids.some((k) => bad(k.id))
  const most = Math.max(...kids.map((k) => k.n), 0)
  return <form className="pd-m" onSubmit={(e) => { e.preventDefault(); if (ok) save(M!, Object.fromEntries(kids.map((k) => [k.id, mark(v[k.id] ?? '')]))) }}>
    <label className="pd-mx">العلامة من <input className="input" inputMode="decimal" value={max} onChange={(e) => setMax(e.target.value)} /></label>
    {kids.map((k) => <label key={k.id} className={bad(k.id) ? 'bad' : ''}><span>{k.name}{count && <small className="muted">{k.n ? `علاماته حتى الآن: ${num(k.n)}` : 'بلا علامات بعد'}{k.n < most ? '، أقل من غيره' : ''}</small>}</span><input className="input" inputMode="decimal" aria-invalid={bad(k.id)} value={v[k.id] ?? ''} onChange={(e) => setV({ ...v, [k.id]: e.target.value })} /></label>)}
    {kids.some((k) => bad(k.id)) && <small className="pd-late">{M ? `اكتبي رقمًا لا يزيد على ${ar(String(M))}.` : 'اكتبي العلامة الكلية أولًا.'}</small>}
    <button className="btn btn-primary" disabled={busy || !ok}>احفظي العلامات{n && n < kids.length ? ` (${num(n)} من ${num(kids.length)})` : ''}</button></form>
}
const EX: [string, string][] = [['reading', 'قراءة'], ['dictation', 'إملاء'], ['recitation', 'تسميع']]
function Extra({ kids, busy, save }: { kids: Kid[]; busy: boolean; save: (k: string, max: number, m: Record<number, number | null>) => void }) {
  const [k, setK] = useState('')
  return <div className="pd-x"><div className="chips">{EX.map(([id, n]) => <button key={id} type="button" className="mg-pick mg-chip" aria-pressed={k === id} onClick={() => setK(id)}>{n}</button>)}</div>{k && <Marks key={k} count kids={kids} max={10} init={{}} busy={busy} save={(max, m) => save(k, max, m)} />}</div>
}
function NewHw({ next, from, busy, save }: { next: string; from: string; busy: boolean; save: (t: string, m: number, due: string) => void }) {
  const [t, setT] = useState(''), [m, setM] = useState(10), [due, setDue] = useState(next)
  return <form className="pd-x" onSubmit={(e) => { e.preventDefault(); save(t, m, due) }}><input className="input" maxLength={150} value={t} onChange={(e) => setT(e.target.value)} aria-label="الواجب" placeholder="مثال: صفحة ١٤، السؤالان ٢ و٣" autoFocus />
    <div className="pd-k"><span className="muted">الوقت المتوقع بالدقائق</span>{[5, 10, 15, 20, 30].map((x) => <button key={x} type="button" className="mg-pick mg-chip" aria-pressed={m === x} onClick={() => setM(x)}>{num(x)}</button>)}</div>
    <label className="pd-mx">يُفحص يوم <input className="input" type="date" min={addDays(from, 1)} value={due} onChange={(e) => setDue(e.target.value)} /></label>
    <button className="btn btn-primary" disabled={busy || t.trim().length < 3 || !due}>أنزلي الواجب للطلاب</button></form>
}
const HST: [HwSt, string][] = [['done', 'أنجز'], ['partial', 'مع تقصير'], ['redo', 'يعيده'], ['not_done', 'لم ينجز']]
/** الكل «أنجز» من البداية، والمعلمة تغيّر الاستثناء ثم تؤكّد. ولا يُحسب شيء قبل التأكيد */
function HwCheck({ h, kids, busy, save }: { h: Hw; kids: Kid[]; busy: boolean; save: (x: Record<number, HwSt>) => void }) {
  const [v, setV] = useState<Record<number, HwSt>>({})
  return <div className="ps-st pd-hw"><h3>فحص الواجب</h3><p className="muted">{h.title}</p>{kids.map((k) => <div key={k.id} className="pd-hk"><span><b>{k.name}</b><small className="muted">{h.said.includes(k.id) ? 'يقول إنه أنجزه' : 'لم يضغط «أنجزته»'}</small></span><div role="group" aria-label={k.name}>{HST.map(([s, n]) => <button key={s} type="button" className={s} aria-pressed={(v[k.id] ?? 'done') === s} onClick={() => setV({ ...v, [k.id]: s })}>{n}</button>)}</div></div>)}
    <button type="button" className="btn btn-primary" disabled={busy} onClick={() => save(Object.fromEntries(kids.map((k) => [k.id, v[k.id] ?? 'done'])) as Record<number, HwSt>)}>رأيت الدفاتر، تأكيد</button><small className="muted">«يعيده» و«لم ينجز» يعودان إلى قائمة الطالب.</small></div>
}
