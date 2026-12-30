/** برامج الكتابة والإملاء والقواعد للطاقم: تشغيل لكل صف، وأين وصل كل طالب، وما كتبه، وتجربة أي درس كما يراه الطالب. */
import { useCallback, useEffect, useState } from 'react'
import { EmptyState, LoadingState, Notice } from '../../components/ui'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { useToast } from '../../pages/admin/shared'
import { SkillPlan, useSkillTabs } from './Pilot'
import type { SkillTab } from './Pilot'
import { ReadPlan } from './ReadPlan'
import { VocabPlan } from './VocabPlan'
import { ListenPlan } from './ListenPlan'
import { PNAME, PROGS, PSTAGES, ProgPlace, ProgPlay, progFn } from './ProgPlay'
import type { PLesson, PStep, Prog, ProgApi } from './ProgPlay'

interface Home { mgr: boolean; lessons: { id: string; stage: number; title: string; /** لأي صفوف */ lv?: string }[]; classes: { id: number; name: string; on: boolean }[] }
interface Kid { id: number; name: string; start: string | null; now: { id: string; tries: number; weak: string[] } | null; done: number; total: number; today: number; help: { id: string; weak: string[] }[] }
interface Cls { on: boolean; /** دروس هذا الصف */ ids?: string[]; kids: Kid[]; wait: { student: number; name: string; lesson: string; parts: { l: string; t: string }[] }[] }
const API: ProgApi = { done: async (d) => d.pct >= 80, text: async () => {} }
async function call<T>(g: Prog, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase!.functions.invoke(progFn(g, body), { body })
  if (error) throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.')
  if (data?.error) throw new Error(data.error)
  return data as T
}
type PView = 'read' | 'voc' | 'listen' | Prog | SkillTab
const isProg = (v: PView): v is Prog => (PROGS as PView[]).includes(v)
/** تبويب «البرامج»: كل ما هو خارج دروس الكتاب، في مكان واحد */
export function Programs({ manager, first = 'read' }: { manager: boolean; first?: PView }) {
  const [v, setV] = useState<PView>(first), { d, tabs, has } = useSkillTabs(manager)
  const chip = (k: PView, t: string) => <button key={k} type="button" className="mg-pick mg-chip" aria-pressed={v === k} onClick={() => setV(k)}>{t}</button>
  return <><div className="chips pg-top">{chip('read', 'القراءة')}{chip('w', 'الكتابة')}{chip('d', 'الإملاء')}{chip('g', 'القواعد')}{chip('f', 'فهم المقروء')}{chip('m', 'حل المسائل')}{chip('voc', 'كلمات الإنجليزية')}{chip('listen', 'السماع بالإنجليزية')}{tabs.map(([k, t]) => chip(k, t))}</div>
    {v === 'read' ? <ReadPlan /> : v === 'voc' ? <VocabPlan /> : v === 'listen' ? <ListenPlan /> : isProg(v) ? <ProgPlan key={v} g={v} /> : d && tabs.some(([k]) => k === v) ? <SkillPlan k={v} d={d} manager={manager} access={v !== 'talk' && v !== 'course' && has(v)} /> : <LoadingState rows={3} />}</>
}
function ProgPlan({ g }: { g: Prog }) {
  const toast = useToast(), [h, setH] = useState<Home | null>(null), [err, setErr] = useState(''), [cid, setCid] = useState(0), [c, setC] = useState<Cls | null>(null), [busy, setBusy] = useState(false), [play, setPlay] = useState<PLesson | null>(null), [place, setPlace] = useState(false), [stage, setStage] = useState(0), [note, setNote] = useState(''), [redo, setRedo] = useState(''), [move, setMove] = useState(0)
  const home = useCallback(() => call<Home>(g, { action: 't_home' }).then((x) => { setH(x); return x }).catch((e) => { setErr(e.message); return null }), [g])
  useEffect(() => { home().then((x) => { if (x) setCid((x.classes.find((k) => k.on) ?? x.classes.find((k) => /تجريبي/.test(k.name)) ?? x.classes[0])?.id ?? 0) }) }, [home])
  useEffect(() => { if (!cid) return; let on = true; setC(null); call<Cls>(g, { action: 't_class', class: cid }).then((x) => { if (on) setC(x) }).catch((e) => { if (on) setErr(e.message) }); return () => { on = false } }, [cid, g])
  const act = async (b: Record<string, unknown>, ok: string) => { setBusy(true); try { setC(await call<Cls>(g, { ...b, class: cid })); toast.ok(ok); if (b.action === 't_set') home(); return true } catch (e) { toast.fail(e); return false } finally { setBusy(false) } }
  const open = async (id: string) => { setBusy(true); try { setPlay((await call<{ lesson: PLesson }>(g, { action: 't_lesson', lesson: id })).lesson); window.scrollTo(0, 0) } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!h) return <LoadingState rows={4} />
  if (play || place) return <div className="ps"><div className="rpl-full rpl-try"><p className="rpl-tag">تجربة: ترى الدرس كما يراه الطالب، ولا يُحفظ شيء</p>{play ? <ProgPlay key={play.id} l={play} api={API} onExit={() => setPlay(null)} /> : <ProgPlace g={g} grade={7} api={API} get={(s) => call<{ stage: number; steps: PStep[]; tx?: PLesson['tx'] }>(g, { action: 't_probe', stage: s })} onDone={async (s) => { toast.ok(`يبدأ من الدرجة ${num(s)}: ${PSTAGES[g][s - 1]}`) }} onExit={() => setPlace(false)} />}</div>{toast.node}</div>
  if (!h.classes.length) return <EmptyState title={`لم يُشغَّل برنامج ${PNAME[g]} لصفوفك بعد`} />
  const T = (id: string) => h.lessons.find((l) => l.id === id)?.title ?? id, sn = (s: number) => `الدرجة ${num(s)}: ${PSTAGES[g][s - 1]}`, name = h.classes.find((k) => k.id === cid)?.name
  return <div className="ps">
    <div className="chips">{h.classes.map((k) => <button key={k.id} type="button" className="mg-pick mg-chip" aria-pressed={k.id === cid} onClick={() => setCid(k.id)}>{k.name}{k.on ? ' ✓' : ''}</button>)}</div>
    {!c ? <LoadingState rows={3} /> : <>
      <section className="ps-say"><b>{name}: {c.on ? `برنامج ${PNAME[g]} يعمل` : 'البرنامج متوقف'}</b><p>{c.on ? 'أول مرة يجيب الطالب عن أسئلة قصيرة فيعرف النظام من أين يبدأ. ثم درس في اليوم. وإن عمل للصف أكثر من برنامج (كتابة، إملاء، قواعد، فهم المقروء، حل المسائل) تناوبت: كل يوم واحد منها. ولا ينفتح درس قبل إتقان ما قبله.' : 'عند تشغيله يظهر للطلاب في مهام اليوم.'}</p>
        {h.mgr && (c.on ? <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act({ action: 't_set', on: false }, 'توقف البرنامج، وبقي ما أنجزوه محفوظًا')}>أوقفه لهذا الصف</button> : <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act({ action: 't_set', on: true }, 'اشتغل البرنامج')}>شغّله لهذا الصف</button>)}</section>
      {c.wait.length > 0 && <section className="ps-st gp gp-in"><h3>كتابات تنتظر قراءتك</h3>{c.wait.map((w) => { const k = `${w.student}${w.lesson}`; return <div key={k} className="gp-w"><span><b>{w.name}</b><small className="muted"> {T(w.lesson)}</small></span><p className="pg-text">{w.parts.map((p) => p.t).join(' ')}</p>
        {redo === k ? <form onSubmit={(e) => { e.preventDefault(); act({ action: 't_redo', student: w.student, lesson: w.lesson, note }, 'عادت إلى الطالب').then((ok) => ok && setRedo('')) }}><input className="input" value={note} maxLength={300} required onChange={(e) => setNote(e.target.value)} aria-label="ماذا يصحّح؟" placeholder="ماذا يصحّح؟ شيء أو شيئان" /><button className="btn btn-primary btn-sm" disabled={busy}>أعيديها إليه</button></form>
          : <div><button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => act({ action: 't_ok', student: w.student, lesson: w.lesson }, 'اعتُمدت')}>كتابة جيدة</button><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { setNote(''); setRedo(k) }}>يعدّلها</button></div>}</div> })}</section>}
      {c.on && <section className="ps-st"><h3>أين وصلوا؟</h3><ul className="rpl-l">{c.kids.map((k) => <li key={k.id}><span><b>{k.name}</b><small className="muted">{!k.start ? 'لم يُجب عن أسئلة البداية بعد' : k.now ? `${sn(+k.now.id[1])}، درس «${T(k.now.id)}»` : 'أنهى البرنامج'}{k.today ? `، أنجز اليوم ${num(k.today)}` : ''}</small>
          {k.help.slice(0, 3).map((x) => <small key={x.id}>يحتاج إلى مساعدتك في «{T(x.id)}»{x.weak.length ? `، أخطأ في: ${x.weak.slice(0, 5).join('، ')}` : ''}</small>)}</span>
        <span className="rpl-k"><span className="rpl-bar" role="img" aria-label={`أنجز ${k.done} من ${k.total}`}><i style={{ width: `${k.total ? (k.done / k.total) * 100 : 0}%` }} /></span><button type="button" className="btn btn-ghost btn-sm" aria-expanded={move === k.id} onClick={() => setMove(move === k.id ? 0 : k.id)}>غيّر درجته</button></span>
        {move === k.id && <div className="rpl-k">{PSTAGES[g].map((_, i) => { const f = h.lessons.find((l) => l.stage === i + 1 && (!c.ids || c.ids.includes(l.id))); return f && <button key={f.id} type="button" className="mg-pick mg-chip" aria-pressed={k.start === f.id} disabled={busy} onClick={() => act({ action: 't_start', student: k.id, lesson: f.id }, 'تغيّرت درجة البداية').then(() => setMove(0))}>{sn(i + 1)}</button> })}{k.start && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act({ action: 't_start', student: k.id, lesson: null }, 'سيجيب عن أسئلة البداية من جديد').then(() => setMove(0))}>أعد أسئلة البداية</button>}</div>}</li>)}</ul></section>}
    </>}
    <section className="ps-st"><h3>درجات البرنامج: جرّبها كما يراها الطالب</h3><button type="button" className="btn btn-ghost btn-sm" onClick={() => setPlace(true)}>جرّب أسئلة البداية</button>{PSTAGES[g].map((_, i) => { const L = h.lessons.filter((l) => l.stage === i + 1); return <div key={i} className="gp"><button type="button" className="gp-h" aria-expanded={stage === i + 1} onClick={() => setStage(stage === i + 1 ? 0 : i + 1)}><span className="sq-n" aria-hidden="true">{num(i + 1)}</span><span><b>{PSTAGES[g][i]}</b><small className="muted">{num(L.length)} دروس{g === 'w' && i >= 6 ? `، تصل كتاباتها إليك${i === 7 ? '. وبعدها «التعبير المتدرّج»' : ''}` : ''}</small></span></button>
      {stage === i + 1 && <ul className="rpl-l">{L.map((l) => <li key={l.id}><span><b>{l.title}</b>{l.lv && <small className="muted">{l.lv}</small>}</span><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => open(l.id)}>جرّبه</button></li>)}</ul>}</div> })}</section>
    {toast.node}</div>
}
