/** ⏱️ وقت الواجبات اليومي: سقف كل صف، والأيام القادمة، وطلبات التجاوز، ووقت مهام النظام. للإدارة. */
import { useCallback, useEffect, useState } from 'react'
import { EmptyState, LoadingState } from '../../components/ui'
import { num, parseLocal } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import type { AcademicData } from '../../pages/admin/shared'
import { today, useToast } from '../../pages/admin/shared'

interface Item { kind: string; title: string | null; subject_id: number | null; mins: number }
interface Day { day: string; mins: number; n: number; items: Item[] }
interface Cap { class_id: number; minutes: number; max_tasks: number | null; simple?: boolean; challenge?: boolean; /** المهارات العلاجية اليومية */ skills?: boolean }
interface Time { key: string; label: string; est: number; measured: number | null; samples: number; manual: number | null }
interface Req { id: number; class_id: number; teacher_id: string; draft: { title: string; due_date: string; minutes: number; subject_id: number; details?: string }; reason: string | null }
/** مهام اليوم الثابتة: العدد والأنظمة العلاجية لكل صف */
interface Daily { class_id: number; max: number; skills: string[]; /** كم مهارة في اليوم */ n?: number }
const SKILLS: [string, string][] = [['mental', 'الحساب الذهني'], ['rdar', 'القراءة'], ['rden', 'القراءة بالإنجليزية'], ['pgw', 'الكتابة'], ['pgd', 'الإملاء'], ['pgg', 'القواعد'], ['pgf', 'فهم المقروء'], ['pgm', 'حل المسائل'], ['talk', 'محادثة الإنجليزية'], ['voc', 'كلماتي بالإنجليزية']]
const sb = () => supabase!
const minsT = (n: number) => `${num(n)} ${n >= 3 && n <= 10 ? 'دقائق' : 'دقيقة'}`
const wd = (d: string) => { const x = parseLocal(d); return `${x.toLocaleDateString('ar', { weekday: 'long' })} ${num(x.getDate())}/${num(x.getMonth() + 1)}` }

export function LoadPlan({ classes, d }: { classes: { id: number; name: string }[]; d: AcademicData }) {
  const toast = useToast()
  const [x, setX] = useState<{ caps: Cap[]; times: Time[]; reqs: Req[]; weeks: Record<number, Day[]>; daily: Daily[] } | null>(null), [busy, setBusy] = useState(false), [open, setOpen] = useState('')
  const key = classes.map((c) => c.id).join()
  const load = useCallback(async () => {
    try {
      const [c, t, r, dy] = await Promise.all([sb().from('class_load').select('class_id, minutes, max_tasks, simple, challenge, skills'), sb().from('task_time').select('*').order('sort'), sb().from('load_request').select('id, class_id, teacher_id, draft, reason').eq('status', 'wait').order('id'), sb().rpc('daily_get')])
      const er = c.error ?? t.error ?? r.error; if (er) throw new Error(er.message)
      const caps = (c.data ?? []) as Cap[], ids = key.split(',').filter(Boolean).map(Number).filter((i) => caps.some((k) => k.class_id === i))
      const w = await Promise.all(ids.map((i) => sb().rpc('class_week', { p_class: i })))
      setX({ daily: (dy.data ?? []) as Daily[], caps, times: (t.data ?? []) as Time[], reqs: (r.data ?? []) as Req[], weeks: Object.fromEntries(ids.map((i, k) => [i, (w[k].data ?? []) as Day[]])) })
    } catch (e) { toast.fail(e) }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])
  const act = async (fn: string, args: object, ok: string) => { setBusy(true); try { const { error } = await sb().rpc(fn, args); if (error) throw new Error(error.message); toast.ok(ok); await load() } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  if (!classes.length) return null
  if (!x) return <LoadingState rows={2} />
  const subj = (i: number | null) => d.subjects.find((s) => s.id === i)?.name ?? '', nameI = (i: Item) => i.kind === 'mental' ? 'الحساب الذهني' : i.kind === 'write' ? 'التعبير المتدرّج' : i.kind === 'talk' ? 'محادثة الإنجليزية' : `${subj(i.subject_id)}: ${i.title}`
  return (
    <section className="ps-st ld"><h3>وقت الواجبات اليومي</h3>
      {x.reqs.map((r) => <div key={r.id} className="ld-req"><b>{d.staff.find((s) => s.id === r.teacher_id)?.fullName ?? 'معلمة'} تطلب تجاوز وقت اليوم</b>
        <p>{classes.find((c) => c.id === r.class_id)?.name ?? d.classes.find((c) => c.id === r.class_id)?.name}، {subj(r.draft.subject_id)}: «{r.draft.title}»، {minsT(r.draft.minutes)}، للتسليم {wd(r.draft.due_date)}.{r.reason ? ` السبب: ${r.reason}` : ''}</p>
        <div className="ps-row"><button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => act('load_answer', { p_id: r.id, p_ok: true }, 'نُشر الواجب باسم المعلمة')}>وافق وانشره</button><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act('load_answer', { p_id: r.id, p_ok: false }, 'وصل ردّك إلى المعلمة')}>لا، لتختر يومًا آخر</button></div></div>)}
      {classes.map((c) => { const k = x.caps.find((y) => y.class_id === c.id), w = x.weeks[c.id] ?? [], y0 = x.daily.find((y) => y.class_id === c.id), put = (max: number, skills: string[], n?: number) => act('daily_set', { p_class: c.id, p_max: max, p_skills: skills, p_n: n ?? null }, 'حُفظ، ويظهر للطلاب عند فتح الصفحة'); return <div key={c.id} className="ld-c"><div className="ps-row"><b style={{ minWidth: 130 }}>{c.name}</b>
        <label>السقف<select className="input" disabled={busy} value={k?.minutes ?? ''} onChange={(e) => act('load_set', { p_class: c.id, p_minutes: e.target.value ? +e.target.value : null, p_max: k ? k.max_tasks : 5 }, 'حُفظ السقف')}><option value="">بلا سقف</option>{[30, 45, 60, 75, 90].map((n) => <option key={n} value={n}>{minsT(n)}</option>)}</select></label>
        {y0 && <><label>ما يظهر للطالب<select className="input" disabled={busy} value={y0.max} onChange={(e) => put(+e.target.value, y0.skills)}><option value={3}>الدروس والواجبات ومهارتي</option><option value={2}>الدروس والواجبات</option><option value={1}>الدروس فقط</option></select></label>{y0.max > 2 && <label>«مهارتي» كل يوم<select className="input" disabled={busy} value={y0.n ?? 1} onChange={(e) => put(y0.max, y0.skills, +e.target.value)}><option value={1}>مهارة واحدة</option><option value={2}>مهارتان</option><option value={3}>٣ مهارات</option></select></label>}</>}
        {k && !y0 && <label>عدد المهام<select className="input" disabled={busy} value={k.max_tasks ?? ''} onChange={(e) => act('load_set', { p_class: c.id, p_minutes: k.minutes, p_max: e.target.value ? +e.target.value : null }, 'حُفظ العدد')}><option value="">حسب الوقت فقط</option>{[3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{num(n)} على الأكثر</option>)}</select></label>}
        {!y0 && k?.simple && <label><input type="checkbox" disabled={busy} checked={!!k.challenge} onChange={(e) => act('load_challenge', { p_class: c.id, p_on: e.target.checked }, e.target.checked ? 'شُغّلت أسئلة التحدي للمتميزين' : 'أُوقفت أسئلة التحدي')} /> أسئلة تحدٍّ للمتميزين</label>}
        {!y0 && k?.simple && <label><input type="checkbox" disabled={busy} checked={k.skills !== false} onChange={(e) => act('load_skills', { p_class: c.id, p_on: e.target.checked }, e.target.checked ? 'عادت المهارات العلاجية إلى قائمة الطلاب' : 'توقفت المهارات العلاجية')} /> المهارات العلاجية اليومية</label>}</div>
        {y0 && <div className={'ld-sk' + (y0.max < 3 ? ' off' : '')}><b>«مهارتي»: تدور كل يوم على ما تختاره</b><div>{SKILLS.map(([s, n]) => { const on = y0.skills.includes(s); return <button key={s} type="button" aria-pressed={on} disabled={busy || y0.max < 3} onClick={() => put(y0.max, on ? y0.skills.filter((v) => v !== s) : [...y0.skills, s])}>{on ? '✓ ' : ''}{n}</button> })}</div><small className="muted">{y0.max < 3 ? 'اختر «الدروس والواجبات ومهارتي» حتى تظهر.' : y0.skills.length > 3 ? 'كلما زاد العدد طال الوقت بين المرة والمرة. الأفضل ثلاثة أو أقل.' : !y0.skills.length ? 'لم تختر شيئًا، فلن تظهر «مهارتي».' : 'ما لم يُنجز يبقى هو نفسه في اليوم التالي.'}</small></div>}
        {!y0 && k?.simple && <p className="muted">قائمة الطالب ثابتة العدد: واجبات المعلمات أولًا ({num(Math.max(1, (k.max_tasks ?? 4) - 2))} على الأكثر)، ثم ورقة عمل أو كويز{k.skills === false ? '' : '، ثم مهارة'}. وما لم يُنجز ينتقل إلى الغد مكان مهمة جديدة.</p>}
        {k && <div className="ld-w">{w.map((y) => { const id = `${c.id}-${y.day}`, on = open === id; return <button key={y.day} type="button" className={'ld-d' + (on ? ' on' : '')} aria-expanded={on} onClick={() => setOpen(on ? '' : id)}><b>{y.day === today() ? 'اليوم' : wd(y.day)}</b><i><u className={y.mins > k.minutes ? 'over' : ''} style={{ width: `${Math.min(100, (y.mins / k.minutes) * 100)}%` }} /></i><small>{y.mins ? `${num(y.mins)} من ${num(k.minutes)} دقيقة` : 'فارغ'}</small>{on && y.items.map((i, z) => <small key={z}>{nameI(i)}، {minsT(i.mins)}</small>)}</button> })}</div>}</div> })}
      <details><summary>وقت مهام النظام</summary>{!x.times.length ? <EmptyState title="لا أوقات بعد" /> : <><p className="muted">يبدأ بتقدير، ثم يحسبه النظام كل ليلة من وقت الطلاب الفعلي. وما تكتبه أنت يثبت حتى تعيده إلى التلقائي.</p>
        <div className="ld-t">{x.times.map((t) => <label key={t.key}><span><b>{t.label}</b><small>{t.manual ? 'ثبّتته الإدارة' : t.measured ? `محسوب من ${num(t.samples)} مرة` : 'تقدير حتى تتجمع أرقام'}</small></span><select className="input" disabled={busy} value={t.manual ?? ''} onChange={(e) => act('task_time_set', { p_key: t.key, p_minutes: e.target.value ? +e.target.value : null }, 'حُفظ الوقت')}><option value="">تلقائي: {minsT(t.measured ?? t.est)}</option>{[2, 3, 4, 5, 6, 8, 10, 12, 15, 18, 20, 25, 30].map((n) => <option key={n} value={n}>{minsT(n)}</option>)}</select></label>)}</div></>}</details>
      {toast.node}
    </section>
  )
}
