/** «المسارات»: كل المحتوى مفتوح للمعلمة قبل أن يصل إلى الطلاب. تحلّ كالطالب، وتحت كل سؤال تقول رأيها: مناسب، يُستبدل، يُعدَّل، يُحذف، أو تضيف سؤالًا. */
import { useCallback, useEffect, useState } from 'react'
import { EmptyState, LoadingState, Notice, Tabs } from '../../components/ui'
import { num } from '../../lib/dates'
import { useToast } from '../../pages/admin/shared'
import { Tx } from './item'
import { UNITS } from './units'
import { dirOf } from './WordAsk'
import { ExtraTrack, UnitTrack } from './TrackKid'
import { NewView, VN, rpc } from './trackKit'
import type { Home, Rev, Unit } from './trackKit'
import './paths-staff.css'
import './tracks.css'

const GN: Record<number, string> = { 3: 'الصف الثالث', 4: 'الصف الرابع', 5: 'الصف الخامس', 6: 'الصف السادس', 7: 'الصف السابع' }
const XN: Record<string, string> = { mental: 'الحساب الذهني', rdar: 'برنامج القراءة العربية', rden: 'برنامج القراءة الإنجليزية', pgw: 'برنامج الكتابة', pgd: 'برنامج الإملاء', pgg: 'برنامج القواعد', pgf: 'برنامج فهم المقروء', pgm: 'برنامج حل المسائل' }
const goalsOf = (u: Unit) => (u.stations ?? []).reduce((n, s) => n + s.goals, 0)
const topic = (h: Home, t: string) => { const u = h.units.find((x) => x.track === t); return u ? `${u.subject}، ${GN[u.grade]}` : XN[t] ?? t }

export function Tracks() {
  const [h, setH] = useState<Home | null>(null), [err, setErr] = useState(''), [tab, setTab] = useState<'all' | 'asks' | 'who'>('all'), [cur, setCur] = useState<string | null>(null), toast = useToast()
  const load = useCallback(() => rpc<Home>('review_home').then(setH).catch((e) => setErr(e.message)), [])
  useEffect(() => { load() }, [load])
  const back = () => { setCur(null); load(); window.scrollTo(0, 0) }
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!h) return <LoadingState rows={4} />
  const u = h.units.find((x) => x.track === cur)
  if (u) return <UnitTrack u={u} grade={GN[u.grade] ?? ''} onBack={back} />
  if (cur) return <ExtraTrack t={cur} name={XN[cur]} onBack={back} />
  const grades = [...new Set(h.units.map((x) => x.grade))], waiting = Object.values(h.sum).reduce((n, x) => n + x.open, 0)
  const all = <div className="trv">
    <p className="trv-say">كل مسار يُفتح كما يراه الطالب، بمحطاته كلها مفتوحة، ولا يُحفظ شيء من الإجابات. وتحت كل سؤال: مناسب، استبدال، تعديل، حذف.</p>
    {!h.units.length && !h.extra.length && <EmptyState title="لا مسارات لك بعد" text="حين تُجهَّز وحدة من مادتك تظهر هنا." />}
    {grades.map((g) => <section key={g}><h2>{GN[g] ?? g}</h2><div className="trv-g lux">{h.units.filter((x) => x.grade === g).map((x) => { const n = goalsOf(x), s = h.sum[x.track], ok = Math.min(n, s?.ok ?? 0); return <button key={x.track} type="button" className={`trv-c pa pt-dark th-${UNITS.find((y) => y.id === x.id)?.th ?? 'ar'}`} onClick={() => { setCur(x.track); window.scrollTo(0, 0) }}><b>{x.subject}</b><span dir="auto">{x.title}</span><Bar n={ok} of={n} label={ok ? `اعتُمد ${num(ok)} من ${num(n)} هدفًا` : `${num(n)} هدفًا، لم يُراجع بعد`} />{!!s?.open && <em>{num(s.open)} بانتظار المعالجة</em>}</button> })}</div></section>)}
    {h.extra.length > 0 && <section><h2>برامج خارج الكتاب</h2><div className="trv-g lux">{h.extra.map((t) => <button key={t} type="button" className={`trv-c pa pt-dark th-${t === 'mental' || t === 'pgm' ? 'math' : t === 'rden' ? 'en' : 'ar'}`} onClick={() => { setCur(t); window.scrollTo(0, 0) }}><b>{XN[t]}</b><span>كل دروسه مفتوحة للتجربة</span>{!!h.sum[t]?.open && <em>{num(h.sum[t].open)} بانتظار المعالجة</em>}</button>)}</div></section>}
  </div>
  if (!h.mgr) return all
  return <><Tabs<typeof tab> tabs={[{ id: 'all', label: 'المسارات' }, { id: 'asks', label: 'آراء المعلمات', count: waiting || undefined }, { id: 'who', label: 'من يرى ماذا' }]} value={tab} onChange={setTab} />
    {tab === 'all' ? all : tab === 'asks' ? <Asks h={h} onChange={load} /> : <Who h={h} set={async (id, t, on) => { try { await rpc('review_access_set', { p_user: id, p_track: t, p_on: on }); await load(); toast.ok(on ? 'صار المسار ظاهرًا لها' : 'أُخفي المسار عنها') } catch (e) { toast.fail(e) } }} />}{toast.node}</>
}
const Bar = ({ n, of, label }: { n: number; of: number; label: string }) => <span className="trv-b"><i><i style={{ width: `${of ? (n / of) * 100 : 0}%` }} /></i><small>{label}</small></span>

/** ما قالته المعلمات: يُعالج، أو يُلغى أثره فيعود السؤال كما كان */
function Asks({ h, onChange }: { h: Home; onChange: () => void }) {
  const [l, setL] = useState<(Rev & { track: string })[] | null>(null), [done, setDone] = useState(false), toast = useToast(), [busy, setBusy] = useState(0)
  const load = useCallback(() => Promise.all(Object.keys(h.sum).map((t) => rpc<Rev[]>('review_list', { p_track: t }).then((r) => r.map((x) => ({ ...x, track: t }))))).then((x) => setL(x.flat().filter((r) => r.verdict !== 'ok').sort((a, b) => (a.at < b.at ? 1 : -1)))).catch((e) => toast.fail(e)), []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])
  const act = async (r: Rev, st: string, ok: string) => { setBusy(r.id); try { await rpc('review_answer', { p_id: r.id, p_status: st }); await load(); onChange(); toast.ok(ok) } catch (e) { toast.fail(e) } finally { setBusy(0) } }
  if (!l) return <LoadingState rows={3} />
  const show = l.filter((r) => (r.status === 'open') !== done)
  return <div className="trv"><p className="trv-say">السؤال المطلوب استبداله أو حذفه لا يظهر للطلاب من لحظة طلب المعلمة، والسؤال الذي كتبته يظهر لهم. إن لم توافق فاضغط «أعد السؤال كما كان».</p>
    <div className="chips"><button type="button" className="mg-pick mg-chip" aria-pressed={!done} onClick={() => setDone(false)}>بانتظار المعالجة</button><button type="button" className="mg-pick mg-chip" aria-pressed={done} onClick={() => setDone(true)}>عولجت</button></div>
    {!show.length && <EmptyState title={done ? 'لم يُعالج شيء بعد' : 'لا آراء جديدة'} text={done ? undefined : 'ما تكتبه المعلمات على الأسئلة يظهر هنا.'} />}
    {show.map((r) => <article key={r.id} className={`trv-a v-${r.verdict}`}><header><b>{VN[r.verdict]}</b><span>{r.name}، {topic(h, r.track)}{/^\d/.test(r.goal) ? `، الهدف ${num(Number(r.goal.split('.')[1]) || 0)}` : ''}</span></header>
      {r.q && <p className="trv-qt" dir={dirOf(r.q.t)}><Tx t={r.q.t} /></p>}{r.note && <p className="trv-nt">{r.note}</p>}{r.new_q && <NewView q={r.new_q} />}
      {r.status === 'open' ? <div className="trv-r"><button type="button" className="btn btn-primary btn-sm" disabled={busy === r.id} onClick={() => act(r, 'done', 'سُجّل أنه عولج')}>عولج</button>{r.verdict !== 'note' && <button type="button" className="btn btn-ghost btn-sm" disabled={busy === r.id} onClick={() => act(r, 'undo', 'عاد السؤال كما كان')}>{r.verdict === 'add' ? 'لا تُظهر هذا السؤال' : 'أعد السؤال كما كان'}</button>}</div> : <div className="trv-r"><small>{r.status === 'undo' ? 'لم يُعتمد، وبقي السؤال كما كان' : 'عولج'}</small><button type="button" className="btn btn-ghost btn-sm" disabled={busy === r.id} onClick={() => act(r, 'open', 'عاد إلى الانتظار')}>تراجع</button></div>}</article>)}{toast.node}</div>
}
/** الإدارة تضيف مسارًا لأي معلمة. مسارات مادتها وصفوفها تظهر لها وحدها */
function Who({ h, set }: { h: Home; set: (id: string, t: string, on: boolean) => Promise<void> }) {
  const [open, setOpen] = useState(''), [busy, setBusy] = useState(false), all = [...h.units.map((u) => u.track), ...Object.keys(XN)]
  return <div className="trv"><p className="trv-say">كل معلمة ترى مسارات مادتها وصفوفها وحدها. ومن هنا تضيف لها مسارًا آخر، مثل الحساب الذهني.</p>
    {h.staff?.map((p) => { const own = p.own.filter((t) => all.includes(t)), x = open === p.id; return <section key={p.id} className="trv-p"><button type="button" aria-expanded={x} onClick={() => setOpen(x ? '' : p.id)}><b>{p.name}</b><small>{[...own, ...p.more].map((t) => topic(h, t)).join(' · ') || 'لا مسارات لها بعد'}</small></button>
      {x && <div className="trv-ts">{all.map((t) => { const mine = own.includes(t), on = mine || p.more.includes(t); return <label key={t} className={mine ? 'own' : ''}><input type="checkbox" checked={on} disabled={mine || busy} onChange={async () => { setBusy(true); await set(p.id, t, !on); setBusy(false) }} /><span>{topic(h, t)}{mine && <small> من تكليفها</small>}</span></label> })}</div>}</section> })}</div>
}
