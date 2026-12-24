/** تقدّم الشرح (للإدارة فقط): يُبنى وحده من صحّ المعلمة على الأهداف. كم شرحت، ومتى، وهل الوتيرة مناسبة. */
import { useCallback, useEffect, useState } from 'react'
import { EmptyState, LoadingState, Notice } from '../../components/ui'
import { addDays, num, parseLocal, todayISO } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { useToast } from '../../pages/admin/shared'
import { call } from './GoalPlan'
import './paths-staff.css'

interface Lesson { id: number; title: string; n: number; taught: { g: string; d: string }[] }
interface U { class_id: number; class: string; unit_id: number; unit: string; subject: string; end_on: string | null; teacher: string | null; lessons: Lesson[] }
/** أيام الدوام: الجمعة والأحد عطلة */
const school = (d: string) => ![0, 5].includes(parseLocal(d).getDay())
const CYCLE = 14
const span = (a: string, b: string) => { const l: string[] = []; for (let d = a; d <= b && l.length < 200; d = addDays(d, 1)) if (school(d)) l.push(d); return l }
const after = (a: string, n: number) => { let d = a; for (let k = school(a) ? 1 : 0; k < n;) { d = addDays(d, 1); if (school(d)) k++ } return d }
const dm = (d: string) => { const x = parseLocal(d); return `${num(x.getDate())}/${num(x.getMonth() + 1)}` }
const wd = (d: string) => `${parseLocal(d).toLocaleDateString('ar', { weekday: 'long' })} ${dm(d)}`
const goalsT = (n: number) => n === 1 ? 'هدف واحد' : n === 2 ? 'هدفان' : `${num(n)} ${n < 11 ? 'أهداف' : 'هدفًا'}`
const daysT = (n: number) => n === 1 ? 'يوم دوام' : n === 2 ? 'يومي دوام' : `${num(n)} ${n < 11 ? 'أيام' : 'يوم'} دوام`
type Tone = 'ok' | 'slow' | 'fast' | 'none' | 'end'

/** الحكم على الوتيرة: ما شُرح مقابل ما يُفترض حتى اليوم، بهامش سُبع الوحدة (يومان من الدورة) */
// eslint-disable-next-line react-refresh/only-export-components
export function pace(u: Pick<U, 'end_on' | 'lessons'>, today: string) {
  const all = u.lessons.flatMap((l) => l.taught.map((t) => t.d)).sort(), total = u.lessons.reduce((s, l) => s + l.n, 0), start = all[0] ?? null
  if (!start) return { start, end: u.end_on, total, done: 0, want: 0, tone: 'none' as Tone, say: 'لم يبدأ الشرح بعد', notes: [] as string[], days: [] as string[] }
  const end = u.end_on && u.end_on >= start ? u.end_on : after(start, CYCLE), days = span(start, end), n = Math.max(1, days.length), past = days.filter((d) => d <= today).length, done = all.length, want = Math.min(total, Math.round((total * past) / n))
  const gap = done - want, slack = Math.max(2, Math.round(total / 7)), notes: string[] = []
  const tone: Tone = done >= total ? 'end' : gap < -slack ? 'slow' : gap > slack ? 'fast' : 'ok'
  const say = tone === 'end' ? `اكتملت الوحدة ${wd(all[all.length - 1])}` : tone === 'slow' ? `أبطأ من الخطة بـ${goalsT(-gap)}` : tone === 'fast' ? `أسرع من الخطة بـ${goalsT(gap)}` : 'الوتيرة مناسبة'
  const last = all[all.length - 1], idle = span(addDays(last, 1), today).length
  if (tone !== 'end' && idle > 2) notes.push(`لا شرح جديد منذ ${daysT(idle)}`)
  // أكثر من درس كامل في يوم واحد: إما استعجال، وإما صحّ متأخر عن أيام سابقة
  const per: Record<string, number> = {}; all.forEach((d) => { per[d] = (per[d] ?? 0) + 1 })
  Object.entries(per).filter(([, k]) => k > 6).forEach(([d, k]) => notes.push(`${goalsT(k)} في يوم واحد (${wd(d)})`))
  return { start, end, total, done, want, tone, say, notes, days }
}
const ICON: Record<Tone, string> = { ok: 'M5 12l5 5L20 7', end: 'M5 12l5 5L20 7', slow: 'M12 3a9 9 0 1 0 .01 0M12 8v5l3 2', fast: 'M5 6l7 6-7 6M12 6l7 6-7 6', none: 'M6 12h12' }

export function TeachProgress() {
  const toast = useToast(), [l, setL] = useState<U[] | null>(null), [err, setErr] = useState('')
  const load = useCallback(() => supabase!.rpc('teach_progress').then(({ data, error }) => error ? setErr(error.message) : (setErr(''), setL(data as U[]))), [])
  useEffect(() => { load(); const f = () => { if (!document.hidden) load() }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [load])
  const target = async (u: U, end: string | null) => { const { error } = await supabase!.rpc('teach_target_set', { p_class: u.class_id, p_unit: u.unit_id, p_end: end }); if (error) toast.fail(error); else { toast.ok('حُفظ الموعد'); load() } }
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!l) return <LoadingState rows={4} />
  if (!l.length) return <EmptyState title="لا صفوف تعمل بأهداف الدرس بعد" />
  const cs = [...new Set(l.map((u) => u.class))]
  return <><p className="muted" style={{ marginTop: 0 }}>يتحدّث وحده عندما تضع المعلمة صحًّا على ما شرحته. لا تعبّئ شيئًا آخر، ولا ترى هذه الصفحة.</p>
    {cs.map((c) => <section key={c} className="tp"><h2>{c}</h2><div className="tp-g">{l.filter((u) => u.class === c).map((u) => <Card key={`${u.class_id}-${u.unit_id}`} u={u} onEnd={(d) => target(u, d)} />)}</div></section>)}{toast.node}</>
}
function Card({ u, onEnd }: { u: U; onEnd: (d: string | null) => void }) {
  const today = todayISO(), p = pace(u, today), [open, setOpen] = useState<number | null>(null)
  return <article className="ps-st tp-c">
    <header><div><h3>{u.subject}</h3><small className="muted">{u.unit}{u.teacher ? `، ${u.teacher}` : ''}</small></div><span className={`tp-v ${p.tone}`}><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[p.tone]} /></svg>{p.say}</span></header>
    <p className="tp-n"><b>{num(p.done)}</b> من {goalsT(p.total)}{p.start && p.tone !== 'end' && <small className="muted">، والمتوقع حتى اليوم {num(p.want)}</small>}</p>
    {p.notes.map((x) => <p key={x} className="tp-w">{x}</p>)}
    {p.start && <Chart u={u} p={p} today={today} />}
    <ul className="tp-l">{u.lessons.map((s) => { const k = s.taught.length, ds = [...new Set(s.taught.map((t) => t.d))], on = open === s.id
      return <li key={s.id}><button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : s.id)}><span className="tp-t"><b>{s.title}</b><small>{!k ? 'لم يُشرح بعد' : k >= s.n ? 'اكتمل' : k * 2 === s.n ? 'نصف الدرس' : `${num(k)} من ${num(s.n)}`}</small></span>
        <span className="tp-s" aria-hidden="true">{Array.from({ length: s.n }, (_, i) => <i key={i} className={i < k ? 'd' : ''} />)}</span>
        {k > 0 && <small className="muted">{ds.length === 1 ? wd(ds[0]) : `من ${wd(ds[0])} إلى ${wd(ds[ds.length - 1])}`}</small>}</button>{on && <Goals u={u} s={s} />}</li> })}</ul>
    {p.start && p.tone !== 'end' && <div className="tp-e"><label>موعد إنهاء الوحدة<input type="date" className="input" value={p.end ?? ''} min={p.start} onChange={(e) => e.target.value && onEnd(e.target.value)} /></label>{u.end_on ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => onEnd(null)}>أعده إلى دورة كاملة</button> : <small className="muted">محسوب: دورة كاملة ({num(CYCLE)} يوم دوام) من أول شرح</small>}</div>}
  </article>
}
/** الأهداف بأسمائها وتاريخ كل منها */
function Goals({ u, s }: { u: U; s: Lesson }) {
  const [g, setG] = useState<{ id: string; t: string; star: boolean }[] | null>(null), [err, setErr] = useState('')
  useEffect(() => { call<{ stations?: { id: number; goals: { id: string; t: string; star: boolean }[] }[] }>({ action: 't_list', class: u.class_id }, `${s.id}.1`).then((x) => setG(x.stations?.find((y) => y.goals.some((z) => z.id === `${s.id}.1`))?.goals.filter((y) => !y.star) ?? [])).catch((e) => setErr(e.message)) }, [u.class_id, s.id])
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!g) return <LoadingState rows={2} />
  return <ul className="tp-gs">{g.map((x) => { const at = s.taught.find((t) => t.g === x.id)?.d; return <li key={x.id} className={at ? 'd' : ''}><span>{x.t}</span><em>{at ? wd(at) : 'لم يُشرح'}</em></li> })}</ul>
}
/** درجات الشرح يومًا بيوم مقابل الخطة. الزمن من اليمين إلى اليسار، وكل خط أفقي نهاية درس. */
function Chart({ u, p, today }: { u: U; p: ReturnType<typeof pace>; today: string }) {
  const last = [today, p.end!, ...u.lessons.flatMap((l) => l.taught.map((t) => t.d))].sort().pop()!, lim = today > p.end! ? today : p.end!, raw = span(p.start!, last > lim ? lim : last), [hv, setHv] = useState<number | null>(null)
  const per: Record<string, number> = {}; u.lessons.forEach((l) => l.taught.forEach((t) => { per[t.d] = (per[t.d] ?? 0) + 1 }))
  const days = [...new Set([...raw, ...Object.keys(per)])].sort(), W = 360, H = 190, L = 14, R = 34, T = 12, B = 26, n = days.length
  const X = (i: number) => W - R - ((i + 0.5) * (W - L - R)) / n, Y = (v: number) => H - B - (v / p.total) * (H - T - B)
  const cum = (i: number) => days.slice(0, i + 1).reduce((s, d) => s + (per[d] ?? 0), 0), pl = (i: number) => { const k = p.days.filter((d) => d <= days[i]).length; return Math.min(p.total, (p.total * k) / Math.max(1, p.days.length)) }
  const ti = days.filter((d) => d <= today).length - 1, step = (W - L - R) / n / 2
  let path = `M${W - R} ${Y(0)}`; for (let i = 0; i <= ti; i++) path += `H${X(i)}V${Y(cum(i))}`; path += `H${Math.max(L, X(ti) - step)}`
  let acc = 0; const lines = u.lessons.map((l) => (acc += l.n)), i = hv ?? ti, show = days[i]
  const move = (e: { clientX: number; currentTarget: SVGSVGElement }) => { const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W; setHv(Math.max(0, Math.min(n - 1, Math.floor((W - R - x) / ((W - L - R) / n))))) }
  return <figure className="tp-f"><figcaption><span><svg width="22" height="10" aria-hidden="true"><path d="M1 5H21" stroke="#4b7550" strokeWidth="3" /></svg>ما شُرح</span><span><svg width="22" height="10" aria-hidden="true"><path d="M1 5H21" stroke="#7e7a90" strokeWidth="2" strokeDasharray="4 4" /></svg>الخطة</span><output>{show === today ? 'اليوم' : wd(show)}: {show > today ? `الخطة ${num(Math.round(pl(i)))}` : `شُرح ${num(cum(i))}، والخطة ${num(Math.round(pl(i)))}`}{per[show] ? ` (${goalsT(per[show])} في هذا اليوم)` : ''}</output></figcaption>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`شُرح ${p.done} من ${p.total} هدفًا، والمتوقع حتى اليوم ${p.want}`} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHv(null)}>
      <path d={`M${L} ${Y(0)}H${W - R}`} stroke="#b9c4b9" /><text x={W - R + 6} y={Y(0) + 4} textAnchor="start" className="tp-x" direction="ltr">{num(0)}</text>
      {lines.map((v, k) => <g key={k}><path d={`M${L} ${Y(v)}H${W - R}`} stroke="#e4ece4" /><text x={W - R + 6} y={Y(v) + 4} className="tp-x" direction="ltr">{num(v)}</text></g>)}
      <path d={`M${W - R} ${Y(0)}` + days.map((_, k) => `L${X(k)} ${Y(pl(k))}`).join('')} fill="none" stroke="#7e7a90" strokeWidth="2" strokeDasharray="4 5" />
      {ti < n - 1 && <path d={`M${X(ti)} ${T}V${H - B}`} stroke="#c9c6d3" />}
      <path d={path} fill="none" stroke="#4b7550" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {days.map((d, k) => per[d] ? <circle key={d} cx={X(k)} cy={Y(cum(k))} r="5" fill="#4b7550" stroke="#fff" strokeWidth="2" /> : null)}
      {hv !== null && <path d={`M${X(hv)} ${T}V${H - B}`} stroke="#3a374b" strokeWidth="1.5" />}
      {[0, ti, n - 1].filter((k, j, a) => a.indexOf(k) === j && (j === 1 || Math.abs(X(k) - X(ti)) > 44 || k === ti)).map((k) => <text key={k} x={Math.max(L + 16, Math.min(W - R - 12, X(k)))} y={H - 8} textAnchor="middle" className="tp-x">{k === ti && days[k] === today ? 'اليوم' : dm(days[k])}</text>)}
    </svg></figure>
}
