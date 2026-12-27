/** 🧭 مسارات بنان — شاشة الطاقم: خريطة الفهم، فتح المحطات، مهام اليوم، القراءة الجهرية، ومراجعة الأسئلة وامتحان الوحدة (للإدارة).
 *  القواعد مطبّقة في قاعدة البيانات: المعلمة ترى مادتها وصفوفها فقط، والاعتماد للإدارة. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { EmptyState, LoadingState, Notice, Tabs } from '../../components/ui'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { loadAcademic, today, useLoader, useToast } from '../../pages/admin/shared'
import { SendToStudents } from '../students/StaffStudents'
import { CardView, Feedback, ItemView, MarkText, Passage, Tx } from './item'
import type { Card, PItem, Region } from './item'
import { ExamPlans } from './ExamPlans'
import { GOAL_ONLY, ErrorRow, loadErrors, PilotBoard, ReadyPlan, TeacherInbox } from './Pilot'
import type { ErrRow } from './Pilot'
import { LoadPlan } from './LoadPlan'
import { TeachProgress } from './TeachProgress'
import { Programs } from './ProgPlan'
import { bare, speak } from './speech'
import type { Gloss } from './speech'
import './paths-staff.css'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any
interface Unit { id: number; title: string; lang: string; subject_id: number; grade_level: number; exam_material_id: number | null }
interface Station { id: number; unit_id: number; title: string; page_from: number; page_to: number; sort: number; concepts: string[]; learn: Card[]; learn_ok: boolean; passage: { title: string; text: string } | null; aloud: { title: string; text: string; secs: number; errs?: number } | null }
interface Item { id: number; station_id: number | null; level: string; kind: string; concept: string | null; body: Any; page: number | null; status: 'draft' | 'approved' | 'rejected'; sort: number }
interface ClassRow { station_id: number; levels: string[]; aloud_secs: number | null; aloud_extra: Record<string, number>; aloud_errs: number | null; aloud_errs_extra: Record<string, number>; free: boolean }
interface AloudRow { id: number; student_id: number; station_id: number; tries: number; path: string | null; secs: number | null; limit_secs: number | null; sent_at: string | null; status: string; feedback: string | null; errs: number[] | null; max_errs: number | null }
interface Task { id: number; station_id: number; level: string; student_ids: number[] | null; due_date: string }
const LV: [string, string][] = [['learn', 'فهم الفكرة'], ['aloud', 'قراءة جهرية'], ['easy', 'سهل'], ['medium', 'متوسط'], ['hard', 'التحدي'], ['quiz', 'كويز المحطة']]
const KIND: Record<string, string> = { choice: 'اختيار', tf: 'صح وخطأ', sort: 'تصنيف بالسحب', order: 'ترتيب', place: 'سحب إلى شكل فن', color: 'تلوين شكل فن', match: 'توصيل', short: 'سؤال كتابي' }
const PLAY = ['easy', 'medium', 'hard']
const mmss = (x: number) => `${num(Math.floor(x / 60))}:${String(x % 60).padStart(2, '0').replace(/\d/g, (d) => num(+d))}`
async function q<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(/row-level|permission/i.test(error.message) ? 'لا تملك صلاحية تنفيذ هذا الإجراء.' : error.message)
  return data as T
}
const sb = () => supabase!

/** مسارات بنان: لوحة التجربة (للإدارة)، والخطة (تسلسل الدروس)، وما يحتاج إلى شرح، ثم المحطات. */
type PTab = 'exams' | 'board' | 'load' | 'inbox' | 'plan' | 'stations' | 'taught' | 'read'
/** only: شاشة واحدة بلا تبويبات (لكل منها بطاقتها في الباب)، وgo للانتقال بينها. وبدونه كل التبويبات. */
export function PathsStaff({ only, go }: { only?: PTab; go?: (id: string) => void }) {
  const { user } = useAuth()
  const manager = user?.role === 'admin' || user?.role === 'assistant'
  const [t, setT] = useState<PTab | null>(() => (location.hash.match(/^#paths-(exams|inbox|plan|stations|taught|read|write)$/)?.[1].replace('write', 'read') as PTab) ?? null), v = (only === 'plan' ? t === 'exams' ? t : only : only) ?? t ?? (manager ? 'board' : 'plan')
  const jump = (x: PTab) => (go ? go(`paths-${x}`) : setT(x))
  const extra = manager && !only, [ex, setEx] = useState(manager)
  // المعلمة ترى التبويب حين تُشغَّل خطط الامتحانات لصفٍّ تدرّسه
  useEffect(() => { if (!manager) sb().rpc('exam_can').then(({ data }) => setEx(data === true)) }, [manager])
  return (
    <>
      {only === 'plan' && !manager && ex && <Tabs tabs={[{ id: 'plan' as const, label: 'الخطة' }, { id: 'exams' as const, label: 'خطط الامتحانات' }]} value={v as 'plan' | 'exams'} onChange={setT} />}
      {only === undefined && <Tabs tabs={[...(extra ? [{ id: 'board' as const, label: 'لوحة التجربة' }] : []), { id: 'plan' as const, label: 'الخطة' }, ...(ex ? [{ id: 'exams' as const, label: 'خطط الامتحانات' }] : []), { id: 'read' as const, label: 'البرامج' }, { id: 'inbox' as const, label: 'يحتاجون إلى شرح' }, ...(manager ? [{ id: 'taught' as const, label: 'تقدّم الشرح' }] : []), { id: 'stations' as const, label: 'المحطات والمواد' }, ...(extra ? [{ id: 'load' as const, label: 'وقت الواجبات' }] : [])]} value={v} onChange={setT} />}
      <div style={{ marginTop: 14 }}>{v === 'board' ? <PilotBoard onAloud={() => jump('stations')} /> : v === 'exams' ? <ExamPlans /> : v === 'taught' && manager ? <TeachProgress /> : v === 'read' ? <Programs manager={manager} first={location.hash === '#paths-write' ? 'write' : 'read'} /> : v === 'load' ? <LoadHome /> : v === 'inbox' ? <TeacherInbox onAloud={() => jump('stations')} /> : v === 'plan' ? <ReadyPlan manager={manager} onExam={() => jump('stations')} /> : <StationsView />}</div>
    </>
  )
}
/** سقف الوقت للصفوف التجريبية الآن */
function LoadHome() {
  const { data: d } = useLoader(loadAcademic)
  return !d ? <LoadingState rows={4} /> : <div className="ps pi"><LoadPlan classes={d.classes.filter((c) => /تجريبي/.test(c.name))} d={d} /></div>
}
function StationsView() {
  const { user } = useAuth()
  const manager = user?.role === 'admin' || user?.role === 'assistant'
  const { data: d } = useLoader(loadAcademic)
  const [units, setUnits] = useState<Unit[] | null>(null), [err, setErr] = useState('')
  const [uid, setUid] = useState<number | null>(null)
  const [tab, setTab] = useState<'follow' | 'open' | 'review'>('follow')
  const [stations, setStations] = useState<Station[] | null>(null)
  const loadU = useCallback(() => q<Unit[]>(sb().from('path_units').select('*').order('sort')).then((l) => { const x = l.filter((y) => !GOAL_ONLY.includes(y.id)); setUnits(x); setUid((o) => o ?? x[0]?.id ?? null) }).catch((e) => setErr(e.message)), [])
  const loadS = useCallback(() => { if (uid) q<Station[]>(sb().from('path_stations').select('*').eq('unit_id', uid).order('sort')).then(setStations).catch((e) => setErr(e.message)) }, [uid])
  useEffect(() => { loadU() }, [loadU])
  useEffect(() => { setStations(null); loadS() }, [loadS])
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!units || !d) return <LoadingState rows={4} />
  if (!units.length) return <EmptyState title="لا توجد مسارات لموادك بعد" text="تظهر هنا عندما تُجهَّز وحدة لصفّك ومادتك." />
  const u = units.find((x) => x.id === uid)!
  const classes = d.classes.filter((c) => (c.status === 'active' || (manager && /تجريبي/.test(c.name))) && c.gradeLevel === u.grade_level)
  return (
    <div className="ps pt-light">
      <div className="chips">{units.map((x) => <button key={x.id} type="button" className="mg-cat" aria-selected={x.id === uid} onClick={() => setUid(x.id)}>{d.subjects.find((s) => s.id === x.subject_id)?.name}: {x.title}</button>)}</div>
      <Tabs tabs={[{ id: 'follow' as const, label: 'متابعة الصف' }, { id: 'open' as const, label: 'فتح المحطات والمهام' }, ...(manager ? [{ id: 'review' as const, label: 'مراجعة الأسئلة' }] : [])]} value={tab} onChange={setTab} />
      {!stations ? <LoadingState rows={4} /> : tab === 'review' ? <Review key={u.id} u={u} stations={stations} reload={() => { loadS(); loadU() }} />
        : !classes.length ? <EmptyState title="لا يوجد صف بهذا المستوى" />
          : <ClassView key={u.id + tab} u={u} mode={tab} stations={stations} classes={classes} students={d.students.filter((x) => x.status === 'active')} manager={manager} />}
    </div>
  )
}

function ClassView({ u, mode, stations, classes, students, manager }: { u: Unit; mode: 'follow' | 'open'; stations: Station[]; classes: { id: number; name: string }[]; students: { id: number; fullName: string; classId: number | null }[]; manager: boolean }) {
  const toast = useToast()
  const [cid, setCid] = useState(classes[0].id)
  const studs = useMemo(() => students.filter((s) => s.classId === cid), [students, cid])
  const [x, setX] = useState<{ cls: ClassRow[]; prog: Any[]; sess: Any[]; aloud: AloudRow[]; tasks: Task[]; items: { id: number; station_id: number; concept: string }[]; ready: Record<string, number> } | null>(null)
  const load = useCallback(async () => {
    const st = stations.map((s) => s.id), ids = studs.map((s) => s.id)
    try {
      const [cls, prog, sess, aloud, tasks, items] = await Promise.all([
        q<ClassRow[]>(sb().from('path_class').select('*').eq('class_id', cid).in('station_id', st)),
        ids.length ? q<Any[]>(sb().from('path_progress').select('*').in('student_id', ids).in('station_id', st)) : [],
        ids.length ? q<Any[]>(sb().from('path_sessions').select('student_id, station_id, level, item_ids, answers, correct, total, stars, status, created_at').in('student_id', ids).in('station_id', st).eq('status', 'done').order('id', { ascending: false }).limit(600)) : [],
        ids.length ? q<AloudRow[]>(sb().from('path_aloud').select('*').in('student_id', ids).in('station_id', st)) : [],
        q<Task[]>(sb().from('path_tasks').select('*').eq('class_id', cid).in('station_id', st).eq('active', true).order('due_date')),
        q<Any[]>(sb().from('path_items').select('id, station_id, concept, level, status').eq('unit_id', u.id).neq('level', 'exam').limit(1000)),
      ])
      const ready: Record<string, number> = {}
      for (const i of items) if (i.status === 'approved') ready[`${i.station_id}-${i.level}`] = (ready[`${i.station_id}-${i.level}`] ?? 0) + 1
      setX({ cls, prog, sess, aloud, tasks, items, ready })
    } catch (e) { toast.fail(e) }
  }, [cid, studs, stations, u.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setX(null); load() }, [load])
  const picker = classes.length > 1 && <div className="chips">{classes.map((c) => <button key={c.id} type="button" className="mg-cat" aria-selected={c.id === cid} onClick={() => setCid(c.id)}>{c.name}</button>)}</div>
  if (!x) return <>{picker}<LoadingState rows={4} />{toast.node}</>
  return <>{picker}{mode === 'follow' ? <Follow stations={stations} studs={studs} x={x} reload={load} /> : <Open u={u} cid={cid} stations={stations} studs={studs} x={x} reload={load} manager={manager} />}{toast.node}</>
}

/* ================= المتابعة ================= */
function Follow({ stations, studs, x, reload }: { stations: Station[]; studs: { id: number; fullName: string }[]; x: Any; reload: () => void }) {
  const fresh = (s: number) => x.aloud.filter((a: AloudRow) => a.station_id === s && a.status === 'sent').length // تسجيلات تنتظر التصحيح
  const [sid, setSid] = useState(() => (stations.find((s) => fresh(s.id)) ?? stations.find((s) => x.sess.some((y: Any) => y.station_id === s.id)) ?? stations[0]).id)
  const st = stations.find((s) => s.id === sid)!
  const conceptOf = new Map<number, { c: string; s: number }>(x.items.map((i: Any) => [i.id, { c: i.concept, s: i.station_id }]))
  // آخر الإجابات لكل فكرة (حتى ٨): الأحدث يعبّر عن الفهم الحالي
  const cell = (stu: number, c: string): number | null => {
    const a: boolean[] = []
    for (const s of x.sess) if (s.student_id === stu) for (const [id, v] of Object.entries(s.answers ?? {}) as [string, { ok: boolean }][]) { const k = conceptOf.get(+id); if (k && k.s === sid && k.c === c) a.push(v.ok) }
    const l = a.slice(0, 8)
    return l.length < 2 ? null : (l.filter(Boolean).length / l.length) * 100
  }
  const rows = studs.map((s) => ({ s, v: st.concepts.map((c) => cell(s.id, c)) }))
  const low = st.concepts.map((c, i) => ({ c, who: rows.filter((r) => r.v[i] != null && r.v[i]! < 60).map((r) => r.s.fullName.split(' ')[0]) })).sort((a, b) => b.who.length - a.who.length)[0]
  const any = rows.some((r) => r.v.some((v) => v != null))
  const stars = (stu: number, s: number) => PLAY.reduce((a, k) => a + Number(x.prog.find((p: Any) => p.student_id === stu && p.station_id === s)?.stars?.[k] ?? 0), 0)
  return (
    <>
      <div className="chips">{stations.map((s) => <button key={s.id} type="button" className="mg-pick mg-chip" aria-pressed={s.id === sid} onClick={() => setSid(s.id)}>{s.title}{fresh(s.id) > 0 && ` · تسجيلات جديدة: ${num(fresh(s.id))}`}</button>)}</div>
      <section className="ps-say"><b>{!any ? 'لم يتدرّب أحد في هذه المحطة بعد' : low?.who.length ? `اليوم: ٥ دقائق مع ${low.who.join(' و')} على «${low.c}»` : 'لا أحد يحتاج إلى شرح إضافي في هذه المحطة اليوم'}</b></section>
      <div className="ps-scroll"><table className="ps-map"><thead><tr><th>الطالب</th><th>النجوم</th>{st.concepts.map((c) => <th key={c}>{c}</th>)}<th>الكويز</th></tr></thead><tbody>
        {rows.map(({ s, v }) => { const qz = x.sess.find((y: Any) => y.student_id === s.id && y.station_id === sid && y.level === 'quiz'); return (
          <tr key={s.id}><th>{s.fullName}</th><td className="n">{num(stars(s.id, sid))} / {num(9)}</td>{v.map((p, i) => <td key={i} className={p == null ? 'z' : p >= 80 ? 'h' : p >= 60 ? 'm' : 'l'}>{p == null ? '—' : p >= 80 ? 'أتقن' : p >= 60 ? 'قريب' : 'يحتاج شرحًا'}</td>)}<td className="n">{qz ? `${num(qz.correct)} من ${num(qz.total)}` : '—'}</td></tr>) })}
      </tbody></table></div>
      <ErrorsForTeacher st={st} studs={studs} />
      {st.aloud && !/[\u0621-\u064A]/.test(st.aloud.text) && <Words key={st.id} st={st} studs={studs} />}
      {st.aloud && <AloudList st={st} studs={studs} rows={x.aloud.filter((a: AloudRow) => a.station_id === sid)} cls={x.cls.find((c: ClassRow) => c.station_id === sid)} reload={reload} />}
    </>
  )
}
const maxErrs = (st: Station, c: ClassRow | undefined, stu?: number) => (stu != null ? c?.aloud_errs_extra?.[stu] : undefined) ?? c?.aloud_errs ?? st.aloud!.errs ?? 10
/** الأفكار التي تكرر فيها الخطأ رغم الإعادة: تحتاج شرحًا من المعلمة */
function ErrorsForTeacher({ st, studs }: { st: Station; studs: { id: number; fullName: string }[] }) {
  const toast = useToast()
  const [rows, setRows] = useState<ErrRow[]>([])
  const load = useCallback(() => { loadErrors(studs.map((s) => s.id)).then((r) => setRows(r.filter((x) => x.station_id === st.id))).catch(toast.fail) }, [st.id, studs]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])
  const need = rows.filter((r) => r.state === 'teacher'), soon = rows.filter((r) => ['retry', 'check'].includes(r.state))
  if (!need.length && !soon.length) return <>{toast.node}</>
  return <section className="ps-st"><h3>تحتاج إلى شرح منكِ</h3>
    {!need.length && <p className="muted">لا شيء الآن. النظام يعيد {num(soon.length)} من الأفكار على الطلاب.</p>}
    {need.map((r) => <ErrorRow key={`${r.student_id}-${r.concept}`} r={r} who={studs.find((s) => s.id === r.student_id)?.fullName ?? ''} done={() => q(sb().rpc('path_explain', { p_student: r.student_id, p_station: r.station_id, p_concept: r.concept })).then(() => { toast.ok('سيعيد النظام السؤال عنها للتأكد'); load() }).catch(toast.fail)} />)}{toast.node}</section>
}
/** كلمات نص القراءة بالإنجليزية: ما ضغط عليه الطلاب، ومعانيها للمراجعة والاعتماد */
function Words({ st, studs }: { st: Station; studs: { id: number; fullName: string }[] }) {
  const toast = useToast()
  const [g, setG] = useState<Gloss[]>([]), [ok, setOk] = useState(false), [taps, setTaps] = useState<{ student_id: number; at: number }[]>([]), [busy, setBusy] = useState(false), [open, setOpen] = useState(false)
  useEffect(() => {
    q<{ gloss: Gloss[]; gloss_ok: boolean }[]>(sb().from('path_stations').select('gloss, gloss_ok').eq('id', st.id)).then((r) => { setG(r[0]?.gloss ?? []); setOk(!!r[0]?.gloss_ok) }).catch(toast.fail)
    if (studs.length) q<{ student_id: number; at: number }[]>(sb().from('path_word_taps').select('student_id, at').eq('station_id', st.id).in('student_id', studs.map((s) => s.id)).limit(5000)).then(setTaps).catch(toast.fail)
  }, [st.id, studs]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (on: boolean) => { setBusy(true); try { await q(sb().rpc('path_gloss_save', { p_station: st.id, p_ar: g.map((x) => x.ar), p_ok: on })); setOk(on); toast.ok(on ? 'اعتُمدت المعاني وتظهر للطلاب' : 'أُخفيت المعاني عن الطلاب'); if (on) setOpen(false) } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  const words = st.aloud!.text.split(/\s+/).filter(Boolean), by = new Map<string, { w: string; who: Set<number> }>()
  for (const t of taps) { const x = g.find((y) => y.at.includes(t.at)), w = x?.en ?? bare(words[t.at] ?? ''), k = w.toLowerCase(); if (k) { if (!by.has(k)) by.set(k, { w, who: new Set() }); by.get(k)!.who.add(t.student_id) } }
  const top = [...by.values()].sort((a, b) => b.who.size - a.who.size).slice(0, 12)
  return (
    <section className="ps-st"><div className="ps-sth"><h3>كلمات النص</h3>{g.length > 0 && <span className="muted">{ok ? 'المعاني معتمدة' : 'المعاني تنتظر الاعتماد'}</span>}</div>
      {top.length > 0 ? <><p>كلمات ضغط عليها الطلاب ليسمعوها، فتُراجع معهم في الحصة. الرقم عدد الطلاب:</p><div className="chips">{top.map((x) => <button key={x.w} type="button" className="mg-pick mg-chip" dir="ltr" title={[...x.who].map((i) => studs.find((s) => s.id === i)?.fullName).join('، ')} onClick={() => speak([x.w], 0.75)}>{x.w} · {num(x.who.size)}</button>)}</div></> : <p className="muted">عندما يضغط الطلاب على كلمات لا يعرفونها تظهر هنا.</p>}
      {g.length > 0 && <button type="button" className={'btn btn-sm ' + (ok ? 'btn-ghost' : 'btn-primary')} style={{ justifySelf: 'start' }} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'إغلاق المعاني' : ok ? 'تعديل المعاني' : 'مراجعة المعاني واعتمادها'}</button>}
      {open && <><p className="muted">المعنى حسب الجملة. الضغط على الكلمة يُسمعها، والخانة الفارغة لا يظهر لها معنى.</p>
        <div className="ps-gl">{g.map((x, i) => <label key={i}><button type="button" dir="ltr" onClick={() => speak([x.en], 0.75)}>{x.en}</button><input className="input" maxLength={80} value={x.ar} aria-label={`معنى ${x.en}`} onChange={(e) => setG((l) => l.map((y, k) => (k === i ? { ...y, ar: e.target.value } : y)))} /></label>)}</div>
        <div className="ps-row"><button type="button" className="btn btn-primary" disabled={busy} onClick={() => save(true)}>{ok ? 'حفظ التعديل' : 'اعتماد المعاني'}</button>{ok && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => save(false)}>إخفاؤها عن الطلاب</button>}</div></>}
      {toast.node}</section>
  )
}
function AloudList({ st, studs, rows, cls, reload }: { st: Station; studs: { id: number; fullName: string }[]; rows: AloudRow[]; cls?: ClassRow; reload: () => void }) {
  return <section><h3>القراءة الجهرية</h3>{studs.map((s) => { const r = rows.find((x) => x.student_id === s.id); return <AloudCard key={`${s.id}-${r?.path ?? ''}`} name={s.fullName} r={r} st={st} max={maxErrs(st, cls, s.id)} reload={reload} /> })}</section>
}
/** المعلمة تستمع وتضغط على كل كلمة خاطئة، والنظام يعدّ: ضمن الحد يُعتمد، وما زاد عليه يعود إلى الطالب وكلماته ملوّنة. */
function AloudCard({ name, r, st, max, reload }: { name: string; r?: AloudRow; st: Station; max: number; reload: () => void }) {
  const toast = useToast()
  const [open, setOpen] = useState(false), [url, setUrl] = useState(''), [fb, setFb] = useState(r?.feedback ?? ''), [busy, setBusy] = useState(false), [errs, setErrs] = useState<number[]>(r?.errs ?? [])
  const au = useRef<HTMLAudioElement>(null)
  useEffect(() => { if (open && r?.path) sb().storage.from('recordings').createSignedUrl(r.path, 3600).then(({ data }) => { if (data?.signedUrl) setUrl(data.signedUrl); else toast.fail(new Error('تعذّر فتح التسجيل. حدّث الصفحة وحاول مرة أخرى.')) }) }, [open, r?.path]) // eslint-disable-line react-hooks/exhaustive-deps
  const words = st.aloud!.text.split(/\s+/).filter(Boolean).length, over = errs.length > max
  const review = async (ok: boolean) => {
    setBusy(true)
    try { const good = await q<boolean>(sb().rpc('path_aloud_review', { p_id: r!.id, p_ok: ok, p_feedback: fb, p_errs: errs, p_path: r!.path })); toast.ok(good ? 'اعتُمدت القراءة' : 'عاد النص إلى الطالب ليسجّل من جديد'); setOpen(false); reload() } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  const state = r?.status === 'ok' ? ' · معتمد' : r?.status === 'redo' ? ' · عاد إلى الطالب' : ' · جديد'
  return (
    <div className="ps-aloud"><div className="ps-sth"><div className="ps-who"><b>{name}</b><small className="muted">{!r ? 'لم يحاول بعد' : !r.sent_at ? `محاولات: ${num(r.tries)}، ولم يُنهِ النص ضمن الوقت بعد` : `أنهى في ${mmss(r.secs!)} من ${mmss(r.limit_secs!)} · ${num(Math.round(words / (r.secs! / 60)))} كلمة في الدقيقة · محاولات: ${num(r.tries)}${r.errs && r.status !== 'sent' ? ` · أخطاء: ${num(r.errs.length)} من ${num(r.max_errs ?? max)}` : ''}${state}`}</small></div>
      {r?.sent_at && <button type="button" className={`btn btn-sm ${r.status === 'sent' && !open ? 'btn-primary' : 'btn-ghost'}`} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'إغلاق' : r.status === 'sent' ? 'استمع وصحّح' : 'راجع التصحيح'}</button>}</div>
      {open && <>
        <div className="ps-listen"><div className="ps-row"><b className={'ps-cnt' + (over ? ' over' : '')} role="status">الأخطاء: {num(errs.length)} من {num(max)}</b><button type="button" className="btn btn-ghost btn-sm" disabled={!url} onClick={() => { if (au.current) au.current.currentTime = Math.max(0, au.current.currentTime - 5) }}>ارجع ٥ ثوانٍ</button>{errs.length > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setErrs([])}>امسح العلامات</button>}</div>
          {url && <audio ref={au} controls preload="none" src={url} controlsList="nodownload" />}</div>
        <p className="muted">شغّل التسجيل، واضغط على كل كلمة أخطأ فيها الطالب أو تركها. اضغط عليها مرة ثانية لإلغائها.</p>
        <article className="ps-text" dir={/[\u0621-\u064A]/.test(st.aloud!.text) ? 'rtl' : 'ltr'}><MarkText text={st.aloud!.text} marks={errs} onWord={(i) => setErrs((e) => (e.includes(i) ? e.filter((y) => y !== i) : [...e, i]))} /></article>
        <input className="input" maxLength={500} value={fb} onChange={(e) => setFb(e.target.value)} placeholder="ملاحظة للطالب (اختياري)" aria-label={`ملاحظة إلى ${name}`} />
        {over && <p><b>تجاوز الحد المسموح.</b> يعود النص إلى الطالب والكلمات ملوّنة عنده ليتدرّب عليها. ولتغيير الحد له، أضف استثناءً من «فتح المحطات والمهام».</p>}
        <div className="ps-row">{!over && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => review(true)}>اعتمد القراءة</button>}<button type="button" className={`btn ${over ? 'btn-primary' : 'btn-ghost'}`} disabled={busy} onClick={() => review(false)}>أعده إلى الطالب</button></div></>}
      {toast.node}</div>
  )
}

/* ================= الفتح والمهام ================= */
function Open({ u, cid, stations, studs, x, reload, manager }: { u: Unit; cid: number; stations: Station[]; studs: { id: number; fullName: string }[]; x: Any; reload: () => void; manager: boolean }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false), [send, setSend] = useState<Any>(null)
  const row = (s: number): ClassRow => x.cls.find((c: ClassRow) => c.station_id === s) ?? { station_id: s, levels: [], aloud_secs: null, aloud_extra: {}, aloud_errs: null, aloud_errs_extra: {}, free: false }
  const has = (s: Station, l: string) => (l === 'learn' ? s.learn_ok : l === 'aloud' ? !!s.aloud && s.learn_ok : (x.ready[`${s.id}-${l}`] ?? 0) >= (l === 'quiz' ? 3 : 5))
  const save = async (s: number, p: Partial<ClassRow>) => {
    setBusy(true)
    try { await q(sb().from('path_class').upsert({ class_id: cid, ...row(s), ...p, updated_at: new Date().toISOString() })); await reload() } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  const [t, setT] = useState({ s: stations[0].id, l: 'easy', due: today(), who: 0 })
  const addTask = async () => {
    const r = row(t.s); setBusy(true)
    try {
      if (!r.levels.includes(t.l)) await q(sb().from('path_class').upsert({ class_id: cid, ...r, levels: [...r.levels, t.l], updated_at: new Date().toISOString() }))
      await q(sb().from('path_tasks').insert({ class_id: cid, station_id: t.s, level: t.l, due_date: t.due, student_ids: t.who ? [t.who] : null })); toast.ok('ظهرت في «مهام اليوم» عند الطلاب'); await reload()
    } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  const endTask = async (id: number) => { try { await q(sb().from('path_tasks').update({ active: false }).eq('id', id)); reload() } catch (e) { toast.fail(e) } }
  const openExam = async () => { try { const m = await q<Any>(sb().from('generated_materials').select('*').eq('id', u.exam_material_id!).single()); setSend({ id: m.id, title: m.title, kind: m.kind, classId: cid, subjectId: m.subject_id, content: m.content }) } catch (e) { toast.fail(e) } }
  const ts = stations.find((s) => s.id === t.s)!, avail = LV.filter(([l]) => has(ts, l))
  const taskDone = (k: Task, s: number) => { const p = x.prog.find((y: Any) => y.student_id === s && y.station_id === k.station_id); return k.level === 'learn' ? !!p?.learned : k.level === 'aloud' ? x.aloud.some((a: AloudRow) => a.student_id === s && a.station_id === k.station_id && ['sent', 'ok'].includes(a.status)) : k.level === 'quiz' ? x.sess.some((y: Any) => y.student_id === s && y.station_id === k.station_id && y.level === 'quiz') : Number(p?.stars?.[k.level] ?? 0) > 0 }
  return (
    <>
      <p className="muted">اضغط على المستوى لتفتحه أو تغلقه. الكويز يُفتح للجميع في الوقت نفسه، ونتيجته مؤشر لكِ ولا تدخل دفتر العلامات.</p>
      {stations.map((s) => { const r = row(s.id), can = LV.filter(([l]) => (l !== 'aloud' || s.aloud) && has(s, l)).map(([l]) => l), base = can.filter((l) => l !== 'quiz'); return (
        <section key={s.id} className="ps-st"><div className="ps-sth"><b>{num(s.sort)}. {s.title}</b>{can.length > 0 && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => save(s.id, { levels: base.every((l) => r.levels.includes(l)) ? [] : [...new Set([...r.levels, ...base])] })}>{base.every((l) => r.levels.includes(l)) ? 'أغلق المحطة' : 'افتح المحطة كلها'}</button>}</div>
          {!can.length ? <small className="muted">{manager ? 'لم تُعتمد أسئلتها بعد. اعتمدها من «مراجعة الأسئلة».' : 'قيد المراجعة عند الإدارة.'}</small> :
            <div className="chips">{LV.filter(([l]) => l !== 'aloud' || s.aloud).map(([l, n]) => <button key={l} type="button" className="mg-pick mg-chip" disabled={busy || !can.includes(l)} aria-pressed={r.levels.includes(l)} onClick={() => save(s.id, { levels: r.levels.includes(l) ? r.levels.filter((y) => y !== l) : [...r.levels, l] })}>{r.levels.includes(l) ? '✓ ' : ''}{n}</button>)}</div>}
          {can.length > 0 && <label className="ps-free"><input type="checkbox" checked={r.free} disabled={busy} onChange={(e) => save(s.id, { free: e.target.checked })} /> بدون ترتيب: يدخل الطالب أي مستوى مفتوح حتى لو لم ينجز ما قبله</label>}
          {s.aloud && can.includes('aloud') && <AloudTime s={s} r={r} studs={studs} busy={busy} save={(p) => save(s.id, p)} />}
        </section>) })}
      <section className="ps-st"><h3>مهام اليوم</h3><p className="muted">كلّف الصف أو طالبًا واحدًا بمستوى من المسار، فيظهر في «مهام اليوم» عند الطالب حتى ينجزه.</p>
        <div className="ps-row">
          <select className="input" aria-label="المحطة" value={t.s} onChange={(e) => setT({ ...t, s: +e.target.value })}>{stations.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>
          <select className="input" aria-label="المستوى" value={t.l} onChange={(e) => setT({ ...t, l: e.target.value })}>{avail.map(([l, n]) => <option key={l} value={l}>{n}</option>)}</select>
          <select className="input" aria-label="لمن" value={t.who} onChange={(e) => setT({ ...t, who: +e.target.value })}><option value={0}>كل الصف</option>{studs.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}</select>
          <input className="input" type="date" aria-label="آخر موعد" min={today()} value={t.due} onChange={(e) => setT({ ...t, due: e.target.value })} />
          <button type="button" className="btn btn-primary" disabled={busy || !t.due || !avail.some(([l]) => l === t.l)} onClick={addTask}>أضف المهمة</button></div>
        {x.tasks.map((k: Task) => { const who = k.student_ids ?? studs.map((s) => s.id); return <div key={k.id} className="ps-task"><span><b>{stations.find((s) => s.id === k.station_id)?.title}</b>: {LV.find(([l]) => l === k.level)?.[1]}<small className="muted"> · حتى {new Date(k.due_date + 'T00:00').toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'numeric' })} · أنجزها {num(who.filter((s) => taskDone(k, s)).length)} من {num(who.length)}</small></span><button type="button" className="btn btn-ghost btn-sm" onClick={() => endTask(k.id)}>أنهِ المهمة</button></div> })}</section>
      <section className="ps-st"><div className="ps-sth"><h3>امتحان الوحدة</h3><button type="button" className="btn btn-primary btn-sm" disabled={!u.exam_material_id} onClick={openExam}>أرسل الامتحان للصف</button></div><p className="muted">{u.exam_material_id ? 'يصل للطلاب في «مهام اليوم» بموعد ومدة تحددينهما، وتنزل العلامات مسودة في دفتر العلامات لتراجعيها.' : manager ? 'يظهر هنا بعد أن تعتمد أسئلته من «مراجعة الأسئلة».' : 'قيد المراجعة عند الإدارة.'}</p></section>
      {send && <SendToStudents material={send} onClose={() => setSend(null)} />}{toast.node}
    </>
  )
}
function AloudTime({ s, r, studs, busy, save }: { s: Station; r: ClassRow; studs: { id: number; fullName: string }[]; busy: boolean; save: (p: Partial<ClassRow>) => void }) {
  const base = r.aloud_secs ?? s.aloud!.secs, bm = maxErrs(s, r), [v, setV] = useState(String(base)), [m, setM] = useState(String(bm)), [who, setWho] = useState(0), [ex, setEx] = useState(''), [em, setEm] = useState('')
  useEffect(() => setV(String(base)), [base])
  useEffect(() => setM(String(bm)), [bm])
  const ok = (z: string) => +z >= 20 && +z <= 600, okm = (z: string) => z.trim() !== '' && +z >= 0 && +z <= 100
  const ids = [...new Set([...Object.keys(r.aloud_extra), ...Object.keys(r.aloud_errs_extra)])]
  return (
    <div className="ps-time"><b>القراءة الجهرية: {mmss(base)} دقيقة، والأخطاء المسموحة {num(bm)}</b><small className="muted">{num(s.aloud!.text.split(/\s+/).length)} كلمة. يتوقف التسجيل وحده عند انتهاء الوقت. وعند التصحيح تضغط المعلمة على الكلمات الخاطئة، فإن زادت على الحد عاد النص إلى الطالب.</small>
      <div className="ps-row"><label>الوقت للصف (ثوانٍ)<input className="input" type="number" min={20} max={600} step={10} value={v} onChange={(e) => setV(e.target.value)} /></label><label>الأخطاء المسموحة للصف<input className="input" type="number" min={0} max={100} value={m} onChange={(e) => setM(e.target.value)} /></label><button type="button" className="btn btn-primary btn-sm" disabled={busy || !ok(v) || !okm(m) || (+v === base && +m === bm)} onClick={() => save({ aloud_secs: Math.round(+v), aloud_errs: Math.round(+m) })}>احفظ</button></div>
      <div className="ps-row"><label>استثناء لطالب<select className="input" value={who} onChange={(e) => setWho(+e.target.value)}><option value={0}>اختر الطالب</option>{studs.map((x) => <option key={x.id} value={x.id}>{x.fullName}</option>)}</select></label><label>وقته (ثوانٍ)<input className="input" type="number" min={20} max={600} step={10} placeholder="كالصف" value={ex} onChange={(e) => setEx(e.target.value)} /></label><label>أخطاؤه المسموحة<input className="input" type="number" min={0} max={100} placeholder="كالصف" value={em} onChange={(e) => setEm(e.target.value)} /></label><button type="button" className="btn btn-ghost btn-sm" disabled={busy || !who || (!ex && !em) || (!!ex && !ok(ex)) || (!!em && !okm(em))} onClick={() => { save({ ...(ex && { aloud_extra: { ...r.aloud_extra, [who]: Math.round(+ex) } }), ...(em && { aloud_errs_extra: { ...r.aloud_errs_extra, [who]: Math.round(+em) } }) }); setWho(0); setEx(''); setEm('') }}>أضف الاستثناء</button></div>
      {ids.map((id) => <span key={id} className="ps-ex">{studs.find((x) => x.id === +id)?.fullName}: {[r.aloud_extra[id] != null && mmss(r.aloud_extra[id]), r.aloud_errs_extra[id] != null && `أخطاء حتى ${num(r.aloud_errs_extra[id])}`].filter(Boolean).join('، ')} <button type="button" disabled={busy} onClick={() => { const n = { ...r.aloud_extra }, k = { ...r.aloud_errs_extra }; delete n[id]; delete k[id]; save({ aloud_extra: n, aloud_errs_extra: k }) }}>إلغاء</button></span>)}
    </div>
  )
}

/* ================= المراجعة والاعتماد (للإدارة) ================= */
const region = (b: Any, t: string): Region => { const A = (b.A ?? []).includes(t), B = (b.B ?? []).includes(t); return A ? (B ? 'ab' : 'a') : B ? 'b' : 'o' }
function solved(i: Item): { q: PItem; sol: unknown } {
  const b = i.body, q: PItem = { id: i.id, kind: i.kind, q: b.q, show: b.show, names: b.names, bins: b.bins, options: b.options?.map((t: string, k: number) => ({ i: k, t })) }
  if (i.kind === 'sort') { q.items = b.items.map((x: Any) => x.t); return { q, sol: Object.fromEntries(b.items.map((x: Any) => [x.t, x.b])) } }
  if (i.kind === 'place') { q.items = b.items; return { q, sol: Object.fromEntries(b.items.map((t: string) => [t, region(b, t)])) } }
  if (i.kind === 'order') { q.items = b.items; return { q, sol: b.items } }
  return { q, sol: b.answer }
}
function Review({ u, stations, reload }: { u: Unit; stations: Station[]; reload: () => void }) {
  const toast = useToast(), en = u.lang === 'en'
  const [items, setItems] = useState<Item[] | null>(null), [sid, setSid] = useState<number>(stations[0]?.id ?? 0), [lv, setLv] = useState('learn'), [busy, setBusy] = useState(false)
  const load = useCallback(() => q<Item[]>(sb().from('path_items').select('*').eq('unit_id', u.id).order('sort').limit(1000)).then(setItems).catch(toast.fail), [u.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])
  if (!items) return <LoadingState rows={5} />
  const st = stations.find((s) => s.id === sid), exam = sid === 0
  const list = items.filter((i) => (exam ? i.level === 'exam' : i.station_id === sid && i.level === lv))
  const left = (s: number, l?: string) => items.filter((i) => (s === 0 ? i.level === 'exam' : i.station_id === s) && (!l || i.level === l) && i.status === 'draft').length + (s && (!l || l === 'learn') && !stations.find((x) => x.id === s)!.learn_ok ? 1 : 0)
  const set = async (ids: number[], status: Item['status']) => {
    setBusy(true)
    try { await q(sb().from('path_items').update({ status, updated_at: new Date().toISOString() }).in('id', ids)); setItems((l) => l!.map((i) => (ids.includes(i.id) ? { ...i, status } : i))) } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  const approveLearn = async (ok: boolean) => { try { await q(sb().from('path_stations').update({ learn_ok: ok }).eq('id', sid)); toast.ok(ok ? 'اعتُمدت البطاقات' : 'أُلغي الاعتماد'); reload() } catch (e) { toast.fail(e) } }
  const publish = async () => { setBusy(true); try { await q(sb().rpc('path_publish_exam', { p_unit: u.id })); toast.ok('الامتحان جاهز، ترسله المعلمة من «فتح المحطات والمهام»'); reload() } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  const drafts = list.filter((i) => i.status === 'draft').map((i) => i.id), tl = left(sid || 0)
  return (
    <>
      <Notice tone="info">لا يظهر للطالب أي سؤال قبل اعتماده هنا، ثم فتح محطته للصف. الأسئلة كُتبت من صفحات الكتاب بمساعدة الذكاء الاصطناعي، فراجع الجواب والشرح، وعدّل ما يلزم.</Notice>
      <div className="chips">{stations.map((s) => <button key={s.id} type="button" className="mg-pick mg-chip" aria-pressed={sid === s.id} onClick={() => setSid(s.id)}>{left(s.id) ? '' : '✓ '}{s.title}{left(s.id) ? ` (${num(left(s.id))})` : ''}</button>)}<button type="button" className="mg-pick mg-chip" aria-pressed={exam} onClick={() => setSid(0)}>{left(0) ? '' : '✓ '}امتحان الوحدة{left(0) ? ` (${num(left(0))})` : ''}</button></div>
      {!exam && <Tabs tabs={[...LV.filter(([l]) => l !== 'aloud'), ['twin', 'أسئلة العلاج'] as [string, string], ['champ', 'تحدي الأبطال'] as [string, string]].map(([l, n]) => ({ id: l, label: (left(sid, l) ? '' : '✓ ') + n }))} value={lv} onChange={setLv} />}
      {!exam && lv === 'learn' && st ? <>
        <div className="ps-sth"><p className="muted">{num(st.learn.length)} بطاقات · صفحات الكتاب {num(st.page_from)}–{num(st.page_to)}</p><button type="button" className={'btn btn-sm ' + (st.learn_ok ? 'btn-ghost' : 'btn-primary')} onClick={() => approveLearn(!st.learn_ok)}>{st.learn_ok ? 'ألغِ الاعتماد' : 'اعتمد البطاقات'}</button></div>
        {st.passage && <Passage p={st.passage} en={en} open />}
        {st.learn.map((c, i) => <article key={st.id + '-' + i} className="ps-q"><b dir={en ? 'ltr' : 'rtl'}>{c.title}</b><CardView c={c} en={en} /></article>)}
      </> : <>
        <div className="ps-sth"><p className="muted">{num(list.length)} سؤالًا، بقي {num(drafts.length)} للمراجعة</p><div className="ps-row"><button type="button" className="btn btn-primary btn-sm" disabled={busy || !drafts.length} onClick={() => set(drafts, 'approved')}>اعتمد كل ما بقي هنا</button>{exam && <button type="button" className="btn btn-primary btn-sm" disabled={busy || tl > 0} onClick={publish}>{u.exam_material_id ? 'حدّث الامتحان' : 'جهّز الامتحان للمعلمة'}</button>}</div></div>
        {!exam && st?.passage && <Passage p={st.passage} en={en} />}
        {list.map((i) => <ItemCard key={i.id} i={i} en={en} busy={busy} set={(s) => set([i.id], s)} saved={(b) => setItems((l) => l!.map((y) => (y.id === i.id ? { ...y, body: b } : y)))} />)}
      </>}
      {toast.node}
    </>
  )
}
function ItemCard({ i, en, busy, set, saved }: { i: Item; en: boolean; busy: boolean; set: (s: Item['status']) => void; saved: (b: Any) => void }) {
  const toast = useToast(), b = i.body, [ed, setEd] = useState<Any>(null)
  const draw = ['choice', 'tf', 'sort', 'order', 'place', 'color'].includes(i.kind), s = draw ? solved(i) : null, dir = en ? 'ltr' : 'rtl'
  const save = async () => { try { await q(sb().from('path_items').update({ body: ed, updated_at: new Date().toISOString() }).eq('id', i.id)); saved(ed); setEd(null); toast.ok('حُفظ التعديل') } catch (e) { toast.fail(e) } }
  const bad = ed && (!String(ed.q).trim() || ed.options?.some((o: string) => !o.trim()) || (ed.options && new Set(ed.options.map((o: string) => o.trim())).size < ed.options.length))
  return (
    <article className={'ps-q ' + i.status}><small className="muted">{KIND[i.kind]} · {i.concept} · صفحة {num(i.page ?? 0)}{i.status === 'approved' ? ' · معتمد' : i.status === 'rejected' ? ' · مستبعد' : ''}</small>
      {ed ? <div className="ps-ed" dir={dir}>
        <label>السؤال<textarea className="input" rows={2} value={ed.q} onChange={(e) => setEd({ ...ed, q: e.target.value })} /></label>
        {ed.options?.map((o: string, k: number) => <div key={k} className="ps-row"><input type="radio" name={`a${i.id}`} aria-label="الجواب الصحيح" checked={ed.answer === k} onChange={() => { const why = { ...ed.why }; delete why[k]; setEd({ ...ed, answer: k, why }) }} /><input className="input" value={o} aria-label={`الخيار ${k + 1}`} onChange={(e) => setEd({ ...ed, options: ed.options.map((y: string, n: number) => (n === k ? e.target.value : y)) })} />{ed.answer !== k && i.level !== 'exam' && <input className="input" value={ed.why?.[k] ?? ''} placeholder="شرح هذا الخطأ" aria-label="شرح الخطأ" onChange={(e) => setEd({ ...ed, why: { ...ed.why, [k]: e.target.value } })} />}</div>)}
        {i.kind === 'tf' && <div className="chips">{[true, false].map((t) => <button key={String(t)} type="button" className="mg-pick mg-chip" aria-pressed={ed.answer === t} onClick={() => setEd({ ...ed, answer: t })}>{t ? 'صح' : 'خطأ'}</button>)}</div>}
        {i.kind === 'short' ? <label>الإجابة النموذجية<textarea className="input" rows={3} value={ed.model} onChange={(e) => setEd({ ...ed, model: e.target.value })} /></label> : i.kind !== 'match' && <label>الشرح<textarea className="input" rows={2} value={ed.explain ?? ''} onChange={(e) => setEd({ ...ed, explain: e.target.value })} /></label>}
        <div className="ps-row"><button type="button" className="btn btn-primary btn-sm" disabled={bad} onClick={save}>احفظ التعديل</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEd(null)}>إلغاء</button></div></div>
        : <>
          <b dir={dir}><Tx t={b.q} /></b>
          {s && <div dir={dir}><ItemView q={s.q} v={s.sol} set={() => {}} verdict={{ ok: true, solution: s.sol }} en={en} /></div>}
          {i.kind === 'match' && <ul dir={dir}>{b.pairs.map((p: Any) => <li key={p.a}>{p.a} ← {p.b}</li>)}</ul>}
          {i.kind === 'short' && <p dir={dir}><b>الإجابة النموذجية:</b> {b.model}</p>}
          {draw && b.explain && <Feedback r={{ ok: true, explain: b.explain }} en={en} />}
          {b.why && Object.keys(b.why).length > 0 && <details><summary>شرح الأخطاء المتوقعة</summary><ul dir={dir}>{Object.entries(b.why).map(([k, w]) => <li key={k}><b>{b.options ? <Tx t={b.options[+k]} /> : k}:</b> <Tx t={String(w)} /></li>)}</ul></details>}
          <div className="ps-row">{i.status !== 'approved' && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => set('approved')}>اعتمد</button>}<button type="button" className="btn btn-ghost btn-sm" onClick={() => setEd(structuredClone(b))}>عدّل</button>{i.status !== 'rejected' ? <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => set('rejected')}>استبعد</button> : <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => set('draft')}>أعده للمراجعة</button>}</div></>}
      {toast.node}</article>
  )
}
