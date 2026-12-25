/** تقدّم الشرح (للإدارة فقط): يُبنى وحده من صحّ المعلمة على الأهداف. ما أنجزته وتاريخه، بلا خطة ولا حكم. */
import { useCallback, useEffect, useState } from 'react'
import { EmptyState, LoadingState, Notice } from '../../components/ui'
import { addDays, num, parseLocal, todayISO } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { call } from './GoalPlan'
import './paths-staff.css'

interface Lesson { id: number; title: string; n: number; periods: number; taught: { g: string; d: string; p: number | null }[] }
interface Test { after: number; kind: 'daily' | 'unit'; title: string; held: string | null; given: boolean; marked: boolean; late: boolean }
interface U { class_id: number; class: string; unit_id: number; unit: string; subject: string; teacher: string | null; desk: boolean; tests: Test[]; lessons: Lesson[] }
/** أيام الدوام: الجمعة والأحد عطلة */
const school = (d: string) => ![0, 5].includes(parseLocal(d).getDay())
const span = (a: string, b: string) => { const l: string[] = []; for (let d = a; d <= b && l.length < 200; d = addDays(d, 1)) if (school(d)) l.push(d); return l }
const dm = (d: string) => { const x = parseLocal(d); return `${num(x.getDate())}/${num(x.getMonth() + 1)}` }
const wd = (d: string) => `${parseLocal(d).toLocaleDateString('ar', { weekday: 'long' })} ${dm(d)}`
const goalsT = (n: number) => n === 1 ? 'هدف واحد' : n === 2 ? 'هدفان' : `${num(n)} ${n < 11 ? 'أهداف' : 'هدفًا'}`
const perT = (n: number) => n === 1 ? 'أخذ حصة واحدة' : n === 2 ? 'أخذ حصتين' : `أخذ ${num(n)} ${n < 11 ? 'حصص' : 'حصة'}`
export function TeachProgress() {
  const [l, setL] = useState<U[] | null>(null), [err, setErr] = useState('')
  const load = useCallback(() => supabase!.rpc('teach_progress').then(({ data, error }) => error ? setErr(error.message) : (setErr(''), setL(data as U[]))), [])
  useEffect(() => { load(); const f = () => { if (!document.hidden) load() }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [load])
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!l) return <LoadingState rows={4} />
  if (!l.length) return <EmptyState title="لا صفوف تعمل بأهداف الدرس بعد" />
  const cs = [...new Set(l.map((u) => u.class))]
  return <><p className="muted" style={{ marginTop: 0 }}>يتحدّث وحده عندما تضع المعلمة صحًّا على ما شرحته. لا تعبّئ شيئًا آخر، ولا ترى هذه الصفحة.</p>
    {cs.map((c) => <section key={c} className="tp"><h2>{c}</h2><div className="tp-g">{l.filter((u) => u.class === c).map((u) => <Card key={`${u.class_id}-${u.unit_id}`} u={u} reload={load} />)}</div></section>)}</>
}
function Card({ u, reload }: { u: U; reload: () => void }) {
  const all = u.lessons.flatMap((l) => l.taught.map((t) => t.d)).sort(), total = u.lessons.reduce((s, l) => s + l.n, 0), [open, setOpen] = useState<number | null>(null), [err, setErr] = useState('')
  const test = (id: number, kind: string, on: boolean) => supabase!.rpc('plan_test_set', { p_class: u.class_id, p_station: id, p_kind: kind, p_on: on }).then(({ error }) => { setErr(error?.message ?? ''); reload() })
  return <article className="ps-st tp-c">
    <header><div><h3>{u.subject}</h3><small className="muted">{u.unit}{u.teacher ? `، ${u.teacher}` : ''}</small></div></header>
    <p className="tp-n"><b>{num(all.length)}</b> من {goalsT(total)}<small className="muted">{all.length ? `، آخر شرح ${wd(all[all.length - 1])}` : '، لم يبدأ الشرح بعد'}</small></p>
    {all.length > 0 && <Chart u={u} all={all} total={total} />}
    <ul className="tp-l">{u.lessons.map((s) => { const k = s.taught.length, ds = [...new Set(s.taught.map((t) => t.d))], on = open === s.id
      return <li key={s.id}><button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : s.id)}><span className="tp-t"><b>{s.title}</b><small>{!k ? 'لم يُشرح بعد' : k >= s.n ? 'اكتمل' : k * 2 === s.n ? 'نصف الدرس' : `${num(k)} من ${num(s.n)}`}</small></span>
        <span className="tp-s" aria-hidden="true">{Array.from({ length: s.n }, (_, i) => <i key={i} className={i < k ? 'd' : ''} />)}</span>
        {k > 0 && <small className="muted">{ds.length === 1 ? wd(ds[0]) : `من ${wd(ds[0])} إلى ${wd(ds[ds.length - 1])}`}{s.periods > 0 && `، ${perT(s.periods)}`}</small>}</button>{on && <Goals u={u} s={s} />}
        {u.desk && u.tests.filter((t) => t.after === s.id).map((t) => <div key={t.kind} className={'tp-q' + (t.late ? ' late' : '')}><span>{t.title.replace(/\d/g, (x) => num(+x))}{t.held ? `، ${wd(t.held)}` : ''}</span><em>{t.marked ? 'نزلت العلامات' : t.late ? 'متأخر تصحيحه' : t.given ? 'بانتظار التصحيح' : t.held ? 'محجوز' : 'لم يُعطَ بعد'}</em>{on && !t.given && <button type="button" className="btn btn-ghost btn-sm" onClick={() => test(s.id, t.kind, false)}>احذفه من الخطة</button>}</div>)}
        {u.desk && on && !u.tests.some((t) => t.after === s.id) && <div className="chips" style={{ marginBottom: 10 }}><button type="button" className="btn btn-ghost btn-sm" onClick={() => test(s.id, 'daily', true)}>ضع اختبارًا يوميًا بعد هذا الدرس</button>{s.id === u.lessons[u.lessons.length - 1].id && <button type="button" className="btn btn-ghost btn-sm" onClick={() => test(s.id, 'unit', true)}>ضع اختبار نهاية الوحدة</button>}</div>}</li> })}</ul>
    {err && <Notice tone="warn">{err}</Notice>}
  </article>
}
/** الأهداف بأسمائها وتاريخ كل منها */
function Goals({ u, s }: { u: U; s: Lesson }) {
  const [g, setG] = useState<{ id: string; t: string; star: boolean }[] | null>(null), [err, setErr] = useState('')
  useEffect(() => { call<{ stations?: { id: number; goals: { id: string; t: string; star: boolean }[] }[] }>({ action: 't_list', class: u.class_id }, `${s.id}.1`).then((x) => setG(x.stations?.find((y) => y.goals.some((z) => z.id === `${s.id}.1`))?.goals.filter((y) => !y.star) ?? [])).catch((e) => setErr(e.message)) }, [u.class_id, s.id])
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!g) return <LoadingState rows={2} />
  return <ul className="tp-gs">{g.map((x) => { const z = s.taught.find((t) => t.g === x.id), at = z?.d; return <li key={x.id} className={at ? 'd' : ''}><span>{x.t}</span><em>{at ? `${wd(at)}${z?.p ? `، الحصة ${num(z.p)}` : ''}` : 'لم يُشرح'}</em></li> })}</ul>
}
/** درجات ما شُرح بتواريخها. الزمن من اليمين إلى اليسار، وكل خط أفقي نهاية درس. */
function Chart({ u, all, total }: { u: U; all: string[]; total: number }) {
  const today = todayISO(), [hv, setHv] = useState<number | null>(null), per: Record<string, number> = {}
  all.forEach((d) => { per[d] = (per[d] ?? 0) + 1 })
  const days = [...new Set([...span(all[0], today), ...all])].sort(), W = 360, H = 190, L = 14, R = 34, T = 12, B = 26, n = days.length
  const X = (i: number) => W - R - ((i + 0.5) * (W - L - R)) / n, Y = (v: number) => H - B - (v / total) * (H - T - B), cum = (i: number) => all.filter((d) => d <= days[i]).length
  const path = `M${W - R} ${Y(0)}` + days.map((_, i) => `H${X(i)}V${Y(cum(i))}`).join('') + `H${L}`
  let acc = 0; const lines = u.lessons.map((l) => (acc += l.n)), i = hv ?? days.indexOf(all[all.length - 1]), show = days[i]
  // تواريخ أيام الشرح تحت الرسم: الأحدث أولًا، وما لا يتّسع له المكان يظهر بالضغط
  const labels: number[] = []; for (let k = n - 1; k >= 0; k--) if (per[days[k]] && (!labels.length || X(k) - X(labels[labels.length - 1]) > 36)) labels.push(k)
  const move = (e: { clientX: number; currentTarget: SVGSVGElement }) => { const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W; setHv(Math.max(0, Math.min(n - 1, Math.floor((W - R - x) / ((W - L - R) / n))))) }
  return <figure className="tp-f"><figcaption><output>{wd(show)}: {per[show] ? `شُرح ${goalsT(per[show])}` : 'لا شرح جديد'}، والمجموع {num(cum(i))}</output></figcaption>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`شُرح ${all.length} من ${total} هدفًا`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHv(null)}>
      <path d={`M${L} ${Y(0)}H${W - R}`} stroke="#b9c4b9" /><text x={W - R + 6} y={Y(0) + 4} className="tp-x" direction="ltr">{num(0)}</text>
      {lines.map((v, k) => <g key={k}><path d={`M${L} ${Y(v)}H${W - R}`} stroke="#e4ece4" /><text x={W - R + 6} y={Y(v) + 4} className="tp-x" direction="ltr">{num(v)}</text></g>)}
      {hv !== null && <path d={`M${X(hv)} ${T}V${H - B}`} stroke="#8a869b" />}
      <path d={path} fill="none" stroke="#4b7550" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {days.map((d, k) => per[d] ? <circle key={d} cx={X(k)} cy={Y(cum(k))} r="5" fill="#4b7550" stroke="#fff" strokeWidth="2" /> : null)}
      {labels.map((k) => <text key={k} x={Math.max(L + 14, Math.min(W - R - 12, X(k)))} y={H - 8} textAnchor="middle" className="tp-x">{dm(days[k])}</text>)}
    </svg></figure>
}
