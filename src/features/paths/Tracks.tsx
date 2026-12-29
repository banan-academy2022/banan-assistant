/** «المسارات»: كل المحتوى مفتوح للمعلمة قبل أن يصل إلى الطلاب. تحلّ كالطالب، وتحت كل سؤال تقول رأيها: مناسب، يُستبدل، يُعدَّل، يُحذف، أو تضيف سؤالًا. */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { EmptyState, LoadingState, Notice, Tabs } from '../../components/ui'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { useToast } from '../../pages/admin/shared'
import { STAGES as MM, compute } from '../mental/stages'
import { call } from './GoalPlan'
import { ItemView, Passage, Tx, complete } from './item'
import type { PItem } from './item'
import { MathFig } from './MathAsk'
import { ProgPlay, progFn } from './ProgPlay'
import type { PLesson, Prog } from './ProgPlay'
import { ReadPlay } from './ReadPlay'
import type { RLesson } from './ReadPlay'
import { UNITS } from './units'
import { stepsWords } from './StepAsk'
import { Arq, Ear, Hear, HowPic, dirOf, solWords, toolHint } from './WordAsk'
import type { HowTo } from './WordAsk'
import './paths-staff.css'
import './tracks.css'

type Verdict = 'ok' | 'swap' | 'edit' | 'off' | 'add' | 'note'
interface NewQ { k: 'choice' | 'tf' | 'text'; q: string; /** الأول هو الصحيح */ o?: string[]; a?: boolean | string; e?: string }
interface Rev { id: number; goal: string; idea: number | null; item: string; verdict: Verdict; note: string | null; q: { t: string; sol?: string } | null; new_q: NewQ | null; status: 'open' | 'done' | 'undo'; reply: string | null; name: string; mine: boolean; at: string }
interface Unit { track: string; id: number; title: string; grade: number; subject: string; stations: { id: number; title: string; goals: number }[] | null }
interface Home { mgr: boolean; units: Unit[]; extra: string[]; sum: Record<string, { ok: number; open: number }>; staff: { id: string; name: string; own: string[]; more: string[] }[] | null }
interface Goal { id: string; s: number; t: string; skill: string; x: string; star: boolean }
interface Job { id: string; s: number; k: 'book' | 'rec' | 'story'; t: string; steps: string[]; text: string | null; sol: string[]; en: boolean; ask: string[] | null }
interface PoolQ { key: string; form: number; /** ترتيبه في خطة الهدف (plan). الهدف الذي له خطة: هذا كل ما يحلّه الطالب */ at?: number; q: PItem }
interface Pool { id: string; goal: string; skill: string; body: string; ex: string[]; en: boolean; passage: { title: string; text: string } | null; ideas: { n: string; /** يبدأ بالشكل g لأنه أسهل */ g1?: boolean; /** لها تصنيف مكتوب، فيأتي أيضًا بعد كتابة واحدة */ v1?: boolean; how: HowTo | null; all: boolean; qs: PoolQ[] }[] }
interface Try { ok: boolean; why: string; more: string; solution: unknown; right: string | null }

const GN: Record<number, string> = { 3: 'الصف الثالث', 4: 'الصف الرابع', 5: 'الصف الخامس', 6: 'الصف السادس', 7: 'الصف السابع' }
const XN: Record<string, string> = { mental: 'الحساب الذهني', rdar: 'برنامج القراءة العربية', rden: 'برنامج القراءة الإنجليزية', pgw: 'برنامج الكتابة', pgd: 'برنامج الإملاء', pgg: 'برنامج القواعد' }
const VN: Record<Verdict, string> = { ok: 'مناسب', swap: 'يُستبدل', edit: 'معدّل', off: 'محذوف', add: 'سؤال مضاف', note: 'ملاحظة' }
const FORM = ['', '', '', 'يظهر في «تذكّر»، بعد يوم أو أسبوع', 'يظهر في «تذكّر» للمتميّز']
async function rpc<T>(f: string, a: Record<string, unknown> = {}): Promise<T> { const { data, error } = await supabase!.rpc(f, a); if (error) throw new Error(/^[\u0600-\u06FF]/.test(error.message) ? error.message : 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.'); return data as T }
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
  if (u) return <UnitTrack u={u} onBack={back} />
  if (cur) return <ExtraTrack t={cur} onBack={back} />
  const grades = [...new Set(h.units.map((x) => x.grade))], waiting = Object.values(h.sum).reduce((n, x) => n + x.open, 0)
  const all = <div className="trv">
    <p className="trv-say">ادخلي إلى أي مسار وحلّي أسئلته كما يحلّها الطالب. كل شيء مفتوح، ولا يُحفظ شيء من إجاباتك. وتحت كل سؤال قولي رأيك فيه.</p>
    {!h.units.length && !h.extra.length && <EmptyState title="لا مسارات لك بعد" text="حين تُجهَّز وحدة من مادتك تظهر هنا." />}
    {grades.map((g) => <section key={g}><h2>{GN[g] ?? g}</h2><div className="trv-g">{h.units.filter((x) => x.grade === g).map((x) => { const n = goalsOf(x), s = h.sum[x.track], ok = Math.min(n, s?.ok ?? 0); return <button key={x.track} type="button" className="trv-c" onClick={() => { setCur(x.track); window.scrollTo(0, 0) }}><b>{x.subject}</b><span dir="auto">{x.title}</span><Bar n={ok} of={n} label={ok ? `اعتُمد ${num(ok)} من ${num(n)} هدفًا` : `${num(n)} هدفًا، لم يُراجع بعد`} />{!!s?.open && <em>{num(s.open)} بانتظار المعالجة</em>}</button> })}</div></section>)}
    {h.extra.length > 0 && <section><h2>برامج خارج الكتاب</h2><div className="trv-g">{h.extra.map((t) => <button key={t} type="button" className="trv-c" onClick={() => { setCur(t); window.scrollTo(0, 0) }}><b>{XN[t]}</b><span>كل دروسه مفتوحة للتجربة</span>{!!h.sum[t]?.open && <em>{num(h.sum[t].open)} بانتظار المعالجة</em>}</button>)}</div></section>}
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
const NewView = ({ q }: { q: NewQ }) => <div className="trv-new"><small>السؤال الذي كتبته:</small><p dir={dirOf(q.q)}>{q.q}</p>{q.k === 'choice' ? <ul>{q.o!.map((x, i) => <li key={i} className={i ? '' : 'ok'} dir="auto">{x}{i ? '' : ' ✓'}</li>)}</ul> : <p>الجواب: <b dir="auto">{q.k === 'tf' ? (q.a ? 'صح' : 'خطأ') : String(q.a)}</b></p>}</div>

/** الإدارة تضيف مسارًا لأي معلمة. مسارات مادتها وصفوفها تظهر لها وحدها */
function Who({ h, set }: { h: Home; set: (id: string, t: string, on: boolean) => Promise<void> }) {
  const [open, setOpen] = useState(''), [busy, setBusy] = useState(false), all = [...h.units.map((u) => u.track), ...Object.keys(XN)]
  return <div className="trv"><p className="trv-say">كل معلمة ترى مسارات مادتها وصفوفها وحدها. ومن هنا تضيف لها مسارًا آخر، مثل الحساب الذهني.</p>
    {h.staff?.map((p) => { const own = p.own.filter((t) => all.includes(t)), x = open === p.id; return <section key={p.id} className="trv-p"><button type="button" aria-expanded={x} onClick={() => setOpen(x ? '' : p.id)}><b>{p.name}</b><small>{[...own, ...p.more].map((t) => topic(h, t)).join(' · ') || 'لا مسارات لها بعد'}</small></button>
      {x && <div className="trv-ts">{all.map((t) => { const mine = own.includes(t), on = mine || p.more.includes(t); return <label key={t} className={mine ? 'own' : ''}><input type="checkbox" checked={on} disabled={mine || busy} onChange={async () => { setBusy(true); await set(p.id, t, !on); setBusy(false) }} /><span>{topic(h, t)}{mine && <small> من تكليفها</small>}</span></label> })}</div>}</section> })}</div>
}

const useRevs = (track: string) => {
  const [r, setR] = useState<Rev[] | null>(null), toast = useToast(), [busy, setBusy] = useState(false)
  useEffect(() => { rpc<Rev[]>('review_list', { p_track: track }).then(setR).catch((e) => toast.fail(e)) }, [track]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (goal: string, idea: number | null, item: string, verdict: Verdict | 'none', x: { note?: string; q?: Rev['q']; new_q?: NewQ } = {}, ok = 'حُفظ رأيك') => { setBusy(true); try { setR(await rpc<Rev[]>('review_save', { p_track: track, p_goal: goal, p_idea: idea, p_item: item, p_verdict: verdict, p_note: x.note ?? null, p_q: x.q ?? null, p_new: x.new_q ?? null })); toast.ok(ok); return true } catch (e) { toast.fail(e); return false } finally { setBusy(false) } }
  return { r: r ?? [], ready: !!r, save, busy, toast }
}
type Revs = ReturnType<typeof useRevs>
const Head = ({ back, onBack, title, sub }: { back: string; onBack: () => void; title: string; sub?: string }) => <header className="trv-h"><button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>→ {back}</button><h2 dir="auto">{title}</h2>{sub && <p dir="auto">{sub}</p>}</header>

/** دروس الوحدة: كل درس بأهدافه، ثم ما يُطلب على الدفتر وبالصوت */
function UnitTrack({ u, onBack }: { u: Unit; onBack: () => void }) {
  const R = useRevs(u.track), [goals, setGoals] = useState<Goal[] | null>(null), [jobs, setJobs] = useState<Job[]>([]), [err, setErr] = useState(''), [at, setAt] = useState<string | null>(null), [open, setOpen] = useState<number | null>(u.stations?.[0]?.id ?? null), [job, setJob] = useState('')
  useEffect(() => { const parts = UNITS.find((x) => x.id === u.id)!.parts; Promise.all(parts.map((p) => call<{ goals: Goal[] }>({ action: 't_pool' }, p))).then((l) => setGoals(l.flatMap((x) => x.goals).filter((g, i, a) => a.findIndex((y) => y.id === g.id) === i))).catch((e) => setErr(e.message)); call<{ jobs: Job[] }>({ action: 't_jobs', unit: u.id }, 'd').then((x) => setJobs(x.jobs)).catch(() => {}) }, [u.id])
  if (err) return <><Head back="المسارات" onBack={onBack} title={u.subject} /><Notice tone="warn">{err}</Notice></>
  if (!goals) return <LoadingState rows={4} />
  const g = goals.find((x) => x.id === at), i = goals.findIndex((x) => x.id === at)
  if (g) return <GoalTrack key={g.id} g={g} R={R} onBack={() => { setAt(null); window.scrollTo(0, 0) }} next={goals[i + 1] ? () => { setAt(goals[i + 1].id); window.scrollTo(0, 0) } : undefined} />
  const ok = (id: string) => R.r.some((r) => r.goal === id && r.item === 'goal' && r.verdict === 'ok'), flags = (id: string) => R.r.filter((r) => r.goal === id && !['ok'].includes(r.verdict) && r.status !== 'undo').length
  return <div className="trv"><Head back="المسارات" onBack={onBack} title={`${u.subject}، ${GN[u.grade]}`} sub={u.title} />
    {(u.stations ?? []).map((s, n) => { const l = goals.filter((x) => x.s === s.id), J = jobs.filter((x) => x.s === s.id), x = open === s.id, k = l.filter((y) => ok(y.id)).length; return <section key={s.id} className="trv-l"><button type="button" className="trv-lh" aria-expanded={x} onClick={() => setOpen(x ? null : s.id)}><i>{num(n + 1)}</i><span><b dir="auto">{s.title}</b><small>{num(l.length)} أهداف{J.length ? `، و${num(J.length)} على الدفتر أو بالصوت` : ''}{k ? `، اعتُمد منها ${num(k)}` : ''}</small></span></button>
      {x && <div className="trv-gs">{l.map((y) => <button key={y.id} type="button" className={ok(y.id) ? 'ok' : ''} onClick={() => { setAt(y.id); window.scrollTo(0, 0) }}><i aria-hidden="true">{ok(y.id) ? '✓' : ''}</i><span><b>{y.t}</b><small dir="auto"><Tx t={y.x} />{flags(y.id) ? ` · ${num(flags(y.id))} لك رأي فيها` : ''}</small></span><em>{ok(y.id) ? 'اعتمدتِه' : 'جرّبيه'}</em></button>)}
        {J.length > 0 && <h3>على الدفتر وبالصوت</h3>}{J.map((j) => <div key={j.id} className="trv-j"><button type="button" aria-expanded={job === j.id} onClick={() => setJob(job === j.id ? '' : j.id)}><b>{j.k === 'book' ? 'دفتر' : j.k === 'rec' ? 'تسجيل صوتي' : 'كتابة'}</b><span>{j.t}</span></button>
          {job === j.id && <div className="trv-jb"><ol>{j.steps.map((z) => <li key={z} dir="auto"><Tx t={z} /></li>)}</ol>{j.ask && <ol className="q">{j.ask.map((z) => <li key={z} dir="auto">{z.replace('\n', '، ')}</li>)}</ol>}{j.text && <div className="trv-tx" dir={j.en ? 'ltr' : 'rtl'}>{j.text.split('\n').map((z) => <p key={z}>{z}</p>)}</div>}{!!j.sol.length && <p><b>الجواب (للمعلمة):</b> {j.sol.map((z) => <bdi key={z}><Tx t={z} /> </bdi>)}</p>}<Say R={R} goal={j.id} item="job" t={j.t} /></div>}</div>)}
      </div>}</section> })}{R.toast.node}</div>
}
/** رأي في شيء كامل (مثال، مهمة دفتر، درس): مناسب أو ملاحظة */
function Say({ R, goal, item, t, idea = null, ask = 'هل هذه المهمة مناسبة؟' }: { R: Revs; goal: string; item: string; t: string; idea?: number | null; ask?: string }) {
  const m = R.r.find((r) => r.mine && r.goal === goal && r.item === item), [w, setW] = useState(false), [note, setNote] = useState('')
  return <div className="trv-v"><b>{ask}</b><div className="trv-vb"><button type="button" className="v-ok" aria-pressed={m?.verdict === 'ok'} disabled={R.busy} onClick={() => R.save(goal, idea, item, m?.verdict === 'ok' ? 'none' : 'ok', { q: { t } })}>✓ مناسب</button><button type="button" className="v-swap" aria-pressed={m?.verdict === 'note'} disabled={R.busy} onClick={() => { setNote(m?.note ?? ''); setW(!w) }}>⚑ عندي ملاحظة</button></div>
    {m?.note && !w && <p className="trv-nt">{m.note}</p>}{m?.reply && <p className="trv-nt">رد الإدارة: {m.reply}</p>}
    {w && <form onSubmit={(e) => { e.preventDefault(); R.save(goal, idea, item, 'note', { note, q: { t } }).then((ok) => ok && setW(false)) }}><textarea className="input" rows={2} maxLength={500} required value={note} onChange={(e) => setNote(e.target.value)} aria-label="ملاحظتك" placeholder="ماذا نغيّر؟" /><button className="btn btn-primary btn-sm" disabled={R.busy}>احفظي الملاحظة</button></form>}</div>
}

type Step = { k: 'how'; idea: number } | { k: 'q'; idea: number; x: PoolQ; n: number } | { k: 'own'; r: Rev } | { k: 'end' }
type Part = 'kid' | 'top' | 'alt'
const qn = (n: number) => n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : `${num(n)} ${n <= 10 ? 'أسئلة' : 'سؤالًا'}`
const PART: Record<Part, { t: string; say: (n: number) => string }> = {
  kid: { t: 'أسئلة الطالب', say: (n) => `هذا كل ما يحلّه الطالب في هذا الهدف: ${qn(n)}. ومن أخطأ يأتيه سؤالان آخران على الفكرة نفسها.` },
  top: { t: 'للطالب المتميّز', say: () => 'أسئلة أصعب، تأتي مكان السؤال العادي لمن أجاب بلا خطأ. لا تزيد عدد أسئلته، والخطأ فيها لا يُحسب عليه.' },
  alt: { t: 'أسئلة بديلة', say: () => 'لا يحلّها الطالب كلها. تأتي مكان سؤال أخطأ فيه، أو تختلف بها الأسئلة من طالب إلى آخر.' },
}
/** ما يصل إلى الطالب فعلًا، بترتيب plan في skills/index.ts. وما بقي: للمتميّز أو بديل */
function split(p: Pool, star: boolean): Record<Part, { idea: number; x: PoolQ }[]> {
  const pl = p.ideas.flatMap((d, idea) => d.qs.map((x) => ({ idea, x })))
  if (pl.some((y) => y.x.at !== undefined)) return { kid: pl.filter((y) => y.x.at !== undefined).sort((a, b) => a.x.at! - b.x.at!), top: [], alt: pl.filter((y) => y.x.at === undefined) }
  const n = p.ideas.length, used = new Set<PoolQ>(), kid: { idea: number; x: PoolQ }[] = []
  const slots = star ? p.ideas.flatMap((_, i) => [[i, 1], [i, 0]]) : [...Array.from({ length: Math.max(4, n * 2) }, (_, i) => [n === 1 ? 0 : i >> 1, i % 2]), ...(n === 2 ? [[1, 1]] : [])].map(([i, f]) => [i, p.ideas[i].g1 ? 1 - f : f])
  // للخامس فما فوق: بعد أول اختيار تصنيف أو توصيل (form 5) مرة لكل فكرة، وبعد كتابتين «أيّ حل صحيح؟» (form 6). القاعدة نفسها في other (skills/index.ts)
  let ch = 0, wr = 0; const had: Record<number, number> = {}, pick = (k: string) => k === 'choice' || k === 'tf', typed = (k: string) => ['fill', 'num', 'text', 'set', 'col'].includes(k)
  for (const [idea, f] of slots) { const l = p.ideas[idea].qs.filter((x) => x.form < 2 && !used.has(x)), o = l.find((y) => y.form === f) ?? l[0]; if (!o) continue
    const k = o.q.kind, get = (form: number) => p.ideas[idea].qs.find((y) => !used.has(y) && y.form === form)
    const five = (had[idea] ?? 0) < (n < 2 ? 2 : 1) && ((pick(k) && ch >= 1) || (p.ideas[idea].v1 && typed(k) && wr >= 1)) ? get(5) : undefined, x = five ?? (typed(k) && wr >= 2 ? get(6) : undefined) ?? o
    if (five) had[idea] = (had[idea] ?? 0) + 1
    used.add(x); kid.push({ idea, x }); if (pick(x.q.kind) && x.form !== 6) ch++; wr = typed(x.q.kind) ? wr + 1 : 0 }
  const rest = p.ideas.flatMap((d, idea) => d.qs.filter((x) => !used.has(x)).map((x) => ({ idea, x }))), top = (x: PoolQ) => x.form === 2 || x.form === 4
  return { kid, top: rest.filter((y) => top(y.x)), alt: rest.filter((y) => !top(y.x)) }
}
/** الهدف كما يراه الطالب: مثال محلول ثم أسئلته وحدها، ثم اعتماد الهدف. وأسئلة المتميّز والبدائل كل منها في قسمه */
function GoalTrack({ g, R, onBack, next }: { g: Goal; R: Revs; onBack: () => void; next?: () => void }) {
  const [p, setP] = useState<Pool | null>(null), [err, setErr] = useState(''), [i, setI] = useState(0), [add, setAdd] = useState<number | null>(null), [part, setPart] = useState<Part>('kid')
  useEffect(() => { call<Pool>({ action: 't_pool', goal: g.id }, g.id).then(setP).catch((e) => setErr(e.message)) }, [g.id])
  const mine = R.r.filter((r) => r.goal === g.id), own = mine.filter((r) => r.verdict === 'add' && r.status !== 'undo')
  const S = useMemo(() => (p ? split(p, g.star) : null), [p, g.star])
  const L = useMemo<Step[]>(() => { if (!p || !S) return []; let at = -1; return [...S[part].flatMap(({ idea, x }, k): Step[] => { const h = part === 'kid' && idea !== at && !!p.ideas[idea].how; at = idea; return [...(h ? [{ k: 'how' as const, idea }] : []), { k: 'q', idea, x, n: k + 1 }] }), ...(part === 'alt' ? own.map((r) => ({ k: 'own' as const, r })) : []), { k: 'end' }] }, [p, S, part, own.length]) // eslint-disable-line react-hooks/exhaustive-deps
  if (err) return <><Head back="الدروس" onBack={onBack} title={g.t} /><Notice tone="warn">{err}</Notice></>
  if (!p || !S) return <LoadingState rows={4} />
  const s = L[Math.min(i, L.length - 1)], top = () => document.querySelector('.trv-pt')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), go = (k: number) => { setAdd(null); setI(k); top() }, open = (x: Part) => { setAdd(null); setPart(x); setI(0); top() }
  const of = (x: Step) => x.k === 'q' ? mine.find((r) => r.item === x.x.key && r.status !== 'undo')?.verdict : x.k === 'how' ? mine.find((r) => r.item === `how${x.idea}`)?.verdict : x.k === 'own' ? 'add' : mine.some((r) => r.item === 'goal') ? 'ok' : undefined
  const total = S[part].length, seen = L.filter((x) => x.k === 'q' && of(x)).length, idea = s.k === 'q' || s.k === 'how' ? s.idea : 0, approved = mine.some((r) => r.mine && r.item === 'goal')
  const parts = (['kid', 'top', 'alt'] as Part[]).filter((x) => x === 'kid' || S[x].length || (x === 'alt' && own.length)), size = (x: Part) => S[x].length + (x === 'alt' ? own.length : 0)
  return <div className="trv"><Head back="الدروس" onBack={onBack} title={g.t} sub={`عند الطالب: ${p.skill}`} />
    <div className="trv-pt" role="tablist" aria-label="أقسام الأسئلة">{parts.map((x) => <button key={x} type="button" role="tab" aria-selected={x === part} className={x} onClick={() => open(x)}><b>{PART[x].t}</b><small>{qn(size(x))}</small></button>)}</div>
    <p className="trv-say">{part === 'kid' && g.star ? `هدف إضافي، يُفتح للمتميّز وحده بعد إتقان الدرس: ${qn(size('kid'))}.` : PART[part].say(size(part))}</p>
    <nav className="trv-st" aria-label={PART[part].t}>{L.map((x, k) => { const v = of(x); return <button key={k} type="button" aria-current={k === i ? 'step' : undefined} className={`${x.k}${v ? ` v-${v}` : ''}`} aria-label={`${x.k === 'how' ? 'مثال' : x.k === 'q' ? `سؤال ${num(x.n)}` : x.k === 'own' ? 'سؤال مضاف' : 'اعتماد الهدف'}${v ? `، ${VN[v]}` : ''}`} onClick={() => go(k)}>{x.k === 'how' ? 'مثال' : x.k === 'q' ? num(x.n) : x.k === 'own' ? '+' : 'النهاية'}</button> })}</nav>
    {s.k !== 'end' && <p className="trv-id">{s.k === 'own' ? 'سؤال كتبته المعلمة' : <>الفكرة {num(idea + 1)} من {num(p.ideas.length)}: <b>{p.ideas[idea].n}</b></>}</p>}
    {s.k === 'how' && <><div className="trv-card pt-light"><small>المثال المحلول الذي يراه الطالب قبل أول سؤال</small><How h={p.ideas[s.idea].how!} /></div><Say key={s.idea} R={R} goal={g.id} item={`how${s.idea}`} idea={s.idea} t={p.ideas[s.idea].how![0]} ask="هل المثال واضح ومناسب؟" /></>}
    {s.k === 'q' && <Question key={s.x.key} g={g} p={p} s={s} R={R} onNext={() => go(i + 1)} />}
    {s.k === 'own' && <><div className="trv-card"><NewView q={s.r.new_q!} />{s.r.note && <p>{s.r.note}</p>}</div>{s.r.mine && <button type="button" className="btn btn-ghost btn-sm" disabled={R.busy} onClick={() => R.save(g.id, s.r.idea, s.r.item, 'none', {}, 'حُذف سؤالك')}>احذفي سؤالي</button>}</>}
    {s.k === 'end' && <div className="trv-card trv-end"><h3>{approved ? 'اعتمدتِ هذا الهدف ✓' : part === 'kid' ? 'انتهت أسئلة الطالب' : 'انتهى هذا القسم'}</h3><p>أعطيتِ رأيك في {num(seen)} من {num(total)}.{seen < total ? ' وما لم تكتبي رأيك فيه يبقى كما هو.' : ''}</p>
      <div className="trv-r">{approved ? <button type="button" className="btn btn-ghost" disabled={R.busy} onClick={() => R.save(g.id, null, 'goal', 'none', {}, 'أُلغي الاعتماد')}>ألغي الاعتماد</button> : <button type="button" className="btn btn-primary" disabled={R.busy} onClick={() => R.save(g.id, null, 'goal', 'ok', {}, 'اعتُمد الهدف')}>أعتمد هذا الهدف</button>}{next && <button type="button" className={approved ? 'btn btn-primary' : 'btn btn-ghost'} onClick={next}>الهدف التالي</button>}</div>
      {parts.length > 1 && <><p>وإن أردتِ المزيد (اختياري):</p><div className="trv-r">{parts.filter((x) => x !== part).map((x) => <button key={x} type="button" className="btn btn-ghost btn-sm" onClick={() => open(x)}>{PART[x].t}: {qn(size(x))}</button>)}</div></>}</div>}
    <div className="trv-r trv-nav">{i > 0 && <button type="button" className="btn btn-ghost" onClick={() => go(i - 1)}>السابق</button>}{s.k !== 'end' && <button type="button" className="btn btn-ghost" onClick={() => go(i + 1)}>التالي</button>}<button type="button" className="btn btn-ghost" aria-expanded={add !== null} onClick={() => setAdd(add === null ? idea : null)}>+ أضيفي سؤالًا</button></div>
    {add !== null && <div className="trv-card"><h3>سؤال جديد</h3><label className="trv-f">على أي فكرة؟<select className="input" value={add} onChange={(e) => setAdd(Number(e.target.value))}>{p.ideas.map((d, k) => <option key={k} value={k}>{d.n}</option>)}</select></label><QForm busy={R.busy} en={p.en} onSave={async (q, note) => { if (await R.save(g.id, add, `new:${crypto.randomUUID()}`, 'add', { new_q: q, note }, 'أُضيف سؤالك إلى الأسئلة البديلة، ويظهر للطلاب')) setAdd(null) }} /></div>}
    {R.toast.node}</div>
}
const How = ({ h }: { h: HowTo }) => <><p className="trv-qt" dir={dirOf(h[0])}><Tx t={h[0]} /></p><HowPic h={h} done /><ol>{h[1].map((x) => <li key={x}><Tx t={x} /></li>)}</ol><p>الجواب: <b dir={dirOf(h[2])}><Tx t={h[2]} /></b></p></>

const arn = (t: string) => t.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])
/** ما يُكتب كتابة. والباقي يعرضه ItemView كما عند الطالب */
const Ask = (p: Parameters<typeof AskIn>[0]) => <>{p.q.say && <Ear key={p.q.say} t={p.q.say} />}<AskIn {...p} /></>
function AskIn({ q, v, set, ver, en }: { q: PItem & { num?: boolean }; v: unknown; set: (v: unknown) => void; ver: Try | null; en: boolean }) {
  const fig = <>{q.m && <MathFig m={q.m} />}</>
  if (q.kind === 'set') return <>{fig}<label className="trv-f">اكتبي العناصر وبينها فاصلة<input className="input" disabled={!!ver} value={((v as string[] | undefined) ?? []).join('، ')} onChange={(e) => { const t = arn(e.target.value); set(t ? t.split(/[،,]\s?/) : undefined) }} /></label></>
  if (q.kind === 'num') return <>{fig}<input className="input trv-num" disabled={!!ver} inputMode="numeric" aria-label="الجواب" placeholder="اكتبي العدد" value={String(v ?? '')} onChange={(e) => set(arn(e.target.value.replace(/[^\d٠-٩]/g, '')).slice(0, 8) || undefined)} /></>
  if (q.kind === 'text') return <>{fig}<input className="input trv-num" dir={en ? 'ltr' : 'rtl'} disabled={!!ver} aria-label="الجواب" placeholder={en ? 'Write here' : 'اكتبي هنا'} value={String(v ?? '')} onChange={(e) => set(e.target.value || undefined)} /></>
  const sol = ver ? q.kind === 'shade' ? Array.from({ length: ver.solution as number }, (_, k) => k) : ver.solution : undefined
  return <ItemView en={en} q={q} v={ver && q.kind === 'shade' && v === undefined ? sol : v} set={set} verdict={ver ? { ok: ver.ok, solution: ver.solution } : null} />
}
const filled = (q: PItem, v: unknown) => ['set', 'num', 'text'].includes(q.kind) ? v !== undefined : complete(q, v)
const solT = (q: PItem, t: Try) => t.right ?? (q.kind === 'steps' ? stepsWords(q, t.solution) : q.kind === 'mark' || q.kind === 'chain' ? solWords(q, t.solution) : q.kind === 'tf' ? (t.solution ? 'صح' : 'خطأ') : q.kind === 'tap' ? q.m!.tap![t.solution as number] : q.kind === 'num' || q.kind === 'text' ? arn(String(t.solution)) : Array.isArray(t.solution) ? t.solution.join('، ') : '')
function Question({ g, p, s, R, onNext }: { g: Goal; p: Pool; s: Extract<Step, { k: 'q' }>; R: Revs; onNext: () => void }) {
  const q = s.x.q, d = p.ideas[s.idea], [v, setV] = useState<unknown>(), [t, setT] = useState<Try | null>(null), [busy, setBusy] = useState(false), [f, setF] = useState<'swap' | 'edit' | 'off' | null>(null), [note, setNote] = useState('')
  const all = R.r.filter((r) => r.goal === g.id && r.item === s.x.key), m = all.find((r) => r.mine), others = all.filter((r) => !r.mine)
  const run = async (show: boolean) => { setBusy(true); try { setT(await call<Try>({ action: 't_try', goal: g.id, idea: s.idea, key: s.x.key, value: v ?? null, show }, g.id)) } catch (e) { R.toast.fail(e) } finally { setBusy(false) } }
  const cut = { t: q.q }, put = async (x: Verdict | 'none', o: { note?: string; new_q?: NewQ } = {}, ok?: string) => { if (await R.save(g.id, s.idea, s.x.key, x, { ...o, q: cut }, ok)) { setF(null); if (x === 'ok') onNext() } }
  const dir = p.en ? 'ltr' : 'rtl', hint = t ? '' : toolHint(q)
  return <>
    <div className="trv-card pt-light">{FORM[s.x.form] && <small>{FORM[s.x.form]}</small>}{p.passage && <Passage p={p.passage} en={p.en} />}
      <p className="trv-qt" dir={dir}><Tx t={q.q} /></p><Hear t={q.hear} /><Arq key={s.x.key} t={q.arq} open={q.arqOpen} />{hint && <p className="trv-hint">{hint}</p>}
      <div dir={dir}><Ask q={q} v={v} set={setV} ver={t} en={p.en} /></div>
      {t ? <div className={`trv-fb${t.ok ? '' : ' no'}`} aria-live="polite">{v !== undefined && <b>{t.ok ? 'إجابة صحيحة' : 'إجابة خاطئة، ويقال للطالب:'}</b>}{solT(q, t) && (!t.ok || v === undefined) && <p>الجواب: <b dir="auto"><Tx t={solT(q, t)} /></b></p>}<p><Tx t={t.why} /></p>{t.more && <p><Tx t={t.more} /></p>}<button type="button" className="btn btn-ghost btn-sm" onClick={() => { setT(null); setV(undefined) }}>أعيدي المحاولة</button></div>
        : <div className="trv-r"><button type="button" className="btn btn-primary" disabled={busy || !filled(q, v)} onClick={() => run(false)}>تأكيد</button><button type="button" className="btn btn-ghost" disabled={busy} onClick={() => { setV(undefined); run(true) }}>أظهري الجواب</button></div>}</div>
    <div className="trv-v"><b>ما رأيك في هذا السؤال؟</b>{!d.all && <small>هذا نموذج: أعداده أو كلماته تتغيّر في كل مرة. رأيك يشمل النوع كله، فاكتبي ما تريدين تغييره.</small>}
      <div className="trv-vb"><button type="button" className="v-ok" aria-pressed={m?.verdict === 'ok'} disabled={R.busy} onClick={() => put(m?.verdict === 'ok' ? 'none' : 'ok')}>✓ مناسب</button><button type="button" className="v-swap" aria-pressed={m?.verdict === 'swap'} disabled={R.busy} onClick={() => { setNote(m?.note ?? ''); setF(f === 'swap' ? null : 'swap') }}>⚑ يُستبدل</button><button type="button" className="v-edit" aria-pressed={m?.verdict === 'edit'} disabled={R.busy} onClick={() => setF(f === 'edit' ? null : 'edit')}>✎ أعدّله</button><button type="button" className="v-off" aria-pressed={m?.verdict === 'off'} disabled={R.busy} onClick={() => { setNote(m?.note ?? ''); setF(f === 'off' ? null : 'off') }}>✕ يُحذف</button></div>
      {(f === 'swap' || f === 'off') && <form onSubmit={(e) => { e.preventDefault(); put(f, { note }, f === 'off' ? 'لن يظهر هذا السؤال للطلاب' : 'سُجّل، ويأتي مكانه سؤال بديل للطلاب') }}><textarea className="input" rows={2} maxLength={500} value={note} required={!d.all} onChange={(e) => setNote(e.target.value)} aria-label="السبب" placeholder={f === 'off' ? 'لماذا نحذفه؟ (اختياري)' : 'ماذا تقترحين مكانه؟ (اختياري)'} /><button className="btn btn-primary btn-sm" disabled={R.busy}>{f === 'off' ? 'احذفيه' : 'اطلبي استبداله'}</button></form>}
      {f === 'edit' && <QForm busy={R.busy} en={p.en} from={m?.new_q ?? { k: q.kind === 'tf' ? 'tf' : q.kind === 'text' ? 'text' : 'choice', q: q.q, o: q.options ? [...q.options.filter((x) => x.t === t?.right), ...q.options.filter((x) => x.t !== t?.right)].map((x) => x.t) : undefined }} sure={q.kind === 'choice' && !t && !m?.new_q} onSave={(n, nt) => put('edit', { new_q: n, note: nt }, 'حُفظ التعديل، ويظهر للطلاب بدل القديم')} />}
      {m && m.verdict !== 'ok' && !f && <div className="trv-mine"><b>{VN[m.verdict]}{m.status === 'done' ? '، عولج' : m.status === 'undo' ? '، لم تعتمده الإدارة' : ''}</b>{m.note && <p>{m.note}</p>}{m.new_q && <NewView q={m.new_q} />}{m.reply && <p>رد الإدارة: {m.reply}</p>}<button type="button" className="btn btn-ghost btn-sm" disabled={R.busy} onClick={() => put('none', {}, 'أُلغي رأيك')}>ألغي هذا الرأي</button></div>}
      {others.map((r) => <p key={r.id} className="trv-nt">{r.name}: {VN[r.verdict]}{r.note ? `، ${r.note}` : ''}</p>)}</div></>
}
/** كتابة سؤال: اختيار، أو صح وخطأ، أو يكتب الجواب */
function QForm({ from, onSave, busy, en, sure }: { from?: Partial<NewQ>; onSave: (q: NewQ, note: string) => void; busy: boolean; en: boolean; sure?: boolean }) {
  const [k, setK] = useState<NewQ['k']>(from?.k ?? 'choice'), [q, setQ] = useState(from?.q ?? ''), [o, setO] = useState(() => [...(from?.o ?? []), '', '', ''].slice(0, Math.max(3, from?.o?.length ?? 0))), [a, setA] = useState(from?.a), [e, setE] = useState(from?.e ?? ''), dir = en ? 'ltr' : 'rtl'
  return <form className="trv-form" onSubmit={(x) => { x.preventDefault(); const l = o.map((y) => y.trim()).filter(Boolean); onSave({ k, q: q.trim(), ...(k === 'choice' ? { o: l } : { a: k === 'tf' ? a !== false : String(a ?? '').trim() }), ...(e.trim() ? { e: e.trim() } : {}) }, '') }}>
    <div className="chips">{([['choice', 'اختيار من متعدد'], ['tf', 'صح أو خطأ'], ['text', 'يكتب الجواب']] as const).map(([x, t]) => <button key={x} type="button" className="mg-pick mg-chip" aria-pressed={k === x} onClick={() => { setK(x); setA(undefined) }}>{t}</button>)}</div>
    <label className="trv-f">السؤال<textarea className="input" rows={2} required minLength={3} maxLength={400} dir={dir} value={q} onChange={(x) => setQ(x.target.value)} /></label>
    {k === 'choice' && <>{sure && <small>اكتبي الجواب الصحيح في الخانة الأولى.</small>}{o.map((x, i) => <label key={i} className="trv-f">{i ? `جواب خاطئ ${num(i)}` : 'الجواب الصحيح'}<input className="input" required={i < 2} maxLength={160} dir={dir} value={x} onChange={(y) => setO(o.map((z, j) => (j === i ? y.target.value : z)))} /></label>)}</>}
    {k === 'tf' && <div className="chips"><button type="button" className="mg-pick mg-chip" aria-pressed={a !== false} onClick={() => setA(true)}>الجملة صحيحة</button><button type="button" className="mg-pick mg-chip" aria-pressed={a === false} onClick={() => setA(false)}>الجملة خاطئة</button></div>}
    {k === 'text' && <label className="trv-f">الجواب الصحيح، كما يكتبه الطالب<input className="input" required maxLength={160} dir={dir} value={String(a ?? '')} onChange={(x) => setA(x.target.value)} /><small><b>انتبهي:</b> النظام يقارن جواب الطالب بهذا الجواب حرفًا بحرف. استعمليه لكلمة أو كلمتين لهما كتابة واحدة، مثل: مفرد «أبواب». أما الفكرة العامة والرأي والسبب، فاجعليها «اختيار من متعدد».</small></label>}
    <label className="trv-f">الشرح الذي يراه الطالب إذا أخطأ (اختياري)<input className="input" maxLength={400} value={e} onChange={(x) => setE(x.target.value)} /></label>
    <button className="btn btn-primary" disabled={busy}>احفظي السؤال</button></form>
}

interface Brief { id: string; stage: number; title: string; ready?: boolean }
/** الحساب الذهني وبرامج القراءة والكتابة والإملاء والقواعد: كل الدروس مفتوحة، والرأي على الدرس */
function ExtraTrack({ t, onBack }: { t: string; onBack: () => void }) {
  const R = useRevs(t), [l, setL] = useState<Brief[] | null>(t === 'mental' ? MM.map((m) => ({ id: String(m.n), stage: m.level, title: m.title })) : null), [err, setErr] = useState(''), [open, setOpen] = useState<Brief | null>(null), [play, setPlay] = useState<ReactNode>(null), [busy, setBusy] = useState(false), prog = t.slice(2) as Prog, lang = t.slice(2) as 'ar' | 'en', read = t.startsWith('rd')
  const fn = async <T,>(f: string, body: Record<string, unknown>) => { const { data, error } = await supabase!.functions.invoke(f, { body }); if (error || data?.error) throw new Error(data?.error ?? 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.'); return data as T }
  useEffect(() => { if (t === 'mental') return; (read ? fn<{ lessons: Record<string, Brief[]> }>('reading', { action: 't_home' }).then((x) => x.lessons[lang]) : fn<{ lessons: Brief[] }>(progFn(prog, { action: 't_home' }), { action: 't_home' }).then((x) => x.lessons)).then(setL).catch((e) => setErr(e.message)) }, [t]) // eslint-disable-line react-hooks/exhaustive-deps
  const go = async (b: Brief) => { if (t === 'mental') { setOpen(b); setPlay(<Mental key={b.id} n={Number(b.id)} />); window.scrollTo(0, 0); return } setBusy(true); try { const body = { action: 't_lesson', lesson: b.id }, x = await fn<{ lesson: unknown }>(read ? 'reading' : progFn(prog, body), body), out = () => setPlay(null); setOpen(b); setPlay(<div className="rpl-full rpl-try"><p className="rpl-tag">تجربة: ترى الدرس كما يراه الطالب، ولا يُحفظ شيء</p>{read ? <ReadPlay key={b.id} l={x.lesson as RLesson} gate={false} api={{ done: async (d) => d.pct >= 80 && d.read !== 'weak', send: async () => {} }} onExit={out} /> : <ProgPlay key={b.id} l={x.lesson as PLesson} api={{ done: async (d) => d.pct >= 80, text: async () => {} }} onExit={out} />}</div>); window.scrollTo(0, 0) } catch (e) { R.toast.fail(e) } finally { setBusy(false) } }
  if (err) return <><Head back="المسارات" onBack={onBack} title={XN[t]} /><Notice tone="warn">{err}</Notice></>
  if (!l) return <LoadingState rows={4} />
  if (open) return <div className="trv"><Head back="الدروس" onBack={() => { setOpen(null); setPlay(null); window.scrollTo(0, 0) }} title={open.title} sub={XN[t]} />{play ?? <button type="button" className="btn btn-ghost" onClick={() => go(open)}>افتحي الدرس مرة أخرى</button>}<Say key={open.id} R={R} goal={open.id} item="lesson" t={open.title} ask="ما رأيك في هذا الدرس؟ اكتبي رقم السؤال إن كانت الملاحظة على سؤال." />{R.toast.node}</div>
  const v = (id: string) => R.r.find((r) => r.goal === id && r.status !== 'undo')?.verdict
  return <div className="trv"><Head back="المسارات" onBack={onBack} title={XN[t]} />{[...new Set(l.map((x) => x.stage))].map((s) => <section key={s} className="trv-l"><h3>{t === 'mental' ? 'المستوى' : 'الدرجة'} {num(s)}</h3><div className="trv-gs">{l.filter((x) => x.stage === s).map((x) => <button key={x.id} type="button" className={v(x.id) === 'ok' ? 'ok' : ''} disabled={busy} onClick={() => go(x)}><i aria-hidden="true">{v(x.id) === 'ok' ? '✓' : v(x.id) ? '⚑' : ''}</i><span><b dir="auto">{x.title}</b></span><em>جرّبيه</em></button>)}</div></section>)}{R.toast.node}</div>
}
function Mental({ n }: { n: number }) {
  const S = MM.find((m) => m.n === n)!, [l, setL] = useState(() => Array.from({ length: 8 }, () => S.gen())), [v, setV] = useState<Record<number, string>>({}), [on, setOn] = useState(false)
  return <div className="trv-card"><small>{S.tip.title}</small><ul className="trv-tip">{S.tip.lines.map((x) => <li key={x}>{x}</li>)}</ul><div className="trv-mm">{l.map((q, i) => { const a = compute(q), ok = Number((v[i] ?? '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))) === a && !!v[i]; return <label key={i} className={on ? (ok ? 'ok' : 'no') : ''}><span dir={q.text ? 'rtl' : 'ltr'}>{q.text ?? arn(q.op === 'ضعف' || q.op === 'نصف' ? `${q.op} ${q.a}` : `${q.b} ${q.op} ${q.a}`)}</span><input className="input" inputMode="numeric" value={v[i] ?? ''} disabled={on} onChange={(e) => setV({ ...v, [i]: arn(e.target.value.replace(/[^\d٠-٩]/g, '')) })} aria-label="الجواب" />{on && !ok && <b>{arn(String(a))}</b>}</label> })}</div>
    <div className="trv-r">{on ? <button type="button" className="btn btn-primary" onClick={() => { setL(Array.from({ length: 8 }, () => S.gen())); setV({}); setOn(false) }}>أسئلة أخرى</button> : <button type="button" className="btn btn-primary" onClick={() => setOn(true)}>صحّحي</button>}</div></div>
}
