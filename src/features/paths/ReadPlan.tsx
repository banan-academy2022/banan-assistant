/** 📖 برنامج القراءة للطاقم: تشغيله لكل صف، وأين وصل كل طالب، وسماع التسجيلات، وتجربة أي درس كما يراه الطالب. */
import { useCallback, useEffect, useState } from 'react'
import { EmptyState, LoadingState, Notice } from '../../components/ui'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { useToast } from '../../pages/admin/shared'
import { ReadPlay, STAGES } from './ReadPlay'
import type { RLesson } from './ReadPlay'
import { ReadCheck } from './GoalPlan'
import type { Rec } from './GoalPlan'

type G = 'ar' | 'en'
type Tr = 'base' | 'creative'
interface Brief { id: string; stage: number; kind: string; title: string; ready: boolean }
interface Home { mgr: boolean; lessons: Record<G, Brief[]>; classes: { id: number; name: string; grade: number | null; langs: G[]; on: Record<G, Tr | null> }[] }
interface Kid { id: number; name: string; track: Tr; placed: { stage: number } | null; start: string | null; now: { id: string; tries: number; weak: string[] } | null; done: number; total: number; last: string | null; today: number; help: boolean; marks: { id: string; mark: number }[] }
interface Cls { on: boolean; track: Tr; kids: Kid[]; wait: { student: number; name: string; lesson: string; secs: number; errs: number | null; why: string | null }[] }
const LN: Record<G, string> = { ar: 'العربي', en: 'الإنجليزي' }, TN: Record<Tr, string> = { base: 'القراءة المتدرّجة', creative: 'القراءة الإبداعية' }
async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase!.functions.invoke('reading', { body })
  if (error) throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.')
  if (data?.error) throw new Error(data.error)
  return data as T
}
export function ReadPlan() {
  const toast = useToast(), [h, setH] = useState<Home | null>(null), [err, setErr] = useState(''), [g, setG] = useState<G>('ar'), [cid, setCid] = useState(0), [c, setC] = useState<Cls | null>(null), [busy, setBusy] = useState(false)
  const [play, setPlay] = useState<RLesson | null>(null), [stage, setStage] = useState(0), [recs, setRecs] = useState<Record<string, Rec & { say?: string | null }>>({}), [redo, setRedo] = useState(''), [note, setNote] = useState(''), [move, setMove] = useState(0)
  const home = useCallback(() => call<Home>({ action: 't_home' }).then((x) => { setH(x); return x }).catch((e) => { setErr(e.message); return null }), [])
  useEffect(() => { home().then((x) => { if (!x) return; const f = x.classes.find((k) => k.on.ar || k.on.en) ?? x.classes.find((k) => /تجريبي/.test(k.name)) ?? x.classes[0]; setCid(f?.id ?? 0); if (f && !f.on.ar && f.on.en) setG('en') }) }, [home])
  const cls = h?.classes.find((k) => k.id === cid)
  useEffect(() => { if (!cid || !cls?.langs.includes(g)) return; let on = true; setC(null); call<Cls>({ action: 't_class', class: cid, lang: g }).then((x) => { if (on) setC(x) }).catch((e) => { if (on) setErr(e.message) }); return () => { on = false } }, [cid, g]) // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (b: Record<string, unknown>, ok: string) => { setBusy(true); try { setC(await call<Cls>({ ...b, class: cid, lang: g })); toast.ok(ok); if (b.action === 't_set') home(); return true } catch (e) { toast.fail(e); return false } finally { setBusy(false) } }
  const open = async (id: string) => { setBusy(true); try { setPlay((await call<{ lesson: RLesson }>({ action: 't_lesson', lesson: id })).lesson); window.scrollTo(0, 0) } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!h) return <LoadingState rows={4} />
  if (play) return <div className="ps"><div className="rpl-full rpl-try"><p className="rpl-tag">تجربة: ترى الدرس كما يراه الطالب، ولا يُحفظ شيء</p><ReadPlay key={play.id} l={play} gate={false} api={{ done: async (d) => d.pct >= 80 && d.read !== 'weak', send: async () => {} }} onExit={() => setPlay(null)} /></div></div>
  if (!h.classes.length) return <EmptyState title="لم يُشغَّل برنامج القراءة لصفوفك بعد" />
  const T = (id: string) => h.lessons[g].find((l) => l.id === id)?.title ?? id, sn = (s: number) => `الدرجة ${num(s)}: ${STAGES[g][s - 1]}`
  return <div className="ps">
    <div className="chips">{(['ar', 'en'] as G[]).map((x) => <button key={x} type="button" className="mg-pick mg-chip" aria-pressed={g === x} onClick={() => { setG(x); setStage(0) }}>{LN[x]}</button>)}</div>
    <div className="chips">{h.classes.map((k) => <button key={k.id} type="button" className="mg-pick mg-chip" aria-pressed={k.id === cid} onClick={() => setCid(k.id)}>{k.name}{k.on[g] ? ' ✓' : ''}</button>)}</div>
    {cls && !cls.langs.includes(g) ? <EmptyState title={`قراءة ${LN[g]} لهذا الصف عند معلمة أخرى`} /> : !c ? <LoadingState rows={3} /> : <>
      <section className="ps-say"><b>{cls?.name}: {c.on ? `${TN[c.track]} تعمل` : 'البرنامج متوقف'}</b><p>{c.on ? 'أول مرة يقرأ الطالب قليلًا فيعرف النظام من أين يبدأ. ثم درسان في اليوم على الأكثر، ولا ينفتح درس قبل إتقان ما قبله.' : 'عند تشغيله يظهر للطلاب في مهام اليوم.'}</p>
        {h.mgr && (c.on ? <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act({ action: 't_set', on: false, track: c.track }, 'توقف البرنامج، وبقي ما أنجزوه محفوظًا')}>أوقفه لهذا الصف</button> : <button type="button" className="btn btn-primary" disabled={busy} onClick={() => act({ action: 't_set', on: true, track: 'base' }, 'اشتغل البرنامج')}>شغّله لهذا الصف</button>)}</section>
      {c.wait.length > 0 && <section className="ps-st gp gp-in"><h3>تسجيلات تنتظر سماعك</h3>{c.wait.map((w) => { const k = `${w.student}${w.lesson}`, r = recs[k]; return <div key={k} className="gp-w"><span><b>{w.name}</b><small className="muted"> {T(w.lesson)}{w.errs !== null ? w.why === 'errs' ? '، توقف لكثرة الأخطاء' : `، أخطاء ${num(w.errs)}` : ''}</small></span>
        <div>{!r && <button type="button" className="btn btn-ghost btn-sm" onClick={() => call<Rec>({ action: 't_listen', class: cid, lang: g, student: w.student, lesson: w.lesson }).then((x) => setRecs((o) => ({ ...o, [k]: x }))).catch((e) => toast.fail(e))}>استمعي</button>}<button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => { setNote(''); setRedo(redo === k ? '' : k) }}>يعيده</button></div>
        {r && <audio controls src={r.url} />}{r?.read && r.text && <ReadCheck r={r.read} text={r.text} en={r.en} busy={busy} onOk={(bad, mark) => act({ action: 't_ok', student: w.student, lesson: w.lesson, bad, mark }, 'اعتُمدت')} />}
        {redo === k && <form onSubmit={(e) => { e.preventDefault(); act({ action: 't_redo', student: w.student, lesson: w.lesson, note }, 'عاد إلى الطالب').then((ok) => ok && setRedo('')) }}><input className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} aria-label="ملاحظة للطالب" placeholder="ماذا يصحّح؟ (اختياري)" /><button className="btn btn-primary btn-sm" disabled={busy}>أعيديه إليه</button></form>}</div> })}</section>}
      {c.on && <section className="ps-st"><h3>أين وصلوا؟</h3><ul className="rpl-l">{c.kids.map((k) => { const s = Number((k.now?.id ?? k.start ?? '').slice(1).split('.')[0]) || 0; return <li key={k.id}><span><b>{k.name}</b><small className="muted">{!k.start ? 'لم يقرأ قراءة البداية بعد' : k.now ? `${s ? sn(s) : ''}، درس «${T(k.now.id)}»` : 'أنهى البرنامج'}{k.today ? `، أنجز اليوم ${num(k.today)}` : ''}</small>
          {k.help && <small>يحتاج إلى مساعدتك: أعاد الدرس {num(k.now!.tries)} مرات{k.now!.weak.length ? `، وتصعب عليه: ${k.now!.weak.slice(0, 5).join('، ')}` : ''}</small>}{k.marks.length > 0 && <small className="muted">علامات القراءة: {k.marks.map((m) => `${T(m.id)} ${num(m.mark)}`).join('، ')}</small>}</span>
        <span className="rpl-k"><span className="rpl-bar" role="img" aria-label={`أنجز ${k.done} من ${k.total}`}><i style={{ width: `${k.total ? (k.done / k.total) * 100 : 0}%` }} /></span><button type="button" className="btn btn-ghost btn-sm" aria-expanded={move === k.id} onClick={() => setMove(move === k.id ? 0 : k.id)}>غيّر درجته</button></span>
        {move === k.id && <div className="rpl-k">{STAGES[g].map((_, i) => { const f = h.lessons[g].find((l) => l.stage === i + 1)!; return <button key={f.id} type="button" className="mg-pick mg-chip" aria-pressed={k.start === f.id} disabled={busy} onClick={() => act({ action: 't_start', student: k.id, lesson: f.id }, 'تغيّرت درجة البداية').then(() => setMove(0))}>{sn(i + 1)}</button> })}{k.start && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act({ action: 't_start', student: k.id, lesson: null }, 'سيقرأ قراءة البداية من جديد').then(() => setMove(0))}>أعد قراءة البداية</button>}</div>}</li> })}</ul></section>}
    </>}
    <section className="ps-st"><h3>درجات البرنامج: جرّبها كما يراها الطالب</h3>{STAGES[g].map((_, i) => { const L = h.lessons[g].filter((l) => l.stage === i + 1), w = L.filter((l) => !l.ready).length; return <div key={i} className="gp"><button type="button" className="gp-h" aria-expanded={stage === i + 1} onClick={() => setStage(stage === i + 1 ? 0 : i + 1)}><span className="sq-n" aria-hidden="true">{i === 7 ? '★' : num(i + 1)}</span><span><b>{STAGES[g][i]}</b><small className="muted">{num(L.length)} دروس{w ? `، بقي صوت ${w === L.length ? 'دروسها' : num(w)}` : ''}</small></span></button>
      {stage === i + 1 && <ul className="rpl-l">{L.map((l) => <li key={l.id}><span><b dir="auto">{l.title}</b>{!l.ready && <small className="muted">صوته النموذجي قيد التجهيز، فلا يصل إلى الطلاب بعد</small>}</span><button type="button" className="btn btn-ghost btn-sm" disabled={busy || (!l.ready && l.kind === 'sent')} onClick={() => open(l.id)}>جرّبه</button></li>)}</ul>}</div> })}</section>
    {toast.node}</div>
}
