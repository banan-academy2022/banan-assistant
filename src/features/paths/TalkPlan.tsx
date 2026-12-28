/** 🗣️ محادثة الإنجليزية للطاقم: محتوى كل يوم واعتماده، وتشغيلها للصف، وما قاله كل طالب (نصًا كما فهمه الجهاز، بلا صوت). */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { ConfirmDialog, EmptyState, LoadingState, Notice } from '../../components/ui'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import type { AcademicData } from '../../pages/admin/shared'
import { useToast } from '../../pages/admin/shared'
import { isDemo } from './Pilot'
import { speak } from './speech'
import { TalkPlay } from './TalkPlay'
import type { TalkStep } from './TalkPlay'

interface Q { q: string; h: string; m?: string; f?: { q: string; h: string }[] }
interface Step { id: number; week: number; title: string; goal: string; ok: boolean; content: { story?: { t: string; l: [string, string][]; q: { q: string; o: string[] }[] }; swap?: { p: string; ar: string; e: string; c: [string, string][] }[]; hear: [string, string][]; quick: Q[]; chat: Q[] } }
interface L { q: string; t: string; help: boolean; full: boolean; more: boolean; ok?: boolean; miss?: string[]; fix?: string }
interface Work { student_id: number; step: number; parts: string[]; log: { story?: L[]; swap?: L[]; hear?: L[]; quick?: L[]; chat?: L[] }; done_at: string | null }
const sb = () => supabase!
// eslint-disable-next-line react-refresh/only-export-components
export function talkClasses(d: AcademicData, manager: boolean, me?: string) {
  const s = d.subjects.find((x) => x.name === 'اللغة الإنجليزية')?.id
  return d.classes.filter((c) => c.gradeLevel === 7 && (manager ? isDemo(c.name) : d.teaching.some((t) => t.teacherId === me && t.classId === c.id && t.subjectId === s && !t.endDate)))
}
const Say = ({ t }: { t: string }) => <button type="button" className="tkp-say" dir="ltr" onClick={() => speak([t], 0.88)}>{t}</button>

export function TalkPlan({ d, manager }: { d: AcademicData; manager: boolean }) {
  const toast = useToast(), { user } = useAuth()
  const classes = useMemo(() => talkClasses(d, manager, user?.id), [d, manager, user?.id])
  const [cid, setCid] = useState(0), cls = classes.some((c) => c.id === cid) ? cid : classes[0]?.id ?? 0
  const studs = useMemo(() => d.students.filter((s) => s.classId === cls && s.status === 'active'), [d, cls])
  const [x, setX] = useState<{ on: boolean; steps: Step[]; work: Work[] } | null>(null), [look, setLook] = useState(''), [busy, setBusy] = useState(false), [ask, setAsk] = useState(false), [play, setPlay] = useState(0)
  const load = useCallback(async () => {
    if (!cls) return
    const [c, s, w] = await Promise.all([sb().from('talk_class').select('active').eq('class_id', cls).maybeSingle(), sb().from('talk_steps').select('id, week, title, goal, ok, content').order('id'), sb().from('talk_work').select('student_id, step, parts, log, done_at').in('student_id', studs.map((y) => y.id))])
    const er = c.error ?? s.error ?? w.error; if (er) { toast.fail(new Error(er.message)); return }
    setX({ on: !!c.data?.active, steps: (s.data ?? []) as Step[], work: (w.data ?? []) as Work[] })
  }, [cls, studs]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setX(null); load() }, [load])
  // تجربة الإدارة والمعلمة: اليوم نفسه كما يراه الطالب، ولو لم يُعتمد بعد، بلا حفظ
  const steps = x?.steps, one = useCallback(async (id: number) => { const s = steps?.find((y) => y.id === id); if (!s) throw new Error('هذا اليوم غير موجود.'); return { id: s.id, title: s.title, goal: s.goal, content: s.content, parts: [], done: false, need: false, trial: true, days: steps!.map((y) => [y.id, y.title]) } as TalkStep }, [steps])
  if (!classes.length) return <EmptyState title="لا يوجد صف لك هنا" />
  if (!x) return <LoadingState rows={4} />
  if (play) return <div className="ps"><div className="rpl-full rpl-try"><p className="rpl-tag">تجربة: ترى المحادثة كما يراها الطالب، ولا يُحفظ شيء</p><TalkPlay step={play} load={one} back="رجوع" onExit={() => setPlay(0)} /></div></div>
  const act = async (fn: string, args: object, ok: string) => { setBusy(true); try { const { error } = await sb().rpc(fn, args); if (error) throw new Error(error.message); toast.ok(ok); await load() } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  const name = classes.find((c) => c.id === cls)!.name, raw = x.steps.filter((s) => !s.ok).length
  const qs = (l: Q[]) => <ol className="wrs-q">{l.map((y) => <li key={y.q}><Say t={y.q} /><br />مثال: <Say t={y.m ?? ''} />{y.f && <><br /><small className="muted">وقد يسأله بعدها حسب جوابه: <span dir="ltr">{y.f.map((z) => z.q).join('  ')}</span></small></>}</li>)}</ol>
  return (
    <>
      {classes.length > 1 && <div className="chips">{classes.map((c) => <button key={c.id} type="button" className="mg-pick mg-chip" aria-pressed={c.id === cls} onClick={() => setCid(c.id)}>{c.name}</button>)}</div>}
      <section className="ps-say"><b>{name}: {x.on ? 'المحادثة تعمل' : 'المحادثة متوقفة'}</b>
        <p>{x.on ? 'كل طالب ينجز محادثة يومه، فتنفتح له التالية وحدها في يوم الدوام الذي بعده.' : 'عند تشغيلها تصل محادثة كل يوم إلى الطلاب وحدها، ولا تنتظر المعلمة.'}</p>
        {manager && (x.on ? <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setAsk(true)}>أوقفها</button> : <button type="button" className="btn btn-primary" disabled={busy || raw === x.steps.length} onClick={() => act('talk_set', { p_class: cls, p_on: true }, 'بدأت المحادثة، وتصل إلى الطلاب في مهمة اليوم')}>شغّلها لهذا الصف</button>)}</section>
      {manager && raw > 0 && <Notice tone="info">راجع محتوى الأيام ثم اعتمدها. لا يصل إلى الطلاب إلا المعتمد. <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act('talk_approve', { p_step: 0, p_on: true }, 'اعتُمدت الأيام كلها')}>اعتمدها كلها</button></Notice>}
      <ol className="sq" style={{ marginTop: 14 }}>{x.steps.map((s) => { const w = x.work.filter((y) => y.step === s.id), done = w.filter((y) => y.done_at), fin = studs.length > 0 && done.length === studs.length; return (
        <li key={s.id} className={fin ? 'done' : s.ok ? 'now' : 'next'}><span className="sq-n" aria-hidden="true">{fin ? '✓' : num(s.id)}</span><div className="sq-b">
          <b>اليوم {num(s.id)}: {s.title}</b><small className="muted">{s.goal}{s.ok ? ` أنجزها ${num(done.length)} من ${num(studs.length)}.` : ' بانتظار اعتماد الإدارة.'}</small>
          <div className="ps-row"><button type="button" className="btn btn-primary btn-sm" onClick={() => setPlay(s.id)}>جرّبه</button><button type="button" className="btn btn-ghost btn-sm" aria-expanded={look === `c${s.id}`} onClick={() => setLook(look === `c${s.id}` ? '' : `c${s.id}`)}>{look === `c${s.id}` ? 'أخفِ المحتوى' : 'اعرض المحتوى'}</button>
            {w.length > 0 && <button type="button" className="btn btn-ghost btn-sm" aria-expanded={look === `w${s.id}`} onClick={() => setLook(look === `w${s.id}` ? '' : `w${s.id}`)}>{look === `w${s.id}` ? 'أخفِ الإجابات' : 'ماذا قال الطلاب؟'}</button>}
            {manager && !s.ok && <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => act('talk_approve', { p_step: s.id, p_on: true }, 'اعتُمد اليوم')}>اعتمده</button>}</div>
          {look === `c${s.id}` && <div className="wrs-c">{s.content.story && <><h4>القصة: <span dir="ltr">{s.content.story.t}</span></h4><ul className="wrs-q">{s.content.story.l.map(([t, h]) => <li key={t}><Say t={t} /><br /><small className="muted" dir="auto">{h}</small></li>)}</ul><ol className="wrs-q">{s.content.story.q.map((y) => <li key={y.q}><Say t={y.q} /><br /><small className="muted">الجواب: <span dir="ltr">{y.o[0]}</span></small></li>)}</ol></>}{s.content.hear.length > 0 && <><h4>اسمع وأعد</h4><ul className="wrs-q">{s.content.hear.map(([a, t], i) => <li key={i}>{a}: <Say t={t} /></li>)}</ul></>}{s.content.swap && <><h4>جمل جاهزة يبدّل فيها</h4><ul className="wrs-q">{s.content.swap.map((y) => <li key={y.p}><b dir="ltr">{y.p}</b><br /><small className="muted">{y.ar}</small>{[y.e, ...y.c.map((z) => z[1])].map((z) => <div key={z}><Say t={z} /></div>)}<small className="muted">ثم يقولها بكلماته هو.</small></li>)}</ul></>}<h4>ردّ بسرعة</h4>{qs(s.content.quick)}<h4>محادثة</h4>{qs(s.content.chat)}</div>}
          {look === `w${s.id}` && <div className="wrs-c"><small className="muted">هذا ما فهمه الجهاز، وقد يخطئ في بعض الكلمات.</small>{w.map((y) => { const l = [...(y.log.quick ?? []), ...(y.log.chat ?? [])], own = (y.log.swap ?? []).filter((z) => z.t && z.q.includes('___')), ans = l.filter((z) => z.t), rep = [...(y.log.hear ?? []), ...(y.log.swap ?? [])].filter((z) => z.ok === false && z.miss?.length); return <details key={y.student_id}><summary><b>{studs.find((z) => z.id === y.student_id)?.fullName}</b>{l.length > 0 && <>: أجاب بجملة في {num(l.filter((z) => z.full && z.t).length)} من {num(l.length)}، وزاد معلومة في {num(l.filter((z) => z.more && z.t).length)}، واحتاج إلى مساعدة في {num(l.filter((z) => z.help).length)}</>}</summary>
            {ans.length ? <ul className="wrs-q">{ans.map((z, i) => <li key={i} dir="ltr" style={{ textAlign: 'left' }}><small className="muted">{z.q}</small><br />{z.t}{z.fix && <><br /><small>✓ {z.fix}</small></>}</li>)}</ul> : <p className="muted">لا يوجد جواب مكتوب.</p>}{own.length > 0 && <><b>جمل قالها من عنده</b><ul className="wrs-q">{own.map((z, i) => <li key={i} dir="ltr" style={{ textAlign: 'left' }}>{z.t}{z.fix && <><br /><small>✓ {z.fix}</small></>}</li>)}</ul></>}{rep.length > 0 && <><b>كلمات لم تكن واضحة بعد ثلاث محاولات</b><ul className="wrs-q">{rep.map((z, i) => <li key={i} dir="ltr" style={{ textAlign: 'left' }}>{z.miss!.join(', ')}<br /><small className="muted">{z.q}</small></li>)}</ul></>}</details> })}</div>}
        </div></li>) })}</ol>
      <ConfirmDialog open={ask} title="إيقاف المحادثة" confirmLabel="أوقف" message={`لن تصل محادثات جديدة إلى طلاب ${name}، ويبقى ما أنجزوه محفوظًا.`} onClose={() => setAsk(false)} onConfirm={() => { setAsk(false); act('talk_set', { p_class: cls, p_on: false }, 'توقفت المحادثة') }} />
      {toast.node}
    </>
  )
}
