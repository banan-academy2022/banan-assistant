/** شاشة المشرف: مهام اليوم لكل طالب من طلابه، ومن ينتظر أن ينظر إلى دفتره. يؤكد الإنجاز، ولا يصحّح ولا يشرح. */
import { useCallback, useEffect, useState } from 'react'
import { LoadingState, Notice } from '../../components/ui'
import { num } from '../../lib/dates'
import { useToast } from '../../pages/admin/shared'
import { JobView, call } from './GoalPlan'
import { KidExam, examCall } from './ExamPlans'
import type { ExHead, ExKid } from './exam'
import './paths-staff.css'

interface Item { id: string; title: string; subj: string; on: 'book' | 'voice' | 'screen'; st: 'todo' | 'check' | 'stuck' | 'done'; info?: string; back?: boolean; how?: 'alone' | 'help' | null; job?: string }
interface Kid { id: number; name: string; items: Item[]; /** مهام اليوم كما يعدّها الطالب، وما أنجز منها */ n?: number; ok?: number; /** وقت العمل على الجهاز اليوم */ times?: { item: string; secs: number }[] }
interface R { on: boolean; mgr?: boolean; kids: Kid[] }
const ON = { book: 'على الدفتر', voice: 'تسجيل صوتي', screen: 'على الجهاز' }
const ST = { todo: 'لم ينجزه بعد', check: 'انظر إلى دفتره', stuck: 'ينتظر شرح المعلمة', done: 'أنجزه' }
const left = (n: number) => n === 1 ? 'بقيت عليه مهمة واحدة' : n === 2 ? 'بقيت عليه مهمتان' : `بقيت عليه ${num(n)} ${n < 11 ? 'مهام' : 'مهمة'}`

const mins = (s: number) => { const m = Math.max(1, Math.round(s / 60)); return m === 1 ? 'دقيقة واحدة' : m === 2 ? 'دقيقتان' : `${num(m)} ${m < 11 ? 'دقائق' : 'دقيقة'}` }
const part = (k: Kid) => k.n ? (k.ok ?? 0) / k.n : 1

export function Watch({ title = 'طلابي اليوم', onTally }: { title?: string; onTally?: (n: { check: number; todo: number }) => void }) {
  const toast = useToast(), [d, setD] = useState<R | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [open, setOpen] = useState<number | null>(null), [pv, setPv] = useState('')
  const load = useCallback((quiet = false) => call<R>({ action: 's_list' }, 's').then((x) => { setD(x); setErr('') }).catch((e) => { if (!quiet) setErr(e.message) }), [])
  // خطط الامتحانات من دالتها: إن تعطلت لا تتعطل مهام اليوم
  const [ex, setEx] = useState<{ plans: ExHead[]; kids: ExKid[] }>({ plans: [], kids: [] }), loadX = useCallback(() => { examCall<typeof ex>({ action: 's_list' }).then(setEx).catch(() => {}) }, [])
  useEffect(() => { loadX(); const i = setInterval(() => { if (!document.hidden) loadX() }, 60_000); return () => clearInterval(i) }, [loadX])
  // تتحدّث وحدها كل دقيقة، وعند العودة إلى الصفحة
  useEffect(() => { load(); const f = () => { if (!document.hidden) load(true) }, i = setInterval(f, 60_000); document.addEventListener('visibilitychange', f); return () => { clearInterval(i); document.removeEventListener('visibilitychange', f) } }, [load])
  useEffect(() => { if (d) { const l = d.kids.flatMap((k) => k.items); onTally?.({ check: l.filter((i) => i.st === 'check').length, todo: l.filter((i) => i.st === 'todo').length }) } }, [d, onTally])
  const act = async (b: Record<string, unknown>, ok: string) => { setBusy(true); try { setD(await call<R>(b, 's')); toast.ok(ok) } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!d) return <LoadingState rows={3} />
  if (!d.on) return null
  const n = (k: Kid, s: Item['st']) => k.items.filter((i) => i.st === s).length
  const kids = [...d.kids].sort((a, b) => n(b, 'check') - n(a, 'check') || part(a) - part(b) || n(b, 'todo') - n(a, 'todo')), has = d.kids.filter((k) => k.n), end = has.filter((k) => k.ok === k.n).length
  return (
    <section className="wt"><h2>{title}</h2>
      {has.length > 0 && <p className="wt-sum">أنهى مهامه {num(end)} من {num(has.length)}.</p>}
      {kids.map((k) => { const c = n(k, 'check'), t = n(k, 'todo'), s = n(k, 'stuck'), on = open === k.id, fin = !c && !t, sum = (k.times ?? []).reduce((a, x) => a + x.secs, 0), pc = Math.round(part(k) * 100)
        return <article key={k.id} className={'ps-st wt-k' + (fin ? ' fin' : '')}>
          <button type="button" className="gp-h" aria-expanded={on} onClick={() => setOpen(on ? 0 : k.id)}><span className="sq-n" aria-hidden="true">{fin ? '✓' : num(c + t)}</span>
            <span><b>{k.name}</b><small className="muted">{[c ? (c === 1 ? 'دفتر ينتظر أن تنظر إليه' : c === 2 ? 'عملان على الدفتر ينتظرانك' : `${num(c)} أعمال على الدفتر تنتظرك`) : '', t ? left(t) : '', fin ? (k.items.length ? 'انتهت دراسته اليوم' : 'لا مهام له اليوم') : '', s ? 'عالق في مهارة، تنتظر المعلمة' : ''].filter(Boolean).join('، ')}</small></span></button>
          {!!k.n && <div className="wt-pr"><div className="wt-bar" role="progressbar" aria-label={`تقدّم ${k.name}`} aria-valuenow={pc} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${pc}%` }} /></div><span><b>أنجز {num(k.ok ?? 0)} من {num(k.n)}</b> ({num(pc)}٪)</span><span className="muted">{sum ? `عمل على الجهاز ${mins(sum)}` : 'لم يبدأ على الجهاز بعد'}</span></div>}
          {on && sum > 0 && <div className="wt-tm"><small className="muted">الوقت على الجهاز اليوم</small>{k.times!.map((x) => <span key={x.item}>{x.item}: {mins(x.secs)}</span>)}</div>}
          {ex.kids.some((x) => x.student === k.id) && <div className="wt-x"><h3>خطط الامتحانات</h3>{ex.plans.flatMap((h) => ex.kids.filter((x) => x.plan === h.id && x.student === k.id).map((x) => <KidExam key={h.id} h={h} k={x} open={on} />))}</div>}
          {on && <ul className="wt-l">{k.items.map((i) => { const key = `${k.id}${i.id}`, ans = (how: string, ok = 'سُجّل') => act({ action: 's_ok', student: k.id, item: i.id, how }, ok)
            return <li key={i.id} className={i.st}>
              <div className="wt-t"><b dir="auto">{i.title}</b><em>{i.back && i.st === 'todo' ? 'عاد إليه ليكمله' : ST[i.st]}</em></div>
              <small className="muted">{[i.subj, ON[i.on], i.info].filter(Boolean).join('، ')}</small>
              {i.st === 'check' && <><p>هل كتبه كاملًا في دفتره؟</p><div className="wt-b"><button type="button" className="btn btn-primary" disabled={busy} onClick={() => ans('alone')}>نعم، وحده</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => ans('help')}>نعم، بمساعدة</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => act({ action: 's_redo', student: k.id, item: i.id }, 'عاد إلى قائمة الطالب')}>ناقص</button></div></>}
              {i.st === 'done' && i.id[0] !== 'q' && <label className="wt-h"><input type="checkbox" checked={i.how === 'help'} disabled={busy} onChange={(e) => ans(e.target.checked ? 'help' : 'alone')} /> احتاج إلى مساعدة</label>}
              {i.job && i.on === 'book' && <button type="button" className="btn btn-ghost btn-sm wt-p" aria-expanded={pv === key} onClick={() => setPv(pv === key ? '' : key)}>{pv === key ? 'أخفِ' : 'شاهد المطلوب والجواب'}</button>}
              {pv === key && <JobView body={{ action: 's_preview', job: i.job }} />}
            </li> })}</ul>}
        </article> })}
      {toast.node}
    </section>
  )
}
