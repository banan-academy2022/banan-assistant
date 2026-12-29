/** 🎯 لوحة التجربة (للإدارة): مهمة كل يوم لكل طالب، ومتابعة الإنجاز والأخطاء والمشكلات. والخطة الجاهزة لكل صف.
 *  المهمة التالية يقررها المحرّك في قاعدة البيانات (pilot_fill) حسب أداء الطالب، والإدارة تضيف أو تلغي أو تثبّت المستوى. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { ConfirmDialog, EmptyState, LoadingState, Notice, Tabs } from '../../components/ui'
import { addDays, num, parseLocal } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { loadAcademic, today, useLoader, useToast } from '../../pages/admin/shared'
import { accounts } from '../../data/api'
import { accountsApi } from '../students/api'
import type { Credential } from '../students/api'
import { useTracks } from '../core/tracks'
import { Tx } from './item'
import { TalkPlan, talkClasses } from './TalkPlan'
import { CoursePlan } from './CoursePlan'
import { TrackPlan, trackClasses } from './TrackPlan'
import { GOAL_UNITS, GoalPlan } from './GoalPlan'
import { UNITS, unitIn } from './units'
import { Watch } from './Watch'
import { PeriodDesk } from './PeriodDesk'
import { ReadTest } from './ReadTest'
import { AutoTeach } from './AutoTeach'
import type { PlanTrack } from './TrackPlan'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any
interface PTask { id: number; student_id: number; day: string; kind: string; station_id: number | null; level: string | null; why: string | null; auto: boolean; feel: string | null; done_at: string | null; correct: number | null; total: number | null; stars: number | null; secs: number | null; tries: number; late: boolean; wrong: { c: string | null; q: string }[]; title: string | null }
interface Issue { id: number; student_id: number | null; source: string; station_id: number | null; body: string; place: string | null; fixed_at: string | null; created_at: string }
interface PStudent { student_id: number; active: boolean; auto: boolean; tier: string | null; per_day: number }
interface Unit { id: number; title: string; subject_id: number; grade_level: number; sort: number }
interface Station { id: number; unit_id: number; title: string; sort: number; aloud: unknown }
const sb = () => supabase!
async function q<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(/row-level|permission/i.test(error.message) ? 'لا تملك صلاحية تنفيذ هذا الإجراء.' : /pilot_tasks_one/.test(error.message) ? 'هذه المهمة موجودة في اليوم نفسه.' : error.message)
  return data as T
}
const LV: Record<string, string> = { review: 'مراجعة للامتحان', learn: 'فهم الفكرة', aloud: 'قراءة جهرية', easy: 'تدريب سهل', medium: 'تدريب متوسط', hard: 'تدريب تحدٍّ', quiz: 'كويز الدرس', support: 'تدريب دعم', champ: 'أسئلة أعمق' }
const TRACK: Record<string, string> = { talk: 'محادثة الإنجليزية', write: 'التعبير المتدرّج', mental: 'الحساب الذهني', lit: 'لغتي المتقدّمة', spelling: 'القراءة والإملاء' }
const TIER: Record<string, string> = { support: 'يحتاج دعمًا', core: 'متوسط', challenge: 'متقدّم' }
const UP: Record<string, number> = { support: 0, core: 1, challenge: 2 }
const GOAL: Record<string, string> = { support: 'هدفه: الحد الكافي، نجمة في السهل والمتوسط و٣ من ٥ في الكويز', core: 'هدفه: إتقان المتوسط، ثم التحدي', challenge: 'هدفه: التعمّق في المحطة نفسها بأسئلة أصعب، ولا ينفتح له درس قبل أن تشرحه المعلمة' }
const FEEL: Record<string, string> = { easy: 'قال: سهلة', ok: 'قال: مناسبة', hard: 'قال: صعبة' }
const SRC: Record<string, string> = { student: 'كتبها الطالب', auto: 'عطل سجّله النظام', help: 'يحتاج شرحًا', admin: 'ملاحظة الإدارة' }
const dateAr = (d: string, long = true) => parseLocal(d).toLocaleDateString('ar-EG', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric' })
const localDay = (t: string) => new Date(t).toLocaleDateString('en-CA')
const isOff = (d: string) => [0, 5].includes(parseLocal(d).getDay()) // الأحد والجمعة عطلة
const mins = (s: number) => (s < 60 ? `${num(s)} ثانية` : `${num(Math.round(s / 60))} دقيقة`)

/** ما نزل من المعلمات لهؤلاء الطلاب: واجبات ورقية ومهام إلكترونية، في يوم موعدها */
interface Other { id: string; student: number; title: string; from: string; to: string; done: string | null; note: string }
async function fromTeachers(ids: number[]): Promise<Other[]> {
  if (!ids.length) return []
  const from = addDays(today(), -30)
  const [st, cl] = await Promise.all([q<Any[]>(sb().from('students').select('id, class_id').in('id', ids)), q<Any[]>(sb().from('classes').select('id, grade_level, status'))])
  const target = (c: number) => (cl.some((x) => x.id === c) ? [c] : [])
  const cids = [...new Set(st.flatMap((s) => target(s.class_id)))]
  const [hw, dn, as] = await Promise.all([
    cids.length ? q<Any[]>(sb().from('homework').select('id, class_id, title, assigned_date, due_date, subjects(name)').in('class_id', cids).eq('status', 'active').gte('due_date', from)) : [],
    q<Any[]>(sb().from('homework_done').select('*').in('student_id', ids)),
    q<Any[]>(sb().from('assignment_students').select('student_id, assignments(id, title, opens_at, closes_at, status, created_at, subjects(name))').in('student_id', ids)),
  ])
  const aids = [...new Set(as.map((a) => a.assignments?.id).filter(Boolean))], subs = aids.length ? await q<Any[]>(sb().from('submissions').select('assignment_id, student_id, submitted_at, score, max_score').in('student_id', ids).in('assignment_id', aids)) : []
  return [
    ...st.flatMap((s) => hw.filter((h) => target(s.class_id).includes(h.class_id)).map((h) => ({ id: `h${h.id}`, student: s.id, title: h.title, from: h.assigned_date, to: h.due_date, done: dn.find((x) => x.homework_id === h.id && x.student_id === s.id)?.done_at ?? null, note: `واجب ورقي · ${h.subjects?.name ?? ''}` }))),
    ...as.filter((a) => a.assignments && localDay(a.assignments.created_at) >= from).map((a) => { const z = a.assignments, s = subs.find((x) => x.assignment_id === z.id && x.student_id === a.student_id); return { id: `a${z.id}`, student: a.student_id, title: z.title, from: localDay(z.opens_at), to: z.closes_at ? localDay(z.closes_at) : today(), done: s?.submitted_at ?? null, note: `مهمة إلكترونية · ${z.subjects?.name ?? ''}${s?.submitted_at && s.max_score ? ` · ${num(s.score ?? 0)} من ${num(s.max_score)}` : ''}` } }),
  ]
}
/** صندوق المعلمة: من يحتاج شرحًا، وبأي فكرة، وما أسئلته، وكيف تُشرح */
interface InRow extends Omit<ErrRow, 'concept' | 'state' | 'last_at'> { kind: 'concept' | 'help' | 'aloud'; ref: number | null; student: string; class: string | null; station: string; concept: string | null; body: string | null; at: string }
export function TeacherInbox({ onAloud }: { onAloud: () => void }) {
  const toast = useToast()
  const [rows, setRows] = useState<InRow[] | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const load = useCallback(() => q<InRow[]>(sb().rpc('path_inbox')).then(setRows).catch((e) => setErr(e.message)), [])
  useEffect(() => { load() }, [load])
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!rows) return <LoadingState rows={4} />
  const go = async (f: PromiseLike<{ data: unknown; error: { message: string } | null }>, m: string) => { setBusy(true); try { await q(f); toast.ok(m); await load() } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  const who = [...new Set(rows.map((r) => r.student_id))]
  return (
    <div className="ps">
      <section className="ps-say"><b>{rows.length ? `يحتاجون إلى متابعة: ${num(who.length)}` : 'لا أحد يحتاج إلى متابعة الآن'}</b>{!rows.length && <p>يصلك تنبيه عندما يتكرر خطأ طالب في فكرة رغم إعادتها عليه.</p>}</section>
      {who.map((id) => { const l = rows.filter((r) => r.student_id === id); return <section key={id} className="ps-st"><div className="ps-sth"><h3>{l[0].student}</h3><span className="muted">{l[0].class}</span></div>
        {l.map((r) => r.kind === 'concept' ? <ErrorRow key={`${r.station_id}${r.concept}`} r={{ ...r, concept: r.concept!, state: 'teacher', last_at: r.at }} where={r.station} done={busy ? undefined : () => go(sb().rpc('path_explain', { p_student: id, p_station: r.station_id, p_concept: r.concept }), 'سيعيد النظام السؤال عنها للتأكد')} />
          : <div key={`${r.kind}${r.ref}`} className="pi-task"><div className="ps-sth"><b dir="auto">{r.kind === 'help' ? 'يحتاج إلى شرح الدرس كاملًا' : 'تسجيل قراءة ينتظر التصحيح'}: {r.station}</b>{r.kind === 'help' ? <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => go(sb().rpc('path_help_done', { p_issue: r.ref }), 'سيأخذ تدريبًا قصيرًا للتأكد')}>شُرح له</button> : <button type="button" className="btn btn-primary btn-sm" onClick={onAloud}>استمع وصحّح</button>}</div>{r.body && <small className="muted">{r.body.split('.')[0]}.</small>}</div>)}</section> })}
      {toast.node}
    </div>
  )
}
/** الأخطاء حسب من يتابعها: يعيدها النظام، أو تشرحها المعلمة */
export interface ErrRow { student_id: number; station_id: number; concept: string; wrong: number; rounds: number; state: 'fixed' | 'retry' | 'check' | 'teacher'; qs: { q: string; given: string | null; right: string | null; explain?: string | null }[] | null; last_at: string }
export const loadErrors = (ids: number[]) => ids.length ? q<ErrRow[]>(sb().rpc('path_errors', { p_students: ids })) : Promise.resolve([] as ErrRow[])
const TF: Record<string, string> = { true: 'صح', false: 'خطأ' }
export function ErrorRow({ r, who, where, done }: { r: ErrRow; who?: string; where?: string; done?: () => void }) {
  const say = (v: string | null) => (v == null ? '' : TF[v] ?? v)
  return <div className="pi-task"><div className="ps-sth"><b dir="auto">{who && `${who}: `}{r.concept}</b>{done && <button type="button" className="btn btn-primary btn-sm" onClick={done}>شُرحت له</button>}</div>
    <small className="muted">{where && `${where} · `}عدد الأخطاء: {num(r.wrong)} · في جولات: {num(r.rounds)}</small>
    {!!r.qs?.some((x) => x.explain) && <div className="pi-how"><b>نقاط الشرح</b><ul>{[...new Set(r.qs.map((x) => x.explain).filter(Boolean))].slice(0, 3).map((x) => <li key={x} dir="auto"><Tx t={x!} /></li>)}</ul></div>}
    {!!r.qs?.length && <details><summary>الأسئلة وإجاباته</summary><ul>{r.qs.map((x, i) => <li key={i} dir="auto"><Tx t={x.q} />{x.given != null && <><br /><small>أجاب: <Tx t={say(x.given)} /> · الصحيح: <Tx t={say(x.right)} /></small></>}</li>)}</ul></details>}</div>
}
interface Bad { id: number; station_id: number; level: string; q: string; answered: number; wrong: number }
function Errors({ rows, bad, tasks, ps, nameOf, stOf, busy, explain }: { rows: ErrRow[]; bad: Bad[]; tasks: PTask[]; ps: PStudent[]; nameOf: (id: number) => string; stOf: (id: number) => string; busy: boolean; explain: (r: ErrRow) => void }) {
  const by = (s: string[]) => rows.filter((r) => s.includes(r.state)), teach = by(['teacher']), again = by(['retry', 'check']), fixed = by(['fixed']).length
  // للإدارة: سؤال يخطئ فيه الجميع، وتخمين سريع، ومهام متراكمة
  const rush = tasks.filter((t) => t.kind === 'path' && t.total && t.secs != null && t.secs / t.total < 5 && (t.correct ?? 0) / t.total < 0.7 && t.day >= addDays(today(), -7))
  const late = ps.map((p) => ({ p, n: tasks.filter((t) => t.student_id === p.student_id && !t.done_at && t.day < today()).length })).filter((x) => x.n >= 2)
  const adm = bad.length + rush.length + late.length
  return (
    <section className="ps-st"><h3>الأخطاء: من يتابعها؟</h3>
      <div className="pi-err">
        <div><h4>يعيدها النظام ({num(again.length)})</h4><p className="muted">خطأ أول مرة: يعود إليه سؤال شبيه في جولاته التالية حتى يصيب.</p>{again.slice(0, 12).map((r) => <div key={`${r.student_id}${r.station_id}${r.concept}`} className="pi-line"><b dir="auto">{nameOf(r.student_id)}: {r.concept}</b><small className="muted">{stOf(r.station_id)}{r.state === 'check' ? ' · شُرحت، ويتأكد منها' : ''}</small></div>)}{fixed > 0 && <small>أخطأ فيها ثم أتقنها وحده: {num(fixed)}</small>}</div>
        <div><h4>للمعلمة ({num(teach.length)})</h4><p className="muted">تكرر الخطأ في الفكرة نفسها بجولتين أو أكثر رغم الإعادة.</p>{teach.map((r) => <ErrorRow key={`${r.student_id}${r.station_id}${r.concept}`} r={r} who={nameOf(r.student_id)} where={stOf(r.station_id)} done={busy ? undefined : () => explain(r)} />)}</div>
        <div><h4>للإدارة ({num(adm)})</h4><p className="muted">ما لا يحله الشرح: سؤال قد يكون غير واضح، أو تخمين، أو مهام متراكمة.</p>
          {bad.map((x) => <div key={x.id} className="pi-line"><b dir="auto"><Tx t={x.q} /></b><small className="muted">راجع السؤال: أخطأ فيه {num(x.wrong)} من {num(x.answered)} · {stOf(x.station_id)}</small></div>)}
          {rush.map((t) => <div key={t.id} className="pi-line"><b>{nameOf(t.student_id)}: يجيب بسرعة كبيرة</b><small className="muted">{num(t.total!)} أسئلة في {mins(t.secs!)}، وأصاب {num(t.correct ?? 0)} · {dateAr(t.day, false)}</small></div>)}
          {late.map(({ p, n }) => <div key={p.student_id} className="pi-line"><b>{nameOf(p.student_id)}: مهام لم تُنجز</b><small className="muted">{num(n)} مهام فات يومها</small></div>)}</div>
      </div></section>
  )
}
interface Tier { student_id: number; unit_id: number | null; tier: string; rounds: number }
interface LevelRow { id: number; student_id: number; unit_id: number | null; tier: string; prev: string | null; created_at: string }
/** ملخص يُقرأ في نصف دقيقة: ما حدث اليوم، وأين تتدخل */
function Summary({ day, tasks, ps, levels, errs, issues, nameOf, subjU }: { day: string; tasks: PTask[]; ps: PStudent[]; levels: LevelRow[]; errs: ErrRow[]; issues: Issue[]; nameOf: (id: number | null) => string; subjU: (id: number | null) => string }) {
  const of = (id: number) => tasks.filter((t) => t.student_id === id), busy = ps.filter((p) => of(p.student_id).length)
  const all = busy.filter((p) => of(p.student_id).every((t) => t.done_at)), none = busy.filter((p) => of(p.student_id).every((t) => !t.done_at && !t.tries)), names = (l: PStudent[]) => l.map((p) => nameOf(p.student_id)).join('، ')
  const now = day === today(), lv = levels.filter((r) => r.prev && localDay(r.created_at) === day), up = lv.filter((r) => UP[r.tier] > UP[r.prev!]), down = lv.filter((r) => UP[r.tier] < UP[r.prev!])
  const teach = now ? errs.filter((e) => e.state === 'teacher') : [], open = now ? issues.filter((i) => !i.fixed_at && i.source !== 'admin') : []
  const pts = tasks.filter((t) => t.total), c = pts.reduce((a, t) => a + (t.correct ?? 0), 0), n = pts.reduce((a, t) => a + t.total!, 0)
  const rows: [string, string][] = [
    ...(all.length ? [['good', `أنهوا كل مهامهم: ${names(all)}`] as [string, string]] : []),
    ...(none.length ? [['wait', `${now ? 'لم يبدؤوا بعد' : 'لم يعملوا'}: ${names(none)}`] as [string, string]] : []),
    ...(n ? [['', `صحة الإجابات: ${num(Math.round((c / n) * 100))}٪`] as [string, string]] : []),
    ...up.map((r) => ['good', `${nameOf(r.student_id)} تقدّم في ${subjU(r.unit_id)}: صار «${TIER[r.tier]}»`] as [string, string]),
    ...down.map((r) => ['wait', `${nameOf(r.student_id)} تراجع في ${subjU(r.unit_id)}: صار «${TIER[r.tier]}»`] as [string, string]),
    ...teach.map((e) => ['act', `${nameOf(e.student_id)} يحتاج إلى شرح «${e.concept}»`] as [string, string]),
    ...open.map((i) => ['act', `${nameOf(i.student_id)}: ${i.source === 'help' ? `يحتاج إلى شرح درس «${i.place}»` : i.body}`] as [string, string]),
  ]
  return <section className="pi-sum"><div className="ps-sth"><h3>{now ? 'ملخص اليوم' : `ملخص ${dateAr(day)}`}</h3><b>{busy.length ? `${num(all.length)} من ${num(busy.length)} أنهوا مهامهم` : isOff(day) ? 'يوم عطلة' : day > today() ? 'تنزل المهام في موعدها' : 'لا مهام'}</b></div>
    {rows.length > 0 && <ul>{rows.slice(0, 10).map(([k, t], i) => <li key={i} className={k}>{t}</li>)}</ul>}
    {busy.length > 0 && now && <p>{teach.length + open.length ? `يحتاج إلى تدخّل: ${num(teach.length + open.length)}، وتفاصيلها في «الأخطاء والمشاكل».` : 'لا شيء يحتاج إلى تدخلك الآن.'}</p>}</section>
}
/** وحدات لها أهداف ومهارات فقط، ولا خطة قديمة: تظهر للصف التجريبي وحده */
export const GOAL_ONLY = [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]
export const isDemo = (n?: string) => !!n?.includes('تجريبي')
/** حسابات الدخول: كلمة سر موحّدة تكتبها الإدارة للحسابات التجريبية، أو عشوائية لكل طالب */
function NewAccounts({ ids, demo, busy, create }: { ids: number[]; demo: number[]; busy: boolean; create: (ids: number[], fixed?: string) => void }) {
  const [v, setV] = useState(''), ok = /^\d{6,12}$/.test(v)
  return <section className="ps-st"><h3>حسابات الدخول</h3>
    {demo.length > 0 && <><p>حسابات تجريبية بلا دخول: {num(demo.length)}. اكتب كلمة سر واحدة لها كلها، من ٦ أرقام على الأقل.</p><div className="ps-row"><label>كلمة السر الموحّدة<input className="input" dir="ltr" inputMode="numeric" autoComplete="off" maxLength={12} value={v} onChange={(e) => setV(e.target.value.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632)).replace(/\D/g, ''))} /></label><button type="button" className="btn btn-primary" disabled={busy || !ok} onClick={() => create(demo, v)}>أنشئ الحسابات التجريبية</button></div></>}
    <div className="ps-row"><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => create(ids)}>أنشئ بكلمات سر عشوائية ({num(ids.length)})</button></div><small className="muted">الكلمات العشوائية تظهر مرة واحدة، فاحفظها.</small></section>
}
/** تغيير كلمة سر الحسابات التجريبية كلها دفعة واحدة. الخادم يرفضها لغير التجريبية */
function DemoPass({ n, busy, save }: { n: number; busy: boolean; save: (v: string) => void }) {
  const [v, setV] = useState('')
  return <section className="ps-st"><h3>كلمة سر الحسابات التجريبية</h3><p>اكتب كلمة سر جديدة، فتصير هي نفسها لكل الحسابات التجريبية ({num(n)}). من ٦ أرقام على الأقل.</p>
    <form className="ps-row" onSubmit={(e) => { e.preventDefault(); if (/^\d{6,12}$/.test(v)) { save(v); setV('') } }}><label>كلمة السر الجديدة<input className="input" dir="ltr" inputMode="numeric" autoComplete="off" maxLength={12} value={v} onChange={(e) => setV(e.target.value.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632)).replace(/\D/g, ''))} /></label><button className="btn btn-primary" disabled={busy || !/^\d{6,12}$/.test(v)}>غيّرها للكل</button></form></section>
}
/** حساب معلمة تجريبي: الإدارة تكتب كلمة السر، والنظام يربطها بالصف التجريبي وكل مواده */
function DemoTeacher({ staff, teaching, busy, act, big }: { staff: { id: string; fullName: string; role: string }[]; teaching: { teacherId: string; classId: number; endDate?: string | null }[]; busy: boolean; act: (f: () => Promise<unknown>, ok?: string) => void; big: boolean }) {
  const [v, setV] = useState(''), t = staff.find((s) => s.role === 'teacher' && isDemo(s.fullName)), on = !!t && teaching.some((x) => x.teacherId === t.id && !x.endDate)
  const link = (id: string) => q(sb().rpc('pilot_link_teacher', { p_teacher: id }))
  if (on) return big ? null : <section className="ps-st"><h3>المعلمة التجريبية</h3><p>{t.fullName}، مرتبطة بالصف السابع التجريبي بكل مواده. اسم الدخول: <b dir="ltr">demo.teacher</b></p></section>
  if (!big) return null
  return <section className="ps-st"><h3>حساب المعلمة التجريبية</h3>
    {t ? <div className="ps-row"><button type="button" className="btn btn-primary" disabled={busy} onClick={() => act(() => link(t.id), 'رُبطت بالصف التجريبي')}>اربطها بالصف التجريبي</button></div>
      : <><p>تعلّم كل مواد السابع التجريبي وحده، ولا ترى طلابًا حقيقيين. اسم الدخول: <b dir="ltr">demo.teacher</b></p><div className="ps-row"><label>كلمة سر مؤقتة (٨ خانات على الأقل)<input className="input" dir="ltr" autoComplete="off" maxLength={40} value={v} onChange={(e) => setV(e.target.value)} /></label><button type="button" className="btn btn-primary" disabled={busy || v.trim().length < 8} onClick={() => act(async () => { await link(await accounts.create({ username: 'demo.teacher', fullName: 'المعلمة التجريبية', role: 'teacher', tempPassword: v.trim() })); setV('') }, 'جهز حساب المعلمة ورُبط بالصف التجريبي')}>أنشئ حساب المعلمة</button></div><small className="muted">عند أول دخول يطلب النظام تغيير كلمة السر.</small></>}</section>
}
interface Cap { class_id: number; minutes: number; max_tasks: number | null }
/** حسابات التدريب t01–t07: بلا مهام، برامج فقط. كلمة سر واحدة تكتبها الإدارة */
function TrainAccounts({ ids, made, busy, create, reset }: { ids: number[]; made: number[]; busy: boolean; create: (ids: number[], v: string) => void; reset: (ids: number[], v: string) => void }) {
  const [v, setV] = useState(''), todo = ids.filter((i) => !made.includes(i)), ok = /^\d{6,12}$/.test(v)
  if (!ids.length) return null
  return <section className="ps-st"><h3>حسابات التدريب <span dir="ltr">t01 – t{String(ids.length).padStart(2, '0')}</span></h3>
    <p>{todo.length ? `${num(ids.length)} حسابات للحساب الذهني فقط، بلا مهام. اكتب كلمة سر واحدة لها كلها، من ٦ أرقام على الأقل.` : 'الحسابات جاهزة، وفيها الحساب الذهني فقط. لتغيير كلمة سرها كلها اكتب كلمة جديدة. تقدّمهم في «الحساب الذهني»، واختر صف «تدريب البرامج».'}</p>
    <form className="ps-row" onSubmit={(e) => { e.preventDefault(); if (!ok) return; if (todo.length) create(todo, v); else reset(ids, v); setV('') }}><label>كلمة سر حسابات التدريب<input className="input" dir="ltr" inputMode="numeric" autoComplete="off" maxLength={12} value={v} onChange={(e) => setV(e.target.value.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632)).replace(/\D/g, ''))} /></label><button className="btn btn-primary" disabled={busy || !ok}>{todo.length ? 'أنشئ حسابات التدريب' : 'غيّرها للكل'}</button></form></section>
}
const minsT = (n: number) => `${num(n)} ${n >= 3 && n <= 10 ? 'دقائق' : 'دقيقة'}`
export function PilotBoard({ onAloud }: { onAloud: () => void }) {
  const toast = useToast()
  const { data: d, reload: reloadD } = useLoader(loadAcademic)
  const [day, setDay] = useState(today()), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const [x, setX] = useState<{ ps: PStudent[]; tasks: PTask[]; tiers: Tier[]; levels: LevelRow[]; issues: Issue[]; units: Unit[]; stations: Station[]; open: { class_id: number; station_id: number; levels: string[] }[]; accs: Record<number, { username: string; lastLogin: string | null }>; other: Other[]; errs: ErrRow[]; bad: Bad[]; loads: { student_id: number; mins: number; n: number; later: number }[]; caps: Cap[] } | null>(null)
  const [creds, setCreds] = useState<Credential[] | null>(null), [tab, setTab] = useState<'try' | 'kids' | 'errs' | 'accs' | 'log'>('try'), [kc, setKc] = useState<number | null>(null)
  const load = useCallback(async (quiet = false) => {
    try {
      await q(sb().rpc('pilot_fill_all'))
      const ps = await q<PStudent[]>(sb().from('pilot_students').select('student_id, active, auto, tier, per_day').eq('active', true).order('student_id'))
      const ids = ps.map((p) => p.student_id), t0 = today()
      const [tasks, tiers, issues, units, stations, open, accs] = await Promise.all([
        q<PTask[]>(sb().rpc('pilot_state', { p_students: ids, p_from: addDays(t0, -30), p_to: addDays(t0, 30) })),
        q<Tier[]>(sb().rpc('pilot_tiers', { p_students: ids })),
        q<Issue[]>(sb().from('pilot_issues').select('*').order('id', { ascending: false }).limit(200)),
        q<Unit[]>(sb().from('path_units').select('id, title, subject_id, grade_level, sort').order('sort')),
        q<Station[]>(sb().from('path_stations').select('id, unit_id, title, sort, aloud').order('sort')),
        q<Any[]>(sb().from('path_class').select('class_id, station_id, levels')), accountsApi.list(),
      ])
      setX({ ps, tasks, tiers, levels: await q<LevelRow[]>(sb().from('pilot_levels').select('*').in('student_id', ids).order('id', { ascending: false }).limit(200)), issues, units, stations, open, accs: Object.fromEntries(accs.map((a) => [a.studentId, a])), other: await fromTeachers(ids), errs: await loadErrors(ids), bad: await q<Bad[]>(sb().rpc('path_bad_items')), loads: await q<Any[]>(sb().rpc('load_view', { p_students: ids })), caps: await q<Cap[]>(sb().from('class_load').select('class_id, minutes, max_tasks')) })
    } catch (e) { if (!quiet) setErr((e as Error).message) }
  }, [])
  useEffect(() => { load() }, [load])
  // تتحدّث وحدها: كل دقيقة ونصف، وعند العودة إلى الصفحة
  useEffect(() => {
    const f = () => { if (!document.hidden) load(true) }
    const i = setInterval(f, 90_000); document.addEventListener('visibilitychange', f)
    return () => { clearInterval(i); document.removeEventListener('visibilitychange', f) }
  }, [load])
  const act = async (f: () => Promise<unknown>, ok?: string) => { setBusy(true); try { await f(); if (ok) toast.ok(ok); await load() } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!x || !d) return <LoadingState rows={5} />
  const stud = (id: number | null) => d.students.find((s) => s.id === id)
  const nameT = (t: PTask) => t.kind === 'homework' ? t.title ?? '' : t.kind === 'path' ? `${LV[t.level!]}: ${x.stations.find((s) => s.id === t.station_id)?.title ?? ''}` : TRACK[t.kind]
  const subjT = (t: PTask) => { const s = x.stations.find((y) => y.id === t.station_id), u = x.units.find((y) => y.id === s?.unit_id); return d.subjects.find((y) => y.id === u?.subject_id)?.name }
  const dayT = x.tasks.filter((t) => t.day === day)
  const subjU = (id: number | null) => { const u = x.units.find((y) => y.id === id); return u ? d.subjects.find((y) => y.id === u.subject_id)?.name ?? u.title : 'التدريب العام' }
  const kcs = [...new Set(x.ps.map((p) => stud(p.student_id)?.classId ?? 0))], kcOn = kc !== null && kcs.includes(kc) ? kc : kcs[0]
  const noAcc = x.ps.filter((p) => !x.accs[p.student_id]).map((p) => p.student_id)
  return (
    <div className="ps pi">
      <Tabs tabs={[{ id: 'try' as const, label: 'جرّب الشاشات' }, { id: 'kids' as const, label: 'الطلاب' }, { id: 'errs' as const, label: 'الأخطاء والمشاكل', count: x.issues.filter((i) => !i.fixed_at).length || undefined }, { id: 'accs' as const, label: 'الحسابات', count: noAcc.length || undefined }, { id: 'log' as const, label: 'السجل' }]} value={tab} onChange={setTab} />
      {tab === 'try' && <><AutoTeach /><WatchDemo /><DeskDemo /><ReadDemo /></>}
      {tab === 'accs' && <>
      {noAcc.length > 0 && <NewAccounts ids={noAcc} demo={noAcc.filter((i) => isDemo(stud(i)?.fullName))} busy={busy} create={(ids, fixed) => act(async () => setCreds(await accountsApi.create(ids, fixed)))} />}
      <DemoTeacher big staff={d.staff} teaching={d.teaching} busy={busy} act={(f, ok) => act(async () => { try { await f() } finally { await reloadD() } }, ok)} />
      {(() => { const l = x.ps.map((p) => p.student_id).filter((i) => isDemo(stud(i)?.fullName) && !noAcc.includes(i)); return l.length > 0 && <DemoPass n={l.length} busy={busy} save={(v) => act(async () => setCreds(await accountsApi.reset(l, v)))} /> })()}
      {(() => { const t = d.classes.find((c) => c.name.startsWith('تدريب البرامج')), ids = t ? d.students.filter((s) => s.classId === t.id && s.status === 'active').map((s) => s.id) : []
        return <TrainAccounts ids={ids} made={ids.filter((i) => x.accs[i])} busy={busy} create={(l, v) => act(async () => setCreds(await accountsApi.create(l, v)))} reset={(l, v) => act(async () => setCreds(await accountsApi.reset(l, v)))} /> })()}
      {creds && <section className="ps-st"><div className="ps-sth"><h3>بيانات الدخول</h3><button type="button" className="btn btn-ghost btn-sm" onClick={() => setCreds(null)}>حفظتها، أخفها</button></div><p className="muted">الدخول من students.banan-academy.com</p>
        <div className="ps-scroll"><table className="pi-cred"><thead><tr><th>الطالب</th><th>اسم المستخدم</th><th>كلمة السر</th></tr></thead><tbody>{creds.map((c) => <tr key={c.studentId}><td>{c.name}</td><td dir="ltr">{c.username ?? '—'}</td><td dir="ltr">{c.password ?? c.error}</td></tr>)}</tbody></table></div></section>}
      <DemoTeacher big={false} staff={d.staff} teaching={d.teaching} busy={busy} act={act} />
      <Members x={x} d={d} busy={busy} set={(id, on) => act(() => q(sb().from('pilot_students').upsert({ student_id: id, active: on })), on ? 'أُضيف إلى التجربة' : 'خرج من التجربة، وبقي سجله محفوظًا')} />
      </>}
      {tab === 'kids' && <>
      <div className="pi-day"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setDay(addDays(day, -1))}>اليوم السابق</button><b>{day === today() ? 'اليوم، ' : ''}{dateAr(day)}</b><button type="button" className="btn btn-ghost btn-sm" onClick={() => setDay(addDays(day, 1))}>اليوم التالي</button>{day !== today() && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDay(today())}>عد إلى اليوم</button>}</div>
      <Summary day={day} tasks={dayT.filter((t) => t.kind !== 'homework' || t.done_at || t.day <= today())} ps={x.ps} levels={x.levels} errs={x.errs} issues={x.issues} nameOf={(i) => stud(i)?.fullName ?? ''} subjU={subjU} />

      {x.ps.length === 0 && <EmptyState title="لا طلاب في التجربة" text="أضف طالبًا من تبويب «الحسابات»." />}
      {kcs.length > 1 && <div className="chips">{kcs.map((c) => <button key={c} type="button" className="mg-pick mg-chip" aria-pressed={c === kcOn} onClick={() => setKc(c)}>{d.classes.find((z) => z.id === c)?.name ?? 'بلا صف'}</button>)}</div>}
      <div className="pi-grid">{x.ps.filter((p) => (stud(p.student_id)?.classId ?? 0) === kcOn).map((p) => { const s = stud(p.student_id), a = x.accs[p.student_id], tiers = x.tiers.filter((r) => r.student_id === p.student_id), log = x.levels.filter((r) => r.student_id === p.student_id && r.prev), ts = dayT.filter((t) => t.student_id === p.student_id); return (
        <section key={p.student_id} className="ps-st pi-card"><div className="ps-sth"><div className="ps-who"><b>{s?.fullName}</b><small className="muted">{a ? a.lastLogin ? `آخر دخول ${dateAr(localDay(a.lastLogin))}` : 'لم يدخل بعد' : 'بلا حساب دخول'}</small></div></div>
          <div className="pi-tiers">{tiers.map((r) => <span key={r.unit_id ?? 0} className={'pi-tier ' + (r.rounds || p.tier ? r.tier : '')} title={GOAL[r.tier]}>{subjU(r.unit_id)}: {r.rounds || p.tier ? TIER[r.tier] : 'لم يُحدد بعد'}</span>)}</div>
          {day === today() && (() => { const l = x.loads.find((r) => r.student_id === p.student_id), c = x.caps.find((r) => r.class_id === s?.classId); return l && l.n > 0 ? <p style={{ margin: 0 }}><b>المتوقع اليوم: {minsT(l.mins)}</b>{c ? ` من ${minsT(c.minutes)}` : ''}{l.later > 0 ? `، و${l.later === 1 ? 'مهمة واحدة تنتظر' : l.later === 2 ? 'مهمتان تنتظران' : `${num(l.later)} ${l.later < 11 ? 'مهام' : 'مهمة'} تنتظر`} يومًا أخف` : ''}</p> : null })()}
          {ts.map((t) => <TaskRow key={t.id} t={t} name={nameT(t)} subj={subjT(t)} busy={busy} onAloud={onAloud} drop={() => act(() => q(sb().from('pilot_tasks').update({ active: false }).eq('id', t.id)), 'أُلغيت المهمة')} />)}
          {!ts.length && <p className="muted">لا مهمة من المسار في هذا اليوم.</p>}
          {x.other.filter((o) => o.student === p.student_id && o.from <= day && o.to >= day && (!o.done || localDay(o.done) >= day)).map((o) => <div key={o.id} className={'pi-task' + (o.done && localDay(o.done) === day ? ' done' : o.to < today() ? ' miss' : '')}><div className="ps-sth"><b dir="auto">{o.title}</b><span className="pi-state">{o.done && localDay(o.done) === day ? 'أُنجزت' : o.to < today() ? 'لم تُنجز' : 'لم تُنجز بعد'}</span></div><small className="muted">من المعلمة · {o.note} · الموعد {dateAr(o.to, false)}</small></div>)}
          <AddTask key={day} p={p} day={day} cls={s?.classId ?? 0} x={x} subjects={d.subjects} busy={busy} add={(b) => act(() => q(sb().from('pilot_tasks').insert({ student_id: p.student_id, day, why: 'من الإدارة', ...b })), 'أُضيفت المهمة')} />
          <details className="pi-set"><summary>إعدادات الطالب وتغيّر مستواه</summary>{log.length > 0 && <ul>{log.slice(0, 8).map((r) => <li key={r.id}>{dateAr(localDay(r.created_at), false)}: {subjU(r.unit_id)}، من «{TIER[r.prev!]}» إلى «{TIER[r.tier]}»</li>)}</ul>}<div className="ps-row"><label>المستوى<select className="input" disabled={busy} value={p.tier ?? ''} onChange={(e) => act(() => q(sb().from('pilot_students').update({ tier: e.target.value || null }).eq('student_id', p.student_id)), 'حُفظ المستوى')}><option value="">يحدده النظام من الأداء</option>{Object.entries(TIER).map(([k, n]) => <option key={k} value={k}>ثبّت: {n}</option>)}</select></label>
            <label>مهام المسار يوميًا<select className="input" disabled={busy} value={p.per_day} onChange={(e) => act(() => q(sb().from('pilot_students').update({ per_day: +e.target.value }).eq('student_id', p.student_id)), 'حُفظ العدد')}>{[1, 2, 3, 4].map((n) => <option key={n} value={n}>{num(n)}</option>)}</select></label>
            <label className="ps-free"><input type="checkbox" disabled={busy} checked={p.auto} onChange={(e) => act(() => q(sb().from('pilot_students').update({ auto: e.target.checked }).eq('student_id', p.student_id)))} /> تنزل مهمته وحدها كل يوم</label></div></details>
        </section>) })}</div>
      </>}
      {tab === 'errs' && <>
      <Errors rows={x.errs} bad={x.bad} tasks={x.tasks} ps={x.ps} nameOf={(i) => stud(i)?.fullName ?? ''} stOf={(i) => x.stations.find((s) => s.id === i)?.title ?? ''} busy={busy} explain={(r) => act(() => q(sb().rpc('path_explain', { p_student: r.student_id, p_station: r.station_id, p_concept: r.concept })), 'سيعيد النظام السؤال عنها للتأكد')} />
      <Issues list={x.issues} nameOf={(i) => stud(i)?.fullName ?? 'عام'} busy={busy} fix={(i) => act(() => q(sb().from('pilot_issues').update({ fixed_at: new Date().toISOString() }).eq('id', i)), 'سُجّل الحل')} add={(b) => act(() => q(sb().from('pilot_issues').insert({ source: 'admin', body: b })), 'سُجّلت الملاحظة')} />
      </>}
      {tab === 'log' && <>
      <History x={x} nameOf={(i) => stud(i)?.fullName ?? ''} day={day} pick={setDay} />
      <Ready tasks={x.tasks} issues={x.issues} />
      </>}
      {toast.node}
    </div>
  )
}
/** الإدارة ترى شاشة المشرف كما هي وتجرّبها على طلاب الصف التجريبي */
function WatchDemo() {
  const [on, setOn] = useState(false)
  return <section className="ps-st"><div className="ps-sth"><h3>شاشة المشرف</h3><button type="button" className="btn btn-ghost btn-sm" aria-expanded={on} onClick={() => setOn(!on)}>{on ? 'أخفها' : 'افتحها وجرّبها'}</button></div><p className="muted">كما يراها المشرف في صفحة «اليوم». وما تؤكده هنا يُسجَّل للطالب التجريبي.</p>{on && <Watch title="طلاب السابع التجريبي" />}</section>
}
/** قبل أن تصل إلى أي طالب: الإدارة والطاقم يجرّبون القراءة بأصواتهم */
function ReadDemo() {
  const [on, setOn] = useState(false)
  return <section className="ps-st"><div className="ps-sth"><h3>تجربة القراءة بالصوت</h3><button type="button" className="btn btn-ghost btn-sm" aria-expanded={on} onClick={() => setOn(!on)}>{on ? 'أخفها' : 'افتحها وجرّبها'}</button></div><p className="muted">للكبار فقط الآن. تقرأ النص، فيتابعك كلمة كلمة ويتوقف إذا زادت الأخطاء. لا يُحفظ شيء.</p>{on && <ReadTest />}</section>
}
/** الإدارة تجرّب شاشة المعلمة بعد الحصة على حصص هذا الأسبوع */
function DeskDemo() {
  const [on, setOn] = useState(false)
  return <section className="ps-st"><div className="ps-sth"><h3>شاشة المعلمة بعد الحصة</h3><button type="button" className="btn btn-ghost btn-sm" aria-expanded={on} onClick={() => setOn(!on)}>{on ? 'أخفها' : 'افتحها وجرّبها'}</button></div><p className="muted">عند المعلمة تُفتح وحدها قبل نهاية الحصة بخمس دقائق. وهنا تختار الحصة بنفسك.</p>{on && <PeriodDesk preview />}</section>
}
function TaskRow({ t, name, subj, busy, drop, onAloud }: { t: PTask; name: string; subj?: string; busy: boolean; drop: () => void; onAloud: () => void }) {
  const miss = !t.done_at && t.day < today()
  return (
    <div className={'pi-task' + (t.done_at ? ' done' : miss ? ' miss' : '')}>
      <div className="ps-sth"><b dir="auto">{name}</b><span className="pi-state">{t.done_at ? (t.late ? 'أُنجزت متأخرة' : 'أُنجزت') : miss ? 'لم تُنجز' : t.tries ? 'بدأ ولم يُنهِ' : 'لم يبدأ'}</span></div>
      <small className="muted">{[subj, t.total != null && `${num(t.correct ?? 0)} من ${num(t.total)}`, t.secs != null && t.secs < 7200 && `في ${mins(t.secs)}`, t.tries > 1 && `محاولات: ${num(t.tries)}`, t.feel && FEEL[t.feel]].filter(Boolean).join(' · ')}</small>
      {t.why && <small>لماذا؟ {t.why}</small>}
      {t.wrong.length > 0 && <details><summary>أخطأ في: {[...new Set(t.wrong.map((w) => w.c).filter(Boolean))].join('، ')}</summary><ul>{t.wrong.map((w, i) => <li key={i} dir="auto"><Tx t={w.q} /></li>)}</ul></details>}
      {t.level === 'aloud' && t.done_at && <button type="button" className="btn btn-ghost btn-sm" onClick={onAloud}>استمع وصحّح من «المحطات والمواد»</button>}
      {!t.done_at && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={drop}>ألغِ المهمة</button>}
    </div>
  )
}
function AddTask({ p, day, cls, x, subjects, busy, add }: { p: PStudent; day: string; cls: number; x: Any; subjects: { id: number; name: string }[]; busy: boolean; add: (b: Any) => void }) {
  const [on, setOn] = useState(false)
  const sts = useMemo(() => (x.open as { class_id: number; station_id: number; levels: string[] }[]).filter((o) => o.class_id === cls && o.levels.length).map((o) => ({ s: x.stations.find((s: Station) => s.id === o.station_id) as Station, lv: o.levels })).filter((o) => o.s).sort((a, b) => a.s.unit_id - b.s.unit_id || a.s.sort - b.s.sort), [x, cls])
  const [k, setK] = useState(sts.length ? `s${sts[0].s.id}` : 'mental'), [l, setL] = useState('easy'), [ti, setTi] = useState('')
  if (day < today()) return null
  if (!on) return <button type="button" className="btn btn-ghost btn-sm pi-add" onClick={() => setOn(true)}>أضف مهمة من عندك</button>
  const st = sts.find((o) => `s${o.s.id}` === k), lvs = st ? [...Object.keys(LV).filter((z) => st.lv.includes(z) && (z !== 'aloud' || st.s.aloud)), 'support', 'champ'] : [], lv = lvs.includes(l) ? l : lvs[0]
  const subj = (u: number) => subjects.find((s) => s.id === x.units.find((y: Unit) => y.id === u)?.subject_id)?.name
  return (
    <div className="ps-time"><div className="ps-row"><label>التدريب<select className="input" value={k} onChange={(e) => setK(e.target.value)}>{sts.map((o) => <option key={o.s.id} value={`s${o.s.id}`}>{subj(o.s.unit_id)}: {o.s.title}</option>)}{Object.entries(TRACK).map(([z, n]) => <option key={z} value={z}>{n}</option>)}<option value="homework">واجب أكتبه أنا</option></select></label>
      {k === 'homework' && <label>نص الواجب<input className="input" maxLength={200} value={ti} onChange={(e) => setTi(e.target.value)} placeholder="مثال: تمارين صفحة ٤٠ في الرياضيات" /></label>}
      {st && <label>المستوى<select className="input" value={lv} onChange={(e) => setL(e.target.value)}>{lvs.map((z) => <option key={z} value={z}>{LV[z]}</option>)}</select></label>}</div>
      <div className="ps-row"><button type="button" className="btn btn-primary btn-sm" disabled={busy || (k === 'homework' && ti.trim().length < 2)} onClick={() => { add(k === 'homework' ? { kind: k, title: ti.trim() } : st ? { kind: 'path', station_id: st.s.id, level: lv } : { kind: k }); setOn(false) }}>أضفها إلى {day === today() ? 'اليوم' : dateAr(day)}</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setOn(false)}>إلغاء</button></div>{p.auto && <small className="muted">ما تضيفه يُحسب من عدد مهامه اليومية، عدا الواجب الذي تكتبه.</small>}</div>
  )
}
function Issues({ list, nameOf, busy, fix, add }: { list: Issue[]; nameOf: (id: number | null) => string; busy: boolean; fix: (id: number) => void; add: (b: string) => void }) {
  const [v, setV] = useState(''), open = list.filter((i) => !i.fixed_at), old = list.filter((i) => i.fixed_at)
  const row = (i: Issue) => <div key={i.id} className="ps-task"><span><b>{i.source === 'admin' ? 'ملاحظة' : nameOf(i.student_id)}</b>: {i.body}<small className="muted"> · {SRC[i.source]}{i.place && ` · ${i.place}`} · {dateAr(localDay(i.created_at))}</small></span>{!i.fixed_at && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => fix(i.id)}>تم الحل</button>}</div>
  return (
    <section className="ps-st"><h3>الأخطاء والمشكلات</h3>
      {!open.length && <p className="muted">لا مشكلات مفتوحة.</p>}{open.map(row)}
      <div className="ps-row"><input className="input" maxLength={500} value={v} onChange={(e) => setV(e.target.value)} placeholder="سجّل ملاحظة لاحظتها أنت" aria-label="ملاحظة جديدة" /><button type="button" className="btn btn-primary btn-sm" disabled={busy || v.trim().length < 2} onClick={() => { add(v.trim()); setV('') }}>سجّل</button></div>
      {old.length > 0 && <details><summary>ما تم حله ({num(old.length)})</summary>{old.slice(0, 30).map(row)}</details>}</section>
  )
}
function History({ x, nameOf, day, pick }: { x: { ps: PStudent[]; tasks: PTask[] }; nameOf: (id: number) => string; day: string; pick: (d: string) => void }) {
  const days: string[] = []; for (let d = today(); days.length < 10; d = addDays(d, -1)) if (!isOff(d) || x.tasks.some((t) => t.day === d)) days.unshift(d)
  return (
    <section className="ps-st"><h3>آخر عشرة أيام</h3><div className="ps-scroll"><table className="ps-map pi-hist"><thead><tr><th>الطالب</th>{days.map((d) => <th key={d}><button type="button" aria-pressed={d === day} onClick={() => pick(d)}>{dateAr(d, false)}</button></th>)}</tr></thead><tbody>
      {x.ps.map((p) => <tr key={p.student_id}><th>{nameOf(p.student_id)}</th>{days.map((d) => { const t = x.tasks.filter((y) => y.student_id === p.student_id && y.day === d), k = t.filter((y) => y.done_at).length, m = t.reduce((a, y) => [a[0] + (y.total ? y.correct ?? 0 : 0), a[1] + (y.total ?? 0)], [0, 0]); return <td key={d} className={!t.length ? 'z' : k < t.length ? (d < today() ? 'l' : 'n') : m[1] && m[0] / m[1] < 0.7 ? 'm' : 'h'}>{!t.length ? '—' : k < t.length ? `${num(k)} / ${num(t.length)}` : m[1] ? `${num(Math.round((m[0] / m[1]) * 100))}٪` : 'تم'}</td> })}</tr>)}
    </tbody></table></div><small className="muted">النسبة هي صحة الإجابات في ذلك اليوم، ولا يراها الطالب.</small></section>
  )
}
/** شروط التعميم على كل الطلاب */
function Ready({ tasks, issues }: { tasks: PTask[]; issues: Issue[] }) {
  const due = tasks.filter((t) => t.day < today() || t.done_at), ok = due.filter((t) => t.done_at && !t.late).length, days = new Set(due.map((t) => t.day)).size
  const from = addDays(today(), -3), bugs = issues.filter((i) => ['student', 'auto'].includes(i.source) && localDay(i.created_at) >= from).length, felt = tasks.filter((t) => t.feel), hard = felt.filter((t) => t.feel === 'hard').length
  const p = due.length ? Math.round((ok / due.length) * 100) : 0
  const rows: [string, string, boolean | null][] = [
    ['عشرة أيام عمل', `مضى ${num(days)}`, days >= 10],
    ['٨٠٪ من المهام تُنجز في يومها', due.length ? `الآن ${num(p)}٪` : 'لا بيانات بعد', due.length >= 5 ? p >= 80 : null],
    ['آخر ٣ أيام بلا أعطال', bugs ? `سُجّل ${num(bugs)}` : 'لا أعطال', days >= 3 ? bugs === 0 : null],
    ['أقل من ثلث الآراء «صعبة»', felt.length ? `${num(hard)} من ${num(felt.length)}` : 'لا آراء بعد', felt.length >= 5 ? hard / felt.length < 0.34 : null],
  ]
  return <section className="ps-st"><h3>هل نحن جاهزون لكل الطلاب؟</h3><ul className="pi-ready">{rows.map(([a, b, c]) => <li key={a} className={c == null ? '' : c ? 'y' : 'n'}><b>{a}</b><span>{b}</span><em>{c == null ? 'ننتظر بيانات' : c ? 'تحقق' : 'لم يتحقق بعد'}</em></li>)}</ul></section>
}
function Members({ x, d, busy, set }: { x: { ps: PStudent[] }; d: Any; busy: boolean; set: (id: number, on: boolean) => void }) {
  const [v, setV] = useState(0), inn = new Set(x.ps.map((p) => p.student_id))
  const cls = (id: number) => d.classes.find((c: Any) => c.id === id)?.name ?? ''
  return <section className="ps-st"><h3>طلاب التجربة</h3><p className="muted">عندما تصبح جاهزًا، أضف طلابًا حقيقيين من هنا وأخرج الحسابات التجريبية.</p>
    {x.ps.map((p) => { const s = d.students.find((y: Any) => y.id === p.student_id); return <div key={p.student_id} className="ps-task"><span>{s?.fullName}<small className="muted"> · {cls(s?.classId)}</small></span><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => set(p.student_id, false)}>أخرجه من التجربة</button></div> })}
    <div className="ps-row"><select className="input" aria-label="طالب" value={v} onChange={(e) => setV(+e.target.value)}><option value={0}>اختر طالبًا</option>{d.students.filter((s: Any) => s.status === 'active' && !inn.has(s.id)).map((s: Any) => <option key={s.id} value={s.id}>{s.fullName}، {cls(s.classId)}</option>)}</select><button type="button" className="btn btn-primary btn-sm" disabled={busy || !v} onClick={() => { set(v, true); setV(0) }}>أضفه إلى التجربة</button></div></section>
}

/* ================= الخطة: تسلسل الدروس ================= */
interface SeqRow { station_id: number; title: string; sort: number; has_aloud: boolean; taught_at: string | null; aloud_at: string | null; quiz_at: string | null; students: number; started: number; ready: number; aloud_done: number; quiz_done: number; waiting: string[] }
const daysOpen = (t: string) => Math.round((parseLocal(today()).getTime() - parseLocal(localDay(t)).getTime()) / 86400_000)
/** الدروس متسلسلة، وصحّ المعلمة هو الذي يفتحها للطلاب. لا مواعيد: كل صف يمشي بسرعته، والإدارة ترى أين وصل. */
export function ReadyPlan({ manager, onExam }: { manager: boolean; onExam: () => void }) {
  const toast = useToast()
  const { data: d } = useLoader(loadAcademic)
  const { user } = useAuth()
  const [units, setUnits] = useState<Unit[] | null>(null), [err, setErr] = useState(''), [uid, setUid] = useState(0), [cid, setCid] = useState(0)
  const [rows, setRows] = useState<SeqRow[] | null>(null), [busy, setBusy] = useState(false), [order, setOrder] = useState(false), [undo, setUndo] = useState<{ s: SeqRow; step: Step } | null>(null)
  const [prog, setProg] = useState<Record<number, string>>({}) // أين وصل الصف في كل مادة
  const [noGoals, setNoGoals] = useState<string[]>([]), [gProg, setGProg] = useState<Record<string, string>>({}) // صفوف على الخطة السابقة، وتقدّم الأهداف
  useEffect(() => { q<Unit[]>(sb().from('path_units').select('id, title, subject_id, grade_level, sort').order('sort').order('id')).then((u) => { setUnits(u); setUid(u[0]?.id ?? 0) }).catch((e) => setErr(e.message)) }, [])
  const u = units?.find((y) => y.id === uid), [gr, setGr] = useState<number | null>(null) // الصف المختار: وحدة واحدة قد تكون لصفّين
  const classes = useMemo(() => (d && u ? d.classes.filter((c) => c.gradeLevel === (gr ?? u.grade_level) && (!GOAL_ONLY.includes(u.id) || isDemo(c.name)) && (c.status === 'active' || (manager && isDemo(c.name))) && (manager || d.teaching.some((t) => t.teacherId === user?.id && t.classId === c.id && t.subjectId === u.subject_id && !t.endDate))) : []), [d, u, gr, manager, user?.id])
  // المعلمة ترى موادها هي فقط، والإدارة ترى الكل
  const seen = useMemo(() => (units ?? []).filter((y) => (manager ? true : !!d?.classes.some((c) => unitIn(y.id, c.gradeLevel ?? 0, y.grade_level) && (!GOAL_ONLY.includes(y.id) || isDemo(c.name)) && d.teaching.some((t) => t.teacherId === user?.id && t.classId === c.id && t.subjectId === y.subject_id && !t.endDate)))), [units, d, manager, user?.id])
  useEffect(() => { if (seen.length && !seen.some((y) => y.id === uid)) setUid(seen[0].id) }, [seen, uid])
  const cls = classes.some((c) => c.id === cid) ? cid : (classes.find((c) => isDemo(c.name)) ?? classes[0])?.id ?? 0
  const load = useCallback(async () => { if (uid && cls) try {
    setRows(await q<SeqRow[]>(sb().rpc('path_sequence', { p_class: cls, p_unit: uid })))
    const [st, pc] = await Promise.all([q<{ id: number; unit_id: number }[]>(sb().from('path_stations').select('id, unit_id')), q<{ station_id: number; taught_at: string | null }[]>(sb().from('path_class').select('station_id, taught_at').eq('class_id', cls))])
    const by: Record<number, [number, number]> = {}
    for (const z of st) { const b = (by[z.unit_id] ??= [0, 0]); b[1]++; if (pc.some((p) => p.station_id === z.id && p.taught_at)) b[0]++ }
    setProg(Object.fromEntries(Object.entries(by).map(([k, [a, b]]) => [k, `${num(a)} من ${num(b)}`])))
  } catch (e) { setErr((e as Error).message) } }, [uid, cls])
  useEffect(() => { setRows(null); load() }, [load])
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!units || !d) return <LoadingState rows={4} />
  // الصف أولًا، ثم وحداته
  if (!seen.length) return <EmptyState title="لا دروس مفتوحة لصفوفك بعد" text="تجهّز الإدارة دروس صفك، وتجرّبينها الآن من باب «المسارات»." />
  const g0 = gr ?? u?.grade_level, grades = [...new Set(seen.flatMap((y) => [y.grade_level, ...(UNITS.find((x) => x.id === y.id)?.also ?? [])]))].sort((a, b) => b - a), GN: Record<number, string> = { 3: 'الثالث', 4: 'الرابع', 5: 'الخامس', 6: 'السادس', 7: 'السابع', 8: 'الثامن' }
  const mine = seen.filter((y) => !g0 || unitIn(y.id, g0, y.grade_level))
  const heads = <>{grades.length > 1 && <div className="chips">{grades.map((g) => <button key={g} type="button" className="mg-pick mg-chip" aria-pressed={g0 === g} onClick={() => { setGr(g); setUid(seen.find((y) => unitIn(y.id, g, y.grade_level))!.id) }}>{GN[g] ?? `الصف ${num(g)}`}</button>)}</div>}<div className="chips">{mine.map((y) => <button key={y.id} type="button" className="mg-cat" aria-selected={y.id === uid} onClick={() => setUid(y.id)}>{d.subjects.find((s) => s.id === y.subject_id)?.name}{mine.filter((z) => z.subject_id === y.subject_id).length > 1 ? `: ${y.title}` : ''}{u && prog[y.id] ? ` (${gProg[`${cls}-${y.id}`] ?? prog[y.id]})` : ''}</button>)}</div>{u && <h2 className="pl-u" dir="auto">{u.title}</h2>}</>
  if (!u) return <EmptyState title="لا توجد وحدات جاهزة لموادك بعد" />
  const act = async (f: () => PromiseLike<{ data: unknown; error: { message: string } | null }>, ok: string) => { setBusy(true); try { await q(f()); toast.ok(ok); await load() } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  const step = (s: SeqRow, k: Step, on: boolean) => act(() => sb().rpc('path_step', { p_class: cls, p_station: s.station_id, p_step: k, p_on: on }), on ? (k === 'taught' ? 'فُتح الدرس للطلاب، ويصل إليهم ضمن مهامهم' : k === 'quiz' ? 'فُتح الكويز، ويصل إلى من أنهى التدريب' : 'فُتح التسجيل الصوتي') : 'تم التراجع')
  const cur = rows?.reduce((a, r, i) => (r.taught_at ? i : a), -1) ?? -1, last = rows?.[cur], all = !!rows?.length && rows.every((r) => r.taught_at && r.quiz_at)
  return (
    <div className="ps">
      {heads}
      {classes.length > 1 && <div className="chips">{classes.map((c) => <button key={c.id} type="button" className="mg-pick mg-chip" aria-pressed={c.id === cls} onClick={() => setCid(c.id)}>{c.name}</button>)}</div>}
      {!classes.length ? <EmptyState title="لا تعلّم هذه المادة لصف له مسارات" /> : GOAL_UNITS.includes(uid) && !noGoals.includes(`${cls}-${uid}`) ? <GoalPlan key={`${cls}-${uid}`} unit={uid} cls={cls} demo={isDemo(classes.find((c) => c.id === cls)?.name)} onOff={() => setNoGoals((x) => [...x, `${cls}-${uid}`])} onProg={(t) => setGProg((x) => ({ ...x, [`${cls}-${uid}`]: t }))} /> : !rows ? <LoadingState rows={4} /> : <>
        <section className="ps-say"><b>{cur < 0 ? 'لم يبدأ أي درس بعد' : all ? 'اكتملت دروس الوحدة' : `الدرس الحالي: ${last!.title}`}</b>
          <p>{cur < 0 ? 'عندما تشرح الدرس الأول، ضع صحًّا بجانبه فينفتح للطلاب.' : all ? 'الخطوة التالية: امتحان الوحدة.' : !last!.quiz_at && last!.students > 0 && last!.ready === last!.students ? 'كل الطلاب جاهزون للكويز.' : `شُرح ${num(rows.filter((r) => r.taught_at).length)} من ${num(rows.length)} دروس${last && daysOpen(last.taught_at!) >= 7 ? `، والدرس الحالي مفتوح منذ ${num(daysOpen(last.taught_at!))} أيام` : ''}`}</p></section>
        <ol className="sq">{rows.map((r, i) => { const on = !!r.taught_at, next = i === cur + 1, state = on && r.quiz_at ? 'done' : on ? 'now' : next ? 'next' : 'lock'; return (
          <li key={r.station_id} className={state}><span className="sq-n" aria-hidden="true">{state === 'done' ? '✓' : num(i + 1)}</span>
            <div className="sq-b"><div className="ps-sth"><b dir="auto">{r.title}</b>{order && <span className="ps-row"><button type="button" className="btn btn-ghost btn-sm" disabled={busy || !i || on || !!rows[i - 1]?.taught_at} onClick={() => act(() => sb().rpc('path_move', { p_station: r.station_id, p_up: true }), 'تغيّر الترتيب')}>قدّمه</button><button type="button" className="btn btn-ghost btn-sm" disabled={busy || on || i === rows.length - 1} onClick={() => act(() => sb().rpc('path_move', { p_station: r.station_id, p_up: false }), 'تغيّر الترتيب')}>أخّره</button></span>}</div>
              {(on || next) && !order && <div className="sq-steps">
                <Tick on={on} busy={busy} label="شرحت الدرس" note={on ? `بدأ به ${num(r.started)} من ${num(r.students)}` : 'ينفتح الفهم والتدريب للطلاب'} go={() => (on ? setUndo({ s: r, step: 'taught' }) : step(r, 'taught', true))} />
                {r.has_aloud && on && <Tick on={!!r.aloud_at} busy={busy} label="التسجيل الصوتي" note={r.aloud_at ? `سجّل ${num(r.aloud_done)} من ${num(r.students)}` : 'يقرأ الطالب النص بصوته'} go={() => (r.aloud_at ? setUndo({ s: r, step: 'aloud' }) : step(r, 'aloud', true))} />}
                {on && <Tick on={!!r.quiz_at} busy={busy} hint={!r.quiz_at && r.students > 0 && r.ready === r.students} label="الكويز" note={r.quiz_at ? `أنهاه ${num(r.quiz_done)} من ${num(r.students)}` : `جاهزون له: ${num(r.ready)} من ${num(r.students)}`} go={() => (r.quiz_at ? setUndo({ s: r, step: 'quiz' }) : step(r, 'quiz', true))} />}
              </div>}
              {on && !order && r.waiting.length > 0 && r.waiting.length < r.students && <small className="muted">{r.quiz_at ? 'لم ينهوا الكويز' : 'ليسوا جاهزين بعد'}: {r.waiting.join('، ')}</small>}</div></li>) })}
          <li className={all ? 'next' : 'lock'}><span className="sq-n" aria-hidden="true">★</span><div className="sq-b"><b>امتحان الوحدة</b>{all && <button type="button" className="btn btn-primary btn-sm" onClick={onExam}>إلى الامتحان في «المحطات والمواد»</button>}</div></li></ol>
        {manager && <div className="ps-row"><button type="button" className="btn btn-ghost btn-sm" onClick={() => setOrder(!order)}>{order ? 'تم الترتيب' : 'غيّر ترتيب الدروس'}</button>{order && <small className="muted">يتغيّر الترتيب لكل صفوف المرحلة، ولا يتحرك درس بدأ به صف.</small>}</div>}
      </>}
      <ConfirmDialog open={!!undo} title="تراجع" confirmLabel="تراجع" message={undo ? `سيُغلق «${undo.step === 'quiz' ? 'الكويز' : undo.step === 'aloud' ? 'التسجيل الصوتي' : 'الدرس'}» في «${undo.s.title}» عن الطلاب، ويبقى ما أنجزوه محفوظًا.` : ''} onClose={() => setUndo(null)} onConfirm={() => { const z = undo!; setUndo(null); step(z.s, z.step, false) }} />
      {toast.node}
    </div>
  )
}
type Step = 'taught' | 'aloud' | 'quiz'
export const Tick = ({ on, label, note, busy, hint, go }: { on: boolean; label: string; note: string; busy: boolean; hint?: boolean; go: () => void }) => <button type="button" role="checkbox" aria-checked={on} className={'sq-t' + (hint ? ' hint' : '')} disabled={busy} onClick={go}><i aria-hidden="true">{on ? '✓' : ''}</i><span><b>{label}</b><small>{hint ? 'الكل جاهز، افتحه الآن' : note}</small></span></button>

type Academic = Awaited<ReturnType<typeof loadAcademic>>
/** المهارات اليومية في تبويب «البرامج»: ما يحقّ لهذا الحساب أن يراه منها */
export type SkillTab = PlanTrack | 'course' | 'talk'
// eslint-disable-next-line react-refresh/only-export-components
export function useSkillTabs(manager: boolean): { d: Academic | null; tabs: [SkillTab, string][]; has: (k: PlanTrack) => boolean } {
  const { data: d } = useLoader(loadAcademic), { user } = useAuth(), tracks = useTracks()
  if (!d) return { d: null, tabs: [], has: () => false }
  const general = ([['mental', 'الحساب الذهني'], ['write', 'التعبير المتدرّج'], ['lit', 'لغتي المتقدّمة']] as [PlanTrack, string][]).filter(([k]) => manager || trackClasses(k, d, false, user?.id, k !== 'write' && !!tracks?.has(k)).length > 0)
  const g7 = manager || (general.some(([k]) => k === 'write' || k === 'mental') && d.classes.some((c) => c.gradeLevel === 7 && d.teaching.some((t) => t.teacherId === user?.id && t.classId === c.id && !t.endDate)))
  return { d, tabs: [...(talkClasses(d, manager, user?.id).length ? [['talk', 'محادثة الإنجليزية']] : []), ...general, ...(g7 ? [['course', 'جدول المهارات']] : [])] as [SkillTab, string][], has: (k) => k !== 'write' && !!tracks?.has(k) }
}
export function SkillPlan({ k, d, manager, access }: { k: SkillTab; d: Academic; manager: boolean; access: boolean }) {
  const { user } = useAuth()
  return k === 'talk' ? <div className="ps"><TalkPlan d={d} manager={manager} /></div> : k === 'course' ? <div className="ps"><CoursePlan d={d} manager={manager} me={user?.id} /></div> : <div className="ps"><TrackPlan key={k} track={k} d={d} manager={manager} access={access} /></div>
}
