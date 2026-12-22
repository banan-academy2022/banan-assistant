/** 📅 جدول المهارات: كل يوم دوام يفتح مهارته وحده (حساب ذهني + محطة تعبير)، ولا ينتظر المعلمة. الإدارة تختار البداية وتعدّل الأيام. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { ConfirmDialog, EmptyState, LoadingState, Notice } from '../../components/ui'
import { num, parseLocal } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import type { AcademicData } from '../../pages/admin/shared'
import { today, useToast } from '../../pages/admin/shared'
import { STAGES } from '../mental/stages'
import { isDemo } from './Pilot'

interface Row { n: number; day: string; track: 'mental' | 'write'; step: string | null; students: number; done: number; waiting: string[] }
interface W { id: number; title: string; ok: boolean }
const sb = () => supabase!
const TT = { id: '10', title: 'رحلة الضرب والقسمة' }
const MENTAL = STAGES.filter((s) => s.level !== 3).map((s) => ({ id: String(s.n), title: s.title }))
const M_ALL = [...MENTAL.filter((s) => +s.id < 10), TT, ...MENTAL.filter((s) => +s.id > 13)]
const dm = (d: string) => { const x = parseLocal(d); return `${num(x.getDate())}/${num(x.getMonth() + 1)}` }
const wd = (d: string) => parseLocal(d).toLocaleDateString('ar', { weekday: 'long' })
const nextMon = () => { const x = parseLocal(today()); do x.setDate(x.getDate() + 1); while (x.getDay() !== 1); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }

export function CoursePlan({ d, manager, me }: { d: AcademicData; manager: boolean; me?: string }) {
  const toast = useToast()
  const classes = useMemo(() => d.classes.filter((c) => c.gradeLevel === 7 && (c.status === 'active' || (manager && isDemo(c.name))) && (manager || d.teaching.some((t) => t.teacherId === me && t.classId === c.id && !t.endDate))).sort((a, b) => +isDemo(b.name) - +isDemo(a.name)), [d, manager, me])
  const [cid, setCid] = useState(0), cls = classes.some((c) => c.id === cid) ? cid : classes[0]?.id ?? 0
  const [x, setX] = useState<{ cls: number; start: string | null; active: boolean; rows: Row[]; ws: W[] } | null>(null)
  const [start, setStart] = useState(nextMon()), [edit, setEdit] = useState(false), [busy, setBusy] = useState(false), [ask, setAsk] = useState<'start' | 'stop' | null>(null)
  const load = useCallback(async () => {
    if (!cls) return
    try {
      const [c, v, w] = await Promise.all([sb().from('skill_course').select('start_on, active').eq('class_id', cls).maybeSingle(), sb().rpc('course_view', { p_class: cls }), sb().from('write_stations').select('id, title, ok').order('id')])
      const er = c.error ?? v.error ?? w.error; if (er) throw new Error(er.message)
      setX({ cls, start: c.data?.start_on ?? null, active: !!c.data?.active, rows: (v.data ?? []) as Row[], ws: (w.data ?? []) as W[] }); if (c.data?.start_on) setStart(c.data.start_on)
    } catch (e) { toast.fail(e) }
  }, [cls]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setX(null); load() }, [load])
  if (!classes.length) return <EmptyState title="جدول المهارات للصف السابع الآن" />
  const act = async (fn: string, args: object, ok: string) => { setBusy(true); try { const { error } = await sb().rpc(fn, args); if (error) throw new Error(error.message); toast.ok(ok); await load() } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  const cName = classes.find((c) => c.id === cls)!.name, t0 = today()
  const days = x ? [...new Set(x.rows.map((r) => r.n))].map((n) => ({ n, day: x.rows.find((r) => r.n === n)!.day, m: x.rows.find((r) => r.n === n && r.track === 'mental')!, w: x.rows.find((r) => r.n === n && r.track === 'write')! })) : []
  // أسبوع الدوام يبدأ بالسبت
  const wkOf = (s: string) => { const y = parseLocal(s); y.setDate(y.getDate() - ((y.getDay() + 1) % 7)); return +y }
  const weeks = [...new Set(days.map((y) => wkOf(y.day)))].map((k) => days.filter((y) => wkOf(y.day) === k))
  const title = (r: Row) => r.step == null ? 'يوم إتقان: يكمل ما بقي عليه' : r.track === 'mental' ? M_ALL.find((s) => s.id === r.step)?.title ?? '' : x!.ws.find((s) => String(s.id) === r.step)?.title ?? ''
  const raw = x?.ws.some((w) => !w.ok), over = days.length > 0 && days[days.length - 1].day < t0
  const line = (r: Row, icon: string, label: string) => (
    <div className="cr-l"><i aria-hidden="true">{icon}</i><div>
      {edit ? <select className="input" aria-label={`${label}، اليوم ${num(r.n)}`} disabled={busy} value={r.step ?? ''} onChange={(e) => act('course_put', { p_class: cls, p_n: r.n, p_track: r.track, p_step: e.target.value || null }, 'تغيّر اليوم')}><option value="">يوم إتقان</option>{(r.track === 'mental' ? M_ALL : x!.ws.map((w) => ({ id: String(w.id), title: w.title }))).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select> : <b>{title(r)}</b>}
      {!edit && r.day <= t0 && r.step && <small>أنجزها {num(r.done)} من {num(r.students)}{r.done > 0 && r.waiting.length > 0 ? `، وبقي: ${r.waiting.map((y) => (isDemo(y) ? y : y.split(' ').slice(0, 2).join(' '))).join('، ')}` : ''}</small>}
    </div></div>
  )
  return (
    <>
      {classes.length > 1 && <div className="chips">{classes.map((c) => <button key={c.id} type="button" className="mg-pick mg-chip" aria-pressed={c.id === cls} onClick={() => setCid(c.id)}>{c.name}</button>)}</div>}
      {!x || x.cls !== cls ? <LoadingState rows={4} /> : <>
        <section className="ps-say"><b>{!x.active ? `${cName}: لا جدول يعمل الآن` : over ? 'انتهت الدورة' : days[0].day > t0 ? `تبدأ الدورة ${wd(days[0].day)} ${dm(days[0].day)}` : (() => { const y = days.find((z) => z.day === t0); return y ? `اليوم ${num(y.n)} من ${num(days.length)}` : 'اليوم عطلة' })()}</b>
          <p>{x.active ? `كل يوم دوام تنفتح مهارته وحدها للطلاب، حتى ${wd(days[days.length - 1].day)} ${dm(days[days.length - 1].day)}. الجمعة والأحد عطلة.` : 'اختر يوم البداية، فتنفتح كل يوم دوام مهارة حساب ذهني ومحطة تعبير، دون أن يفتحها أحد.'}</p>
          {manager && <div className="ps-row"><label>بداية الدورة<input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} /></label>{(!x.active || start !== x.start) && <button type="button" className="btn btn-primary" disabled={busy || !start} onClick={() => (x.active && days[0].day <= t0 ? setAsk('start') : act('course_set', { p_class: cls, p_start: start, p_active: true }, 'جهز الجدول'))}>{x.active ? 'غيّر البداية' : 'شغّل الجدول'}</button>}</div>}</section>
        {manager && raw && days.length > 0 && <Notice tone="warn">محطات التعبير لم تُعتمد بعد، فلن تنفتح في يومها. راجعها من «التعبير المتدرّج»، أو <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act('write_approve', { p_station: 0, p_on: true }, 'اعتُمدت المحطات كلها')}>اعتمدها كلها</button></Notice>}
        {x.active && weeks.map((w, i) => <section key={i} className="cr-w"><h3>الأسبوع {['الأول', 'الثاني', 'الثالث', 'الرابع'][i] ?? num(i + 1)}</h3><div className="cr-g">{w.map((y) => (
          <article key={y.n} className={'cr-d' + (y.day === t0 ? ' now' : y.day < t0 ? ' past' : '')}><header><b>{wd(y.day)}</b><span>{y.day === t0 ? 'اليوم' : dm(y.day)}</span></header>{line(y.m, '🧠', 'الحساب الذهني')}{line(y.w, '✍️', 'التعبير')}</article>))}</div></section>)}
        {manager && x.active && <div className="ps-row" style={{ marginTop: 14 }}><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(!edit)}>{edit ? 'تم التعديل' : 'عدّل الأيام'}</button><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setAsk('stop')}>أوقف الجدول</button></div>}
      </>}
      <ConfirmDialog open={!!ask} title={ask === 'stop' ? 'إيقاف الجدول' : 'تغيير البداية'} confirmLabel={ask === 'stop' ? 'أوقف' : 'غيّر'} message={ask === 'stop' ? `لن تنفتح مهارات جديدة وحدها لطلاب ${cName}، ويبقى ما أنجزوه والجدول محفوظين.` : 'بدأت الدورة. ستتحرك كل الأيام إلى الموعد الجديد، ويبقى ما أنجزه الطلاب محفوظًا.'}
        onClose={() => setAsk(null)} onConfirm={() => { const a = ask; setAsk(null); act('course_set', { p_class: cls, p_start: a === 'stop' ? x!.start : start, p_active: a !== 'stop' }, a === 'stop' ? 'توقف الجدول' : 'تغيّرت البداية') }} />
      {toast.node}
    </>
  )
}
