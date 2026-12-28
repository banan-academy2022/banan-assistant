/** خطط الامتحانات للطاقم: تُجهَّز من أهداف الدروس، تراجعها المعلمة وتعتمدها، ثم ترى أين وصل كل طالب. KidExams: الجزء نفسه في شاشة المشرف. */
import { useCallback, useEffect, useState } from 'react'
import { ConfirmDialog, EmptyState, LoadingState, Notice } from '../../components/ui'
import { num } from '../../lib/dates'
import { useToast } from '../../pages/admin/shared'
import { supabase } from '../../lib/supabase'
import { dayName, inDays } from './exam'
import type { ExHead, ExKid, ExStep } from './exam'
import './paths-staff.css'

// eslint-disable-next-line react-refresh/only-export-components
export async function examCall<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase!.functions.invoke('exam-plan', { body })
  if (error) throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.')
  if (data?.error) throw new Error(data.error)
  return data as T
}
interface Step { id: string; s: number; k: ExStep['k']; t: string; h: string[]; off?: boolean; note?: string }
interface Plan extends ExHead { status: 'draft' | 'ok'; steps: Step[] }
interface Cls { id: number; name: string; on: boolean; units: { id: number; subj: string; stations: { id: number; title: string; goals: number; taught: number }[] }[] }
interface R { mgr: boolean; classes: Cls[]; plans: Plan[]; kids: ExKid[] }
const mins = (s: number) => { const m = Math.max(1, Math.round(s / 60)); return m === 1 ? 'دقيقة' : m === 2 ? 'دقيقتان' : `${num(m)} ${m < 11 ? 'دقائق' : 'دقيقة'}` }
const RES = { first: 'أصاب من أول مرة', after: 'أصاب بعد المراجعة', stuck: 'يحتاج إلى شرح', fix: 'يراجع ما أخطأ فيه' }
const pc = (k: ExKid) => k.n ? Math.round((k.ok / k.n) * 100) : 0
const partOf = (h: ExHead, s: number) => h.parts.find((x) => x.id === s)?.title ?? 'آخر الخطة'
const group = <T extends { s: number }>(l: T[]) => [...new Set(l.map((x) => x.s))].map((s) => ({ s, l: l.filter((x) => x.s === s) }))

/** أين وصل طالب في خطة واحدة: خطوته الآن، وما علق فيه، وتسلسل الخطوات عند الفتح */
export function KidExam({ h, k, open, name }: { h: ExHead; k: ExKid; open: boolean; name?: string }) {
  const now = k.steps.find((x) => x.st === 'now'), stuck = [...new Set(k.steps.filter((x) => x.res === 'stuck').flatMap((x) => x.ideas ?? []))]
  return <div className="xk">
    <div className="xk-h"><b>{name ?? `امتحان ${h.subj}`}</b><span className="muted">{name ? '' : `${inDays(h.day)}، ${dayName(h.day)}`}</span></div>
    <div className="wt-pr"><div className="wt-bar" role="progressbar" aria-label={`خطة امتحان ${h.subj}: ${k.name}`} aria-valuenow={pc(k)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pc(k)}%` }} /></div><span><b>{num(pc(k))}٪</b> من الخطة، أنهى {num(k.ok)} من {num(k.n)} خطوة</span></div>
    <div className="wy-d" aria-hidden="true">{k.steps.map((x) => <i key={x.id} className={x.res === 'stuck' ? 'stuck' : x.st} />)}</div>
    <p>{!now ? 'أنهى الخطة كلها.' : `${k.ok || now.res ? 'وصل إلى' : 'لم يبدأ بعد. أول خطوة'}: ${now.t}${now.s ? ` (${partOf(h, now.s)})` : ''}.`}{now?.res === 'fix' ? ` يراجع: ${now.ideas?.join('، ')}.` : ''}</p>
    {stuck.length > 0 && <p className="xk-w">علق في: {stuck.join('، ')}. يحتاج إلى شرح المعلمة.</p>}
    {open && <div className="xk-l">{group(k.steps).map((g) => <section key={g.s}><h4>{partOf(h, g.s)}</h4><ol>{g.l.map((x) => <li key={x.id} className={x.st}><i aria-label={x.st === 'done' ? 'أنهاها' : x.st === 'now' ? 'خطوته الآن' : 'لم يصل إليها'}>{x.st === 'done' ? '✓' : ''}</i><span>{x.t}{x.res && <small>{RES[x.res]}{x.ideas?.length ? `: ${x.ideas.join('، ')}` : ''}</small>}</span><em>{x.st === 'done' && x.secs ? mins(x.secs) : ''}</em></li>)}</ol></section>)}</div>}
  </div>
}

export function ExamPlans() {
  const toast = useToast(), [d, setD] = useState<R | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [open, setOpen] = useState<number | null>(null), [kid, setKid] = useState(''), [neu, setNeu] = useState(false), [del, setDel] = useState<Plan | null>(null)
  const load = useCallback(() => examCall<R>({ action: 't_list' }).then(setD).catch((e) => setErr(e.message)), [])
  useEffect(() => { load() }, [load])
  const act = async (b: Record<string, unknown>, ok: string) => { setBusy(true); try { setD(await examCall<R>(b)); toast.ok(ok); return true } catch (e) { toast.fail(e); return false } finally { setBusy(false) } }
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!d) return <LoadingState rows={4} />
  const cname = (id: number) => d.classes.find((c) => c.id === id)?.name ?? '', on = d.classes.filter((c) => c.on), wait = d.plans.filter((p) => p.status === 'draft'), live = d.plans.filter((p) => p.status === 'ok')
  return <div className="ps xp">
    <section className="ps-say"><b>خطط الامتحانات</b><p>لكل امتحان خطة خطوات يمشي عليها الطالب ويضع صحًّا على كل خطوة. النظام يجهّزها من أهداف الدروس، ولا تصل إلى الطلاب قبل اعتمادها هنا.</p></section>
    {on.length > 0 && (neu ? <NewPlan classes={on} busy={busy} onClose={() => setNeu(false)} make={async (b) => { if (await act({ action: 't_make', ...b }, 'جهزت الخطة. راجعها ثم اعتمدها')) setNeu(false) }} />
      : <div><button type="button" className="btn btn-primary" onClick={() => setNeu(true)}>خطة امتحان جديدة</button></div>)}
    {wait.length > 0 && <><h3>تنتظر الاعتماد</h3>{wait.map((p) => <Draft key={p.id} p={p} cname={cname(p.class)} busy={busy} save={(b, ok) => act({ action: 't_save', id: p.id, ...b }, ok)} onDel={() => setDel(p)} />)}</>}
    {live.length > 0 && <h3>نزلت إلى الطلاب</h3>}
    {live.map((p) => { const ks = d.kids.filter((k) => k.plan === p.id).sort((a, z) => pc(a) - pc(z)), o = open === p.id, none = ks.every((k) => !k.steps.some((x) => x.st === 'done' || x.res)); return <article key={p.id} className="ps-st">
      <button type="button" className="gp-h" aria-expanded={o} onClick={() => setOpen(o ? null : p.id)}><span className="sq-n" aria-hidden="true">{ks.some((k) => k.ok < k.n) ? num(ks.filter((k) => k.ok < k.n).length) : '✓'}</span><span><b>امتحان {p.subj}، {cname(p.class)}</b><small className="muted">{p.title}، {inDays(p.day)}، {dayName(p.day)}. أنهى الخطة {num(ks.filter((k) => k.ok === k.n).length)} من {num(ks.length)}.</small></span></button>
      {o && <><div className="xp-k">{ks.map((k) => { const id = `${p.id}-${k.student}`; return <button key={id} type="button" aria-expanded={kid === id} onClick={() => setKid(kid === id ? '' : id)}><KidExam h={p} k={k} open={kid === id} name={k.name} /></button> })}{!ks.length && <p className="muted">لا طلاب في هذا الصف.</p>}</div>
        <Steps p={p} busy={busy} save={(b, ok) => act({ action: 't_save', id: p.id, ...b }, ok)} />
        {none && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act({ action: 't_back', id: p.id }, 'سُحبت من الطلاب، وعادت مسودة')}>اسحبها من الطلاب</button>}</>}
    </article> })}
    {!d.plans.length && !neu && <EmptyState title={on.length ? 'لا امتحانات قادمة' : 'خطط الامتحانات متوقفة'} text={on.length ? 'عندما يُحجز يوم لاختبار تظهر خطته هنا وحدها.' : 'تشغّلها الإدارة لكل صف وحده.'} />}
    {d.mgr && <section className="ps-st"><h3>تشغيل الصفوف</h3><p className="muted">الصف المتوقف لا يظهر لطلابه أي خطة.</p><div className="ps-row">{d.classes.map((c) => <label key={c.id}><input type="checkbox" disabled={busy} checked={c.on} onChange={(e) => act({ action: 't_class', class: c.id, on: e.target.checked }, e.target.checked ? `شُغّلت لـ${c.name}` : `توقفت لـ${c.name}`)} /> {c.name}</label>)}</div></section>}
    <ConfirmDialog open={!!del} title="حذف هذه الخطة؟" message={del ? `خطة امتحان ${del.subj}، ${cname(del.class)}. لم تصل إلى الطلاب، ويمكن تجهيزها من جديد.` : ''} confirmLabel="احذفها" danger onClose={() => setDel(null)} onConfirm={() => { const p = del!; setDel(null); act({ action: 't_del', id: p.id }, 'حُذفت الخطة') }} />
    {toast.node}
  </div>
}

type Save = (b: Record<string, unknown>, ok: string) => Promise<boolean>
/** الخطوات: إيقاف خطوة، وسطر من المعلمة عليها */
function useSteps(p: Plan) {
  const [e, setE] = useState<Record<string, { off?: boolean; note?: string }>>({}), cur = (x: Step) => ({ off: e[x.id]?.off ?? !!x.off, note: e[x.id]?.note ?? x.note ?? '' })
  const list = <div className="xp-s">{group(p.steps).map((g) => <section key={g.s}><h4>{partOf(p, g.s)}</h4>{g.l.map((x) => { const c = cur(x); return <div key={x.id} className={'xp-i' + (c.off ? ' off' : '')}>
    <label><input type="checkbox" checked={!c.off} onChange={(v) => setE({ ...e, [x.id]: { ...c, off: !v.target.checked } })} /><span><b>{x.t}</b><small className="muted">{x.h.join(' ')}</small></span></label>
    {!c.off && <input className="input" value={c.note} maxLength={160} aria-label={`ملاحظة على: ${x.t}`} placeholder={x.k === 'do' ? 'أضيفي ما تريدينه، مثل: صفحة ١٤، السؤالان ٢ و٣' : 'ملاحظة للطالب (اختيارية)'} onChange={(v) => setE({ ...e, [x.id]: { ...c, note: v.target.value } })} />}</div> })}</section>)}</div>
  return { list, dirty: Object.keys(e).length > 0, steps: p.steps.map((x) => ({ id: x.id, ...cur(x) })), clear: () => setE({}) }
}
function Draft({ p, cname, busy, save, onDel }: { p: Plan; cname: string; busy: boolean; save: Save; onDel: () => void }) {
  const s = useSteps(p), [day, setDay] = useState(p.day), n = s.steps.filter((x) => !x.off).length
  return <article className="ps-st"><div className="ps-sth"><h3>امتحان {p.subj}، {cname}</h3><span className="muted">{p.title}</span></div>
    <label className="xp-d">يوم الامتحان<input type="date" className="input" value={day} onChange={(e) => setDay(e.target.value)} /><span className="muted">{day && inDays(day)}</span></label>
    <p>{num(n)} خطوة بالترتيب. أزيلي الصح عن أي خطوة لا تلزم، وأضيفي ملاحظة إن أردتِ.</p>{s.list}
    <div className="ps-row"><button type="button" className="btn btn-primary" disabled={busy || !n || !day} onClick={() => save({ steps: s.steps, day, ok: true }, 'اعتُمدت الخطة، ووصلت إلى الطلاب')}>اعتماد الخطة وإنزالها للطلاب</button>
      <button type="button" className="btn btn-ghost" disabled={busy || !n || !day} onClick={() => save({ steps: s.steps, day }, 'حُفظت، ولم تصل إلى الطلاب بعد')}>حفظ فقط</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={onDel}>حذف</button></div></article>
}
function Steps({ p, busy, save }: { p: Plan; busy: boolean; save: Save }) {
  const s = useSteps(p)
  return <details className="xp-e"><summary>تعديل خطوات الخطة</summary>{s.list}<button type="button" className="btn btn-primary btn-sm" disabled={busy || !s.dirty} onClick={async () => { if (await save({ steps: s.steps }, 'حُفظ التعديل، ويراه الطلاب عند فتح الصفحة')) s.clear() }}>حفظ التعديل</button></details>
}
function NewPlan({ classes, busy, make, onClose }: { classes: Cls[]; busy: boolean; make: (b: Record<string, unknown>) => void; onClose: () => void }) {
  const [cls, setCls] = useState(classes.length === 1 ? classes[0].id : 0), c = classes.find((x) => x.id === cls), [un, setUn] = useState(0), un0 = c?.units.length === 1 ? c.units[0].id : un, u = c?.units.find((x) => x.id === un0), [sel, setSel] = useState<number[]>([]), [day, setDay] = useState('')
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hebron' })
  return <section className="ps-st"><h3>خطة امتحان جديدة</h3>
    <div className="chips" role="group" aria-label="الصف">{classes.map((x) => <button key={x.id} type="button" className="mg-pick mg-chip" aria-pressed={cls === x.id} onClick={() => { setCls(x.id); setUn(0); setSel([]) }}>{x.name}</button>)}</div>
    {c && c.units.length > 1 && <div className="chips" role="group" aria-label="المادة">{c.units.map((x) => <button key={x.id} type="button" className="mg-pick mg-chip" aria-pressed={un0 === x.id} onClick={() => { setUn(x.id); setSel([]) }}>{x.subj}</button>)}</div>}
    {u && <><p>ما الدروس الداخلة في الامتحان؟</p><div className="xp-p">{u.stations.map((x) => <label key={x.id}><input type="checkbox" checked={sel.includes(x.id)} onChange={() => setSel(sel.includes(x.id) ? sel.filter((y) => y !== x.id) : [...sel, x.id])} /><span dir="auto">{x.title}<small className="muted">{x.taught >= x.goals ? 'شُرح كاملًا' : x.taught ? `شُرح منه ${num(x.taught)} من ${num(x.goals)} أهداف` : 'لم يُسجَّل شرحه بعد'}</small></span></label>)}</div>
      <label className="xp-d">يوم الامتحان<input type="date" className="input" min={today} value={day} onChange={(e) => setDay(e.target.value)} /><span className="muted">{day && inDays(day)}</span></label></>}
    <div className="ps-row"><button type="button" className="btn btn-primary" disabled={busy || !u || !sel.length || !day} onClick={() => make({ class: cls, unit: un0, stations: sel, day })}>جهّز الخطة</button><button type="button" className="btn btn-ghost" onClick={onClose}>إلغاء</button></div></section>
}
