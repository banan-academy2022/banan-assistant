/** 🧠🏆 الحساب الذهني ولغتي المتقدّمة داخل «الخطة»: صحّ بجانب الخطوة يفتحها للصف كله أو لطالب واحد، ولا يفتح شيء وحده. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { ConfirmDialog, EmptyState, LoadingState, Notice } from '../../components/ui'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import type { AcademicData } from '../../pages/admin/shared'
import { today, useToast } from '../../pages/admin/shared'
import { LEVELS as LIT } from '../lit/levels'
import { LEVELS as MM, STAGES } from '../mental/stages'
import { W_STAGES } from '../writing/parts'
import type { WStation } from '../writing/parts'
import { Tick, isDemo } from './Pilot'
import { Review, StationContent } from './WritePlan'
import type { Work } from './WritePlan'

export type PlanTrack = 'mental' | 'write' | 'lit'
interface Step { id: string; title: string; note: string }
interface Open { step: string; student_id: number | null }
const NAME: Record<PlanTrack, string> = { mental: 'الحساب الذهني', lit: 'لغتي المتقدّمة', write: 'التعبير المتدرّج' }
const GROUPS: Record<'mental' | 'lit', { n: number; title: string; steps: Step[] }[]> = {
  mental: MM.map((l) => ({ n: l.n, title: l.title, steps: l.n === 3 ? [{ id: '10', title: 'رحلة الضرب والقسمة', note: 'من جدول ٢ إلى جدول ١٢، ثم القسمة' }] : STAGES.filter((s) => s.level === l.n).map((s) => ({ id: String(s.n), title: s.title, note: s.example })) })),
  lit: LIT.map((l) => ({ n: l.n, title: l.name, steps: l.sections.map((s) => ({ id: `${s.s}${l.n}`, title: s.title, note: s.goal })) })),
}
const sb = () => supabase!
const msg = (e: { message: string }) => new Error(/row-level|permission/i.test(e.message) ? 'لا تملك صلاحية تنفيذ هذا الإجراء.' : e.message)
const short = (n: string) => n.split(' ').slice(0, 2).join(' ')

/** صفوف المستخدم في هذا التدريب: الإدارة كلها، ومعلمة الرياضيات للحساب الذهني، ومعلمة العربية للغتي */
// eslint-disable-next-line react-refresh/only-export-components
export function trackClasses(track: PlanTrack, d: AcademicData, manager: boolean, me: string | undefined, access: boolean) {
  const subj = d.subjects.find((s) => s.name === (track === 'mental' ? 'الرياضيات' : 'اللغة العربية'))?.id
  return d.classes.filter((c) => (track === 'lit' ? c.gradeLevel !== 7 : track === 'write' ? c.gradeLevel === 7 : true) && (c.status === 'active' || (manager && isDemo(c.name))) && (manager || d.teaching.some((t) => t.teacherId === me && t.classId === c.id && !t.endDate && (access || t.subjectId === subj)))).sort((a, b) => +isDemo(b.name) - +isDemo(a.name))
}

export function TrackPlan({ track, d, manager, access }: { track: PlanTrack; d: AcademicData; manager: boolean; access: boolean }) {
  const toast = useToast(), { user } = useAuth()
  const classes = useMemo(() => trackClasses(track, d, manager, user?.id, access), [track, d, manager, user?.id, access])
  const [cid, setCid] = useState(0), [who, setWho] = useState(0), [lv, setLv] = useState(1), [busy, setBusy] = useState(false), [ask, setAsk] = useState<'on' | 'off' | Step | null>(null)
  const [x, setX] = useState<{ cls: number; seq: boolean; open: Open[]; done: Record<number, Set<string>>; sts: WStation[]; works: Work[]; sched: string[] } | null>(null), [look, setLook] = useState(0)
  const cls = classes.some((c) => c.id === cid) ? cid : classes[0]?.id ?? 0
  const studs = useMemo(() => d.students.filter((s) => s.classId === cls && s.status === 'active'), [d, cls])
  const load = useCallback(async () => {
    if (!cls) return
    try {
      const ids = studs.map((s) => s.id)
      const [a, b, p] = await Promise.all([
        sb().from('track_seq').select('class_id').eq('class_id', cls).eq('track', track),
        sb().from('track_open').select('step, student_id').eq('class_id', cls).eq('track', track),
        track === 'write' ? sb().from('write_work').select('student_id, station, status, topic, parts, tries, note, sent_at, history').in('student_id', ids) : track === 'mental' ? sb().from('mm_progress').select('student_id, stars, tt').in('student_id', ids) : sb().from('lit_progress').select('student_id, journey').in('student_id', ids),
      ])
      const er = a.error ?? b.error ?? p.error; if (er) throw msg(er)
      const done: Record<number, Set<string>> = {}
      let sts: WStation[] = [], works: Work[] = [], sched: string[] = [], course = false
      if (track !== 'lit') { // ما فتحه جدول المهارات في يومه
        const [k, v] = await Promise.all([sb().from('skill_course').select('active').eq('class_id', cls).maybeSingle(), sb().rpc('course_view', { p_class: cls })])
        course = !!k.data?.active
        if (course) sched = ((v.data ?? []) as { day: string; track: string; step: string | null }[]).filter((r) => r.track === track && r.step && r.day <= today()).map((r) => r.step!)
      }
      if (track === 'write') {
        const c = await sb().from('write_stations').select('id, stage, title, goal, ok, content').order('id'); if (c.error) throw msg(c.error)
        sts = c.data as WStation[]; works = (p.data ?? []) as unknown as Work[]
        for (const w of works) if (w.status === 'ok') (done[w.student_id] ??= new Set()).add(String(w.station))
      } else for (const r of (p.data ?? []) as { student_id: number; stars?: Record<string, number>; tt?: { done?: boolean }; journey?: { L?: { sec?: Record<string, { t?: boolean }> } } }[])
        done[r.student_id] = new Set(track === 'mental' ? [...Object.entries(r.stars ?? {}).filter(([, v]) => v >= 3).map(([k]) => k).filter((k) => k !== '10'), ...(r.tt?.done ? ['10'] : [])] : Object.entries(r.journey?.L?.sec ?? {}).filter(([, v]) => v.t).map(([k]) => k))
      setX({ cls, seq: !!a.data?.length || course, open: (b.data ?? []) as Open[], done, sts, works, sched })
    } catch (e) { toast.fail(e); setX({ cls, seq: false, open: [], done: {}, sts: [], works: [], sched: [] }) }
  }, [cls, track, studs]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setX(null); setWho(0); load() }, [load])
  if (!classes.length) return <EmptyState title="لا يوجد صف لك هنا" />

  const act = async (fn: string, args: object, ok: string) => { setBusy(true); try { const { error } = await sb().rpc(fn, args); if (error) throw msg(error); toast.ok(ok); await load() } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  const set = (s: Step, on: boolean) => act('track_step', { p_class: cls, p_track: track, p_step: s.id, p_on: on, p_student: who || null }, on ? (who ? 'فُتحت لهذا الطالب' : 'فُتحت للصف كله') : 'أُغلقت، وبقي ما أنجزه الطلاب محفوظًا')
  const G = track === 'write' ? W_STAGES.map((title, i) => ({ n: i + 1, title, steps: (x?.sts ?? []).filter((s) => s.stage === i + 1).map((s) => ({ id: String(s.id), title: s.title, note: s.goal })) })) : GROUPS[track], g = G.find((y) => y.n === lv) ?? G[0]
  const byDay = (id: string) => !!x?.sched.includes(id)
  const all = (id: string) => byDay(id) || !!x?.open.some((o) => o.step === id && o.student_id == null), one = (id: string, s: number) => !!x?.open.some((o) => o.step === id && o.student_id === s)
  const has = (id: string, s: number) => all(id) || one(id, s)
  const nOpen = (steps: Step[]) => steps.filter((s) => (who ? has(s.id, who) : all(s.id))).length
  const cName = classes.find((c) => c.id === cls)!.name
  const wait = track === 'write' ? (x?.works ?? []).filter((w) => w.status === 'sent').sort((a, b) => (a.sent_at ?? '').localeCompare(b.sent_at ?? '')) : []
  const row = (s: Step, i0: number) => {
    const st = track === 'write' ? x!.sts.find((y) => String(y.id) === s.id)! : null, i = st ? st.id - 1 : i0, raw = !!st && !st.ok
    const on = who ? has(s.id, who) : all(s.id), fixed = (!!who && all(s.id)) || byDay(s.id), aud = studs.filter((t) => has(s.id, t.id)), did = aud.filter((t) => x!.done[t.id]?.has(s.id))
    const only = studs.filter((t) => !all(s.id) && one(s.id, t.id)), mine = !!who && !!x!.done[who]?.has(s.id), fin = who ? on && mine : on && aud.length > 0 && did.length === aud.length
    return (
      <li key={s.id} className={fin ? 'done' : on ? 'now' : 'next'}><span className="sq-n" aria-hidden="true">{fin ? '✓' : num(i + 1)}</span>
        <div className="sq-b"><b>{s.title}</b><small className="muted">{s.note}</small>
          <div className="sq-steps"><Tick on={on} busy={busy || fixed || raw} label={on ? 'مفتوحة' : 'افتحها'} note={raw ? 'بانتظار اعتماد الإدارة' : byDay(s.id) && !who ? `فتحها الجدول، وأتقنها ${num(did.length)} من ${num(aud.length)}` : fixed ? 'مفتوحة للصف كله' : who ? (mine ? 'أتقنها' : on ? 'لم يتقنها بعد' : 'لهذا الطالب وحده') : on ? `أتقنها ${num(did.length)} من ${num(aud.length)}` : 'للصف كله'} go={() => (on ? setAsk(s) : set(s, true))} /></div>
          {st && <div className="ps-row"><button type="button" className="btn btn-ghost btn-sm" aria-expanded={look === st.id} onClick={() => setLook(look === st.id ? 0 : st.id)}>{look === st.id ? 'أخفِ المحتوى' : 'اعرض المحتوى'}</button>{manager && raw && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => act('write_approve', { p_station: st.id, p_on: true }, 'اعتُمدت، ويمكن فتحها الآن')}>اعتمد المحطة</button>}</div>}
          {st && look === st.id && <StationContent s={st} />}
          {!who && only.length > 0 && <small className="muted">مفتوحة لـ: {only.map((t) => short(t.fullName)).join('، ')}</small>}
        </div></li>
    )
  }
  return (
    <>
      {classes.length > 1 && <div className="chips">{classes.map((c) => <button key={c.id} type="button" className="mg-pick mg-chip" aria-pressed={c.id === cls} onClick={() => setCid(c.id)}>{c.name}</button>)}</div>}
      {!x || x.cls !== cls ? <LoadingState rows={4} /> : !x.seq ? (
        <section className="ps-say"><b>{cName}: {NAME[track]} {track === 'write' ? 'غير مفعّل لهذا الصف' : 'يفتح وحده الآن'}</b>
          <p>{track === 'write' ? 'فعّله ثم افتح المحطات للطلاب واحدة واحدة.' : <>{track === 'mental' ? 'كل درجة يتقنها الطالب تفتح له التالية.' : 'كل الأقسام في مستوى الطالب مفتوحة له.'} شغّل التحكم من الخطة ليصير الفتح من هنا فقط.</>}</p>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setAsk('on')}>{track === 'write' ? 'فعّله لهذا الصف' : 'شغّل التحكم لهذا الصف'}</button></section>
      ) : <>
        <label className="ps-row" style={{ margin: '10px 0' }}><b>أفتح لـ</b><select className="input" style={{ maxWidth: 260 }} value={who} onChange={(e) => setWho(+e.target.value)}><option value={0}>الصف كله</option>{studs.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}</select></label>
        {wait.length > 0 && <div className="wrs"><h3 style={{ margin: 0 }}>كتابات بانتظار التصحيح ({num(wait.length)})</h3>{wait.map((w) => <Review key={`${w.student_id}-${w.station}-${w.tries}`} w={w} s={x.sts.find((y) => y.id === w.station)!} name={studs.find((y) => y.id === w.student_id)?.fullName ?? ''} prev={x.works.filter((y) => y.student_id === w.student_id && y.station < w.station).sort((a, b) => b.station - a.station)} busy={busy} go={(marks, note) => act('write_review', { p_student: w.student_id, p_station: w.station, p_marks: marks, p_note: note }, marks.length === x.sts.find((y) => y.id === w.station)!.content.write.rubric.length ? 'أتقن المحطة' : 'عادت إلى الطالب ليحسّنها')} />)}</div>}
        <div className="chips">{G.map((y) => <button key={y.n} type="button" className="mg-cat" aria-selected={y.n === g.n} onClick={() => setLv(y.n)}>{y.title} ({num(nOpen(y.steps))} من {num(y.steps.length)})</button>)}</div>
        {manager && x.sts.some((y) => !y.ok) && <Notice tone="info">محتوى المحطات جديد. اعرض محتوى كل محطة واعتمدها، وبعدها تستطيع المعلمة فتحها. <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act('write_approve', { p_station: 0, p_on: true }, 'اعتُمدت المحطات كلها')}>اعتمد المحطات كلها</button></Notice>}
        {!x.open.length && <Notice tone="info">لا شيء مفتوح بعد. ضع صحًّا بجانب أي خطوة فتظهر للطلاب.</Notice>}
        <ol className="sq" style={{ marginTop: 14 }}>{g.steps.map(row)}</ol>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setAsk('off')}>{track === 'write' ? 'أوقفه لهذا الصف' : 'أوقف التحكم لهذا الصف'}</button>
      </>}
      <ConfirmDialog open={!!ask} title={ask === 'on' ? 'تشغيل التحكم' : ask === 'off' ? 'إيقاف التحكم' : 'إغلاق'} confirmLabel={ask === 'on' ? 'شغّل' : ask === 'off' ? 'أوقف' : 'أغلق'}
        message={ask === 'on' ? (track === 'write' ? `سيظهر ${NAME.write} لطلاب ${cName} بعد أن تُفتح لهم أول محطة.` : `لن يفتح شيء جديد لطلاب ${cName} وحده في ${NAME[track]}. ما وصلوا إليه يبقى مفتوحًا، وكل جديد يُفتح من هنا فقط.`) : ask === 'off' ? (track === 'write' ? `سيختفي ${NAME.write} عن طلاب ${cName}، ويبقى ما كتبوه وما فتحته محفوظًا.` : `يعود ${NAME[track]} في ${cName} إلى الفتح وحده، ويبقى ما فتحته محفوظًا إن شغّلته من جديد.`) : ask ? `ستُغلق «${ask.title}» عن ${who ? 'هذا الطالب' : 'الصف كله'}، ويبقى ما أنجزوه محفوظًا.${!who && studs.some((t) => one(ask.id, t.id)) ? ' وتبقى مفتوحة لمن فُتحت له وحده.' : ''}` : ''}
        onClose={() => setAsk(null)} onConfirm={() => { const a = ask; setAsk(null); if (a === 'on' || a === 'off') act('track_mode', { p_class: cls, p_track: track, p_on: a === 'on' }, a === 'on' ? 'صار الفتح من الخطة' : 'توقف التحكم'); else if (a) set(a, false) }} />
      {toast.node}
    </>
  )
}
