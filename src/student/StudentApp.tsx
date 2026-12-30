/**
 * بنان للطلاب — واجهة الطالب على التابلت:
 * دخول باسم المستخدم وكلمة السر ← «الآن في الحصة» و«مهامي» ← حلّ سؤال بعد سؤال ← التصحيح التلقائي.
 */
import type { Session } from '@supabase/supabase-js'
import type { JSX } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Headphones, MapPin } from 'lucide-react'
import logoMark from '../assets/logo-mark.webp'

import { Vocab, vocList, vocNext } from './Vocab'
import type { VState } from './Vocab'
import { DEVICE, N, SND, api, emailOf, sb, setDevice, OUT, loginName, lux, plain, VIEW, viewReady } from './core'
import { Lit } from './Lit'
import { MentalMath } from './Mental'
import { Reading, readList, readName } from './Reading'
import type { RLang } from './Reading'
import { Program, progList, progStep, todayPrograms } from './Programs'
import type { PLang } from './Programs'
import { PSUBJ } from '../features/paths/ProgPlay'
import { Writing } from './Writing'
import { stageOf } from '../features/mental/stages'
import { LSEC_INFO } from '../features/lit/levels'
import type { LSec } from '../features/lit/levels'
import { Paths, levelName, pathsCall, setPilot } from './Paths'
import type { PList, PilotTask } from './Paths'
import { Spelling } from './Spelling'
import { Day, Progress } from './Day'
import type { Done, Todo } from './Day'
import { Talk } from './Talk'
import { NoteView } from '../features/paths/Note'
import { ExamList, ExamPlan, examCall, inner as examInner, left as examLeft } from './ExamPlan'
import { daysTo } from '../features/paths/exam'
import type { Exam } from './ExamPlan'
import { Recall, recallCall, unit } from './Recall'
import type { RecallDay, RQ } from './Recall'
import type { Fixed } from './Day'
import { Road } from './Road'
import type { NextTask } from './SkillShell'
import { Listening, listenState } from './Listening'
import type { LState } from './Listening'
import type { WStep } from './Way'
import { loadBooks } from './BookTime'
import { BACK, Skill, SkillQuiz, SkillTicks, nextGoal, skillsCall, skillsList } from './Skills'
import type { SkillList } from './Skills'
import { Job } from './Job'
import { Act, Welcome, hasSeen, loadSeen } from './Guide'
import type { GKind } from './Guide'
import { Who, useTrainee } from './Trainee'
import { Badges, NotesList, RecRow, Recorder } from './Extras'
import type { Badge, RecTask, TNote } from './Extras'

const NEO = ['b1049']
interface Me { id: number; name: string; className: string; username: string; device?: string; tracks?: string[] }
interface Item { id: number; title: string; mode: 'live' | 'task'; opensAt: string; closesAt: string | null; timeLimit: number | null; state: 'open' | 'upcoming' | 'closed'; subject: string; kind: string; submitted: boolean; started: boolean; score?: number; max?: number; review?: boolean }
interface PQ { id: string; type: 'mcq' | 'tf' | 'fill' | 'text' | 'order' | 'match' | 'short' | 'pick' | 'dict'; say?: string; q: string; options?: string[]; items?: string[]; left?: string[]; right?: string[]; points: number; section?: string; stage?: string; paper?: boolean; img?: string }
interface Started { html?: string; finished?: boolean; done: false; title: string; mode: 'live' | 'task'; closesAt: string | null; questions: PQ[]; saved: Record<string, unknown>; passage: { title: string; text: string } | null; fresh: boolean }
interface Result { done: true; title: string; showResults: boolean; score?: number; max?: number; review?: boolean; detail?: Record<string, { ok: boolean | null }>; questions?: PQ[]; answers?: Record<string, unknown> }

export default function StudentApp() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    if (!sb) { setSession(null); return }
    viewReady.then(() => sb!.auth.getSession()).then(({ data }) => setSession(data.session)).catch(() => setSession(null))
    const { data: sub } = sb.auth.onAuthStateChange((e, s) => { if (!(VIEW && e === 'INITIAL_SESSION')) setSession(s) })
    return () => sub.subscription.unsubscribe()
  }, [])
  if (session === undefined) return <div className="sp-center"><span className="sp-spin" /></div>
  if (!session && VIEW) return <div className="sp-center" style={{ minHeight: '100vh' }}><p>لم يُفتح الحساب الافتراضي. أغلق هذه النافذة، ثم اضغط «ادخل» مرة أخرى.</p></div>
  if (!session) return <Login />
  loadSeen(session.user)
  return <Home key={session.user.id} />
}

function Login() {
  const [u, setU] = useState('')
  const [p, setP] = useState('')
  const [err, setErr] = useState('')
  const [out] = useState(() => { try { const x = sessionStorage.getItem(OUT); sessionStorage.removeItem(OUT); return !!x } catch { return false } })
  const [busy, setBusy] = useState(false)
  const [show, setShow] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!sb) return setErr('الموقع غير متصل بقاعدة البيانات.')
    const name = loginName(u)
    if (!/^(b\d{4}|t\d{2})$/.test(name)) return setErr('اسم المستخدم حرف b وبعده أربعة أرقام، مثل b1002. راجع بطاقتك.')
    setBusy(true); setErr('')
    let msg = ''
    try {
      const r = await Promise.race([sb.auth.signInWithPassword({ email: emailOf(u), password: plain(p) }), new Promise<null>((ok) => setTimeout(() => ok(null), 20000))])
      msg = r === null ? 'slow' : r.error ? r.error.message : ''
    } catch { msg = 'network' }
    setBusy(false)
    if (msg) setErr(msg === 'slow' ? 'الإنترنت بطيء. حاول مرة أخرى.' : /fetch|network|load failed/i.test(msg) ? 'لا يوجد إنترنت. تأكد من الاتصال، ثم حاول مرة أخرى.' : /rate|too many/i.test(msg) ? 'محاولات كثيرة. انتظر دقيقة، ثم حاول مرة أخرى.' : `لم يفتح الحساب ${name}. راجع الاسم وكلمة السر على بطاقتك. وإن لم يفتح، فاطلب المساعدة من معلمتك.`)
  }
  return (
    <div className="sp-login">
      <form className="sp-card" onSubmit={submit}>
        <img src={logoMark} alt="" width={84} height={84} />
        <h1>بنان للطلاب</h1>
        <p>{out && <><b>أُغلق حسابك على هذا الجهاز، أو تغيّرت كلمة السر. ادخل من جديد.</b><br /></>}انظر إلى بطاقتك، واكتب ما عليها هنا.</p>
        <label>اسم المستخدم<input dir="ltr" autoCapitalize="none" autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} placeholder="مثال: b1002" /></label>
        <label>كلمة السر<input dir="ltr" type={show ? 'text' : 'password'} inputMode="numeric" autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} /></label>
        <button type="button" className="sp-eye" onClick={() => setShow(!show)}>{show ? 'أخفِ كلمة السر' : 'أرني ما كتبت'}</button>
        {err && <div className="sp-err">{err}</div>}
        <button type="submit" className="sp-btn" disabled={busy || !u || !p}>{busy ? 'لحظة…' : 'دخول'}</button>
      </form>
    </div>
  )
}

function Home() {
  const [me, setMe] = useState<Me | null>(null)
  const [items, setItems] = useState<Item[] | null>(null)
  const [err, setErr] = useState(''), [slow, setSlow] = useState(false)
  useEffect(() => { const t = setTimeout(() => setSlow(true), 15000); return () => clearTimeout(t) }, [])
  const [open, setOpen] = useState<Item | null>(null)
  const [ask, setAsk] = useState<Item | null>(null)
  const [mm, setMm] = useState<boolean | string>(false)
  const [sp, setSp] = useState(false)
  const [lit, setLit] = useState<boolean | string>(false)
  const [wr, setWr] = useState<boolean | string>(false)
  const [talk, setTalk] = useState(0)
  const [paths, setPaths] = useState<PList>({ units: [], tasks: [] })
  const [pathU, setPathU] = useState<{ unit: number; station?: number; level?: string; then?: string } | null>(null)
  const [ready, setReady] = useState(false), [hello, setHello] = useState(!hasSeen('welcome'))
  const [skills, setSkills] = useState<SkillList | null>(null), [skill, setSkill] = useState<string | null>(null), [skJob, setSkJob] = useState<'book' | 'rec' | 'story'>('book'), [skQuiz, setSkQuiz] = useState<{ id: number; part: string; title: string } | null>(null)
  const [reads, setReads] = useState<RLang[]>([]), [rdg, setRdg] = useState<RLang | null>(null), [progs, setProgs] = useState<PLang[]>([]), [prg, setPrg] = useState<PLang | null>(null), [voc, setVoc] = useState<VState | null>(null), [vocOn, setVocOn] = useState<'' | 'go' | 'album'>(''), loadReads = useCallback(() => { vocList().then(setVoc).catch(() => {}); readList().then(setReads).catch(() => {}); progList().then(setProgs).catch(() => {}) }, [])
  const loadPaths = useCallback(() => { pathsCall<PList>({ action: 'list' }).then(async (x) => { setPilot(!!x.pilot); lux(!!x.pilot); if (x.pilot) await Promise.all([Promise.all([skillsList().catch(() => null), recallCall('list').catch(() => null)]).then(([k, r]) => { if (k) setSkills(k); if (r) setRc(r) }), examCall('list').then((y) => setExams(y.plans)).catch(() => {}), loadBooks()]); setPaths(x) }).catch(() => {}).finally(() => setReady(true)) }, [])
  const [rc, setRc] = useState<RecallDay | null>(null), [rcl, setRcl] = useState<{ list: RQ[]; title: string; mix?: boolean } | null>(null), [focus, setFocus] = useState(''), [lis, setLis] = useState<LState | null>(null), [lisOn, setLisOn] = useState(false), todoLine = useRef<Todo[]>([]), [road, setRoad] = useState(false) // صفحة «رحلتي»
  const [exams, setExams] = useState<Exam[]>([]), [exam, setExam] = useState<number | null>(null), loadExams = useCallback(() => { examCall('list').then((x) => setExams(x.plans)).catch(() => {}) }, [])
  const [hw, setHw] = useState<{ on: boolean; list: Hw[]; /** في المعاينة: واجبات الدفتر لا تظهر لطلاب هذا الصف */ hidden?: boolean } | null>(null)
  const loadHw = useCallback(() => { api<{ on: boolean; list: Hw[]; hidden?: boolean }>({ action: 'homework' }).then(setHw).catch(() => {}) }, [])
  const [recs, setRecs] = useState<RecTask[]>([])
  const [recOpen, setRecOpen] = useState<RecTask | null>(null)
  const [notes, setNotes] = useState<TNote[]>([])
  const [badges, setBadges] = useState<Badge[]>([])
  const loadExtras = useCallback(() => {
    api<RecTask[]>({ action: 'rec_list' }).then(setRecs).catch(() => {})
    api<TNote[]>({ action: 'notes' }).then(setNotes).catch(() => {})
    api<Badge[]>({ action: 'badges' }).then(setBadges).catch(() => {})
  }, [])
  // مهمة بمدة شخصية: ننبّه الطالب قبل أول فتح لأن العدّاد يبدأ فورًا
  const go = (i: Item) => { SND.tap(); if (i.timeLimit && !i.started && !i.submitted) setAsk(i); else setOpen(i) }
  const load = useCallback(async () => {
    try { const l = await api<Item[]>({ action: 'list' }); setItems(l); setErr('') } catch (e) { setErr(e instanceof Error ? e.message : String(e)) }
  }, [])
  useEffect(() => {
    api<Me>({ action: 'me' }).then(setMe).catch((e) => setErr(e.message))
    // جهاز الصفّ (آيباد/لاب توب) من إعدادات «لغتي المتقدّمة» للصفّ
    sb?.functions.invoke('lit', { body: { action: 'get' } }).then(({ data }) => { if (data?.cfg?.device) setDevice(data.cfg.device) }).catch(() => {})
    load()
    loadHw()
    loadExtras()
    loadPaths()
    loadReads()
    const t = setInterval(() => { if (!document.hidden) load() }, 12000) // تظهر أنشطة الحصة الجديدة تلقائيًا
    return () => clearInterval(t)
  }, [load, loadExtras, loadPaths, loadHw, loadReads])
  const pathKind = (l: string | null | undefined, unit: number | null): GKind => l === 'aloud' ? (paths.units.find((x) => x.id === unit)?.lang === 'en' ? 'aloudEn' : 'aloud') : l === 'learn' || l === 'quiz' ? l : 'round'
  const train = !!me?.className.startsWith('تدريب البرامج'), who = useTrainee(train)
  useEffect(() => { if (train && !who.me) { setMm(false); setSp(false); setWr(false); setLit(false) } }, [train, who.me])
  const demo = !!paths.pilot // صفحة «المطلوب الآن» والدليل: للصف التجريبي أولًا
  // وقت العمل على الجهاز، للمشرف والإدارة فقط. يُحسب والمهمة مفتوحة والطالب يعمل (لمس أو كتب خلال ٣ دقائق)
  const xm = exam !== null ? exams.find((x) => x.id === exam) : undefined, doing = !demo ? '' : xm ? `امتحان ${xm.subj}` : skill ? (skill[0] === 'd' ? 'الواجبات' : unit(skill).subj) : rcl ? unit(rcl.list[0]?.goal ?? 'b1').subj : skQuiz ? unit(skQuiz.part).subj : mm ? 'الحساب الذهني' : talk ? 'محادثة الإنجليزية' : rdg ? readName(rdg) : prg ? prg.name : vocOn === 'go' ? 'كلماتي بالإنجليزية' : recOpen || open ? 'الواجبات' : wr ? 'التعبير' : ''
  useEffect(() => {
    if (!doing) return
    let last = Date.now(), at = Date.now(); const hit = () => { last = Date.now() }, ev = ['pointerdown', 'keydown', 'scroll'] as const
    const send = () => { const s = Math.min(60, Math.round((Date.now() - at) / 1000)); at = Date.now(); if (s > 2 && !document.hidden && Date.now() - last < 180_000) sb?.rpc('day_beat', { p_item: doing, p_secs: s }).then(() => {}, () => {}) }
    ev.forEach((e) => addEventListener(e, hit, { passive: true })); const t = setInterval(send, 30_000)
    return () => { clearInterval(t); ev.forEach((e) => removeEventListener(e, hit)); send() }
  }, [doing])
  const act = (kind: GKind, exit: () => void, el: JSX.Element) => demo ? <Act kind={kind} onExit={exit}>{el}</Act> : el
  const shut = { lang: () => { setPrg(null); setRdg(null); setVocOn(''); loadReads(); loadPaths() }, rec: () => { setRecOpen(null); loadExtras() }, mm: () => { setMm(false); loadPaths() }, sp: () => { setSp(false); loadPaths() }, wr: () => { setWr(false); loadPaths() }, talk: () => { setTalk(0); loadPaths() }, lit: () => { setLit(false); loadPaths() }, path: () => { setPathU(null); loadPaths() }, skill: () => { setSkill(null); setSkQuiz(null); setRcl(null); loadPaths() }, open: () => { setOpen(null); load() } }
  // حساب التدريب: لا يُفتح شيء قبل اسم المتدرّب
  const loadLis = () => listenState().then((x) => { setLis(x); return x }).catch(() => null)
  useEffect(() => { if (NEO.includes(me?.username ?? '')) loadLis() }, [me?.username]) // eslint-disable-line react-hooks/exhaustive-deps
  if (train && !who.me) return who.st || who.err ? <Who t={who} user={me!.username} onOut={() => { who.leave(); void sb?.auth.signOut() }} /> : <div className="sp-center" style={{ minHeight: '100vh' }}><span className="sp-spin" /></div>
  if (xm) { const out = () => { setExam(null); loadExams() }; return act('exam', out, <ExamPlan plan={xm} onExit={out} />) }
  if (voc && vocOn === 'album') return <Vocab v={voc} album onExit={() => setVocOn('')} />
  if (voc && vocOn) return act('vocab', shut.lang, <Vocab v={voc} onExit={shut.lang} />)
  // إطار المهارات الجديد: على حساب التجربة هذا وحده حتى يعتمده ماجد
  const neo = demo && NEO.includes(me?.username ?? ''), after = (id: string, close: () => void): NextTask => {
    const l = todoLine.current, i = l.findIndex((t) => t.id === id), n = [...l.slice(i + 1), ...l.slice(0, Math.max(0, i))][0]
    return { title: n?.title ?? null, go: () => { close(); setFocus(n?.id ?? ''); if (n && n.kind !== 'paper') n.run() } } // الدفتر يُفتح في مكانه: تشغيله يعني أنه أنجزه
  }
  if (neo && lis && lisOn) return <Listening key={lis.place ? 'p' : lis.next?.id} v={lis} next={after('listen', () => { setLisOn(false); loadLis() })} onExit={() => { setLisOn(false); loadLis() }} onPlaced={() => { loadLis().then((x) => { if (!x) setLisOn(false) }) }} />
  if (neo && rdg?.lang === 'en') return <Reading key={rdg.place ? 'p' : rdg.next} l={rdg} next={after('mrden', shut.lang)} onExit={shut.lang} onPlaced={() => { readList().then((l) => { setReads(l); setRdg(l.find((x) => x.lang === 'en') ?? null) }).catch(shut.lang) }} />
  if (neo && typeof mm === 'string' && !(Number(mm) && stageOf(Number(mm)).level === 3)) return <MentalMath daily start={Number(mm) || undefined} next={after('mmental', shut.mm)} onExit={shut.mm} />
  if (prg) return act(`prog${prg.prog}`, shut.lang, <Program l={prg} onExit={shut.lang} />)
  if (rdg) return act('reading', shut.lang, <Reading l={rdg} onExit={shut.lang} />)
  if (recOpen) return act('rec', shut.rec, <Recorder t={recOpen} onExit={shut.rec} />)
  if (mm) return act('mental', shut.mm, <MentalMath daily={typeof mm === 'string'} start={typeof mm === 'string' && mm !== 'day' ? Number(mm) : undefined} onExit={shut.mm} />)
  if (sp) return act('spelling', shut.sp, <Spelling onExit={shut.sp} />)
  if (wr) return act('write', shut.wr, <Writing start={typeof wr === 'string' ? Number(wr) : undefined} onExit={shut.wr} />)
  if (talk) return act('talk', shut.talk, <Talk step={talk} onExit={shut.talk} />)
  if (lit) return act('lit', shut.lit, <Lit start={typeof lit === 'string' ? lit : undefined} onExit={shut.lit} />)
  if (skill?.[0] === 'd') return act(skJob, shut.skill, <Job id={skill} onExit={shut.skill} />)
  if (skill) return act('skills', shut.skill, <Skill goal={skill} onExit={shut.skill} />)
  if (rcl) return act(rcl.mix ? 'mix' : 'recall', shut.skill, <Recall mix={rcl.mix} list={rcl.list} title={rcl.title} onExit={shut.skill} />)
  if (skQuiz) return act('quiz', shut.skill, <SkillQuiz lesson={skQuiz.id} part={skQuiz.part} title={skQuiz.title} onExit={shut.skill} />)
  if (pathU) return act(pathU.then ? 'lesson' : pathKind(pathU.level, pathU.unit), shut.path, <Paths units={paths.units} unit={pathU.unit} station={pathU.station} level={pathU.level} then={pathU.then} onExit={shut.path} />)
  if (open) return act('sheet', shut.open, <Player item={open} young={/التأسيس|الأول|الثاني|الثالث/.test(me?.className ?? '')} onExit={shut.open} />)
  if (ask) return (
    <div className="sp-app sp-result"><main className="sp-main"><div className="sp-card center">
      <div className="sp-big">⏱️</div>
      <h1>{ask.title}</h1>
      <p>عندك <b>{N(ask.timeLimit!)} دقيقة</b> للحل، والوقت يبدأ <b>لحظة ضغطك «ابدأ»</b> ولا يتوقف حتى لو خرجت.</p>
      <p>تأكد أنك جاهز ومعك وقت كافٍ.</p>
      <div className="sp-nav"><button type="button" className="sp-btn ghost" onClick={() => setAsk(null)}>ليس الآن</button>
        <button type="button" className="sp-btn gold" onClick={() => { const i = ask; setAsk(null); setOpen(i) }}>ابدأ</button></div>
    </div></main></div>
  )
  // المسارات مخفية إلا إذا فعّلتها الإدارة لصفّ الطالب
  const has = (t: string) => !!me?.tracks?.includes(t)
  const live = (items ?? []).filter((i) => i.state === 'open' && i.mode === 'live' && !i.submitted)
  const todo = (items ?? []).filter((i) => i.state !== 'closed' && !i.submitted && !(i.mode === 'live' && i.state === 'open'))
  if (!ready || !items || !me) return <div className="sp-center" style={{ minHeight: '100vh' }}>{err || slow ? <div style={{ display: 'grid', gap: 14, justifyItems: 'center', padding: 20 }}><div className="sp-err">{err || 'التحميل تأخر. اضغط «حاول مرة أخرى».'}</div><button type="button" className="sp-btn" onClick={() => location.reload()}>حاول مرة أخرى</button><button type="button" className="sp-eye" onClick={() => sb?.auth.signOut({ scope: 'local' })}>ادخل باسم آخر</button></div> : <span className="sp-spin" />}</div>
  // بعد التسليم تختفي المهمة من عند الطالب نهائيًا؛ النتائج عند المعلمة والإدارة فقط
  if (paths.pilot) {
    const first = me.name.split(' ')[0], P = paths.pilot, late = (x?: boolean) => x ? 'فات موعده، أنجزه الآن' : undefined
    if (hello) return <Welcome name={first} onDone={() => setHello(false)} />
    // الدرس مهمة واحدة: شرحه ثم تدريبه في جلسة واحدة
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hebron' })
    const open = P.tasks.filter((t) => !(t.kind === 'path' && t.level !== 'learn' && P.tasks.some((x) => x.kind === 'path' && x.level === 'learn' && x.station === t.station)))
      .map((t) => ({ ...t, then: t.kind === 'path' && t.level === 'learn' ? P.tasks.find((x) => x.kind === 'path' && x.station === t.station && x.level !== 'learn')?.level ?? undefined : undefined }))
    const later = hw?.on ? hw.list.filter((h) => !h.done && !h.redo && (h.on ?? '') > today) : []
    // الترتيب: تحضير الامتحان، ثم واجبات المعلمات، ثم الدرس، ثم المهارة
    const examIds = new Set(open.filter((t) => t.exam).map((t) => `t${t.id}`))
    const list0: Todo[] = [
      ...paths.tasks.flatMap((t): Todo[] => { const u = paths.units.find((x) => x.id === t.unit), st = u?.stations.find((x) => x.id === t.station); return u && st ? [{ id: `p${t.id}`, subj: u.subject, title: `${levelName(t.level)}: ${st.title}`, kind: pathKind(t.level, t.unit), note: t.redo ? 'معلمتك تنتظر تسجيلًا أفضل' : late(t.late) ?? `للإنجاز ${dayName(t.due)}`, run: () => setPathU({ unit: u.id, station: st.id }) }] : [] }),
      ...todo.filter((i) => i.state === 'open').map((i): Todo => ({ id: `i${i.id}`, subj: i.subject, title: i.title, kind: 'sheet', note: i.closesAt ? `آخر موعد ${when(i.closesAt)}` : undefined, label: i.started ? 'أكمل' : 'ابدأ', run: () => go(i) })),
      ...(hw?.on ? hw.list.filter((h) => !h.done && (h.redo || (h.on ?? '') <= today)).map((h): Todo => ({ id: `h${h.id}`, subj: h.subject, title: h.title, kind: 'paper', note: h.redo ? 'راجعته معلمتك ولم يكتمل. أكمله في دفترك' : `للتسليم ${dayName(h.due)}`,
        more: <>{h.details && <p>{h.details}</p>}{h.atts ? h.atts.map((a, k) => <HwAttView key={k} a={a} />) : h.file && <a className="sp-hwfile" href={h.file} target="_blank" rel="noreferrer">افتح المرفق: {h.fileName || 'ملف'}</a>}</>,
        run: () => pathsCall({ action: 'pilot_tick', hw: true, id: h.id, off: false }).then(loadHw) })) : []),
      ...recs.filter((r) => !r.reviewed && !r.sent).map((r): Todo => ({ id: `r${r.id}`, subj: r.subject, title: r.title, kind: 'rec', note: r.due ? `للتسليم ${dayName(r.due)}` : undefined, run: () => setRecOpen(r) })),
      ...(skills?.lessons ?? []).flatMap((l): Todo[] => { const g = nextGoal(l), left = l.goals.filter((x) => x.status === 'new' || x.status === 'open').length
        return [...(g ? [{ id: `g${l.id}`, subj: l.subj, title: g.star ? `مهارة مميزة: ${l.title}` : g.job ? `${g.job === 'book' ? 'على الدفتر' : g.job === 'story' ? 'اكتب' : 'سجّل صوتك'}: ${g.skill}` : `ورقة عمل: ${l.title}`, kind: g.job ?? ('skills' as const), note: g.back ? BACK[g.back] : l.goals.some((x) => x.job) ? (left === 1 ? undefined : left === 2 ? 'بقي عملان في هذا الدرس' : `بقي ${N(left)} أعمال في هذا الدرس`) : left === 1 ? 'مهارة واحدة' : left === 2 ? 'مهارتان' : `${N(left)} مهارات`, more: <SkillTicks l={l} />, label: g.status === 'open' && !g.job ? 'أكمل' : 'ابدأ', run: () => { if (g.job) setSkJob(g.job); setSkill(g.id) } }] : []),
          ...(l.quiz === 'open' ? [{ id: `gq${l.id}`, subj: l.subj, title: `كويز: ${l.title}`, kind: 'quiz' as const, run: () => setSkQuiz({ id: l.id, part: l.goals[0].id, title: l.title }) }] : [])] }),
      ...open.map((t): Todo => t.kind === 'homework'
        ? { id: `t${t.id}`, subj: t.exam ? 'تحضير لامتحان' : 'واجب', title: t.title ?? '', kind: 'paper', note: late(t.late), run: () => pathsCall({ action: 'pilot_tick', id: t.id }).then(loadPaths) }
        : { id: `t${t.id}`, subj: t.kind === 'path' ? paths.units.find((x) => x.id === t.unit)?.subject ?? '' : t.kind === 'mental' ? 'الرياضيات' : t.kind === 'talk' ? 'اللغة الإنجليزية' : 'اللغة العربية', title: pilotName(t, paths, !!t.then), kind: t.kind === 'path' ? (t.then ? 'lesson' : pathKind(t.level, t.unit)) : t.kind, note: t.late ? 'باقٍ من يوم سابق' : undefined,
          run: () => { if (t.kind === 'mental') setMm(t.step || 'day'); else if (t.kind === 'lit') setLit(t.step || true); else if (t.kind === 'write') setWr(t.step || true); else if (t.kind === 'talk') setTalk(Number(t.step)); else if (t.kind === 'spelling') setSp(true); else setPathU({ unit: t.unit!, station: t.station!, level: t.level!, then: t.then }) } }),
    ]
    // مهام اليوم: الدروس (كل مادة وحدها)، ثم الواجبات (كل واجب وحده)، ثم مهارتي. ما يظهر من الأقسام وعدد المهارات من الإدارة. القاعدة نفسها في skills-tasks/watch.ts
    if (rc?.on) {
      const L = skills?.lessons ?? [], only = (l: typeof L[number], j: boolean) => ({ ...l, goals: l.goals.filter((g) => !!g.job === j) }), core = L.map((l) => only(l, false)).filter((l) => l.goals.length)
      const items = core.map((l) => ({ l, g: nextGoal(l), done: l.goals.some((g) => g.today) || l.quiz === 'today' })).filter((x) => (x.g && !x.g.star) || x.l.quiz === 'open' || x.done), must = items.filter((x) => (x.g && !x.g.star) || x.l.quiz === 'open').length
      const paper: Todo[] = [...list0.filter((t) => /^[hir]/.test(t.id)), ...L.map((l) => only(l, true)).filter((l) => l.goals.length).flatMap((l): Todo[] => { const g = nextGoal(l); return g ? [{ id: `d${l.id}`, subj: `${l.subj}: ${l.title}`, title: g.skill, kind: g.job!, note: g.back ? BACK[g.back] : undefined, run: () => { setSkJob(g.job!); setSkill(g.id) } }] : [] }), ...list0.filter((t) => t.id[0] === 't' && t.kind === 'paper')]
      const booked: Fixed[] = [
        ...(hw?.on ? hw.list.filter((h) => h.done && (!h.doneOn || h.doneOn === today)).map((h): Fixed => ({ id: `h${h.id}`, sec: 'الواجبات', title: h.subject, st: 'done', say: h.title, undo: h.doneOn === today ? () => pathsCall({ action: 'pilot_tick', hw: true, id: h.id, off: true }).then(loadHw) : undefined })) : []),
        ...L.flatMap((l) => l.goals.filter((g) => g.job && g.today).map((g): Fixed => ({ id: g.id, sec: 'الواجبات', title: l.subj, st: 'done', say: g.skill }))),
        ...P.done.filter((t) => t.kind === 'homework').map((t): Fixed => ({ id: `t${t.id}`, sec: 'الواجبات', title: t.title ?? '', st: 'done' }))], pd = booked.length
      if (!paper.length && !pd && rc.note && !rc.note.done) paper.push({ id: 'note', subj: 'من درس اليوم', title: 'اكتب في دفترك', kind: 'paper', more: <>{rc.note.n.do !== 'اكتب في دفترك' && <p>{rc.note.n.do}</p>}<div className="dy-note"><NoteView n={rc.note.n} /></div></>, run: () => skillsCall({ action: 'note_done', goal: rc.note!.goal }, 'd').then(() => recallCall('list')).then(setRc) })
      // الدروس: كل مادة مهمة وحدها، وفيها خطوات مرتّبة (طلب ماجد ٢٨/١٢): أهداف المعلمة هدفًا هدفًا، ثم الكويز إن فُتح، ثم خليط الأهداف، وفي الآخر مراجعة من دروس سابقة. ويوم بلا درس: تدريب لكل مادة
      const train = !items.length && !rc.off, of = (s: string, l: RQ[]) => l.filter((r) => unit(r.goal).subj === s), left = (l: RQ[]) => l.some((r) => r.ok === null), some = (l: RQ[]) => l.some((r) => r.ok !== null)
      const ORD = ['الرياضيات', 'اللغة العربية', 'اللغة الإنجليزية', 'العلوم'], subs = [...new Set([...items.map((x) => x.l.subj), ...[...rc.recall, ...(train ? rc.train : []), ...(rc.mix ?? [])].map((r) => unit(r.goal).subj)])].sort((a, z) => ORD.indexOf(a) - ORD.indexOf(z))
      const wayOf = (s: string): WStep[] => {
        const its = items.filter((x) => x.l.subj === s), mx = of(s, rc.mix ?? []), old = of(s, [...rc.recall.filter((r) => !its.length || r.goal[0] !== 'b'), ...(train ? rc.train : [])]), out: WStep[] = []
        for (const { l } of its) {
          for (const g of l.goals) if (!g.star && (g.today || g.status === 'new' || g.status === 'open')) out.push({ id: g.id, lesson: l.title, kind: `الهدف ${N(l.goals.indexOf(g) + 1)}`, title: g.skill, ideas: g.ideas, st: g.status === 'done' ? 'done' : g.status === 'stuck' ? 'stuck' : 'todo', open: g.status === 'open', run: () => setSkill(g.id) })
          if (l.quiz === 'open' || l.quiz === 'today') out.push({ id: `q${l.id}`, lesson: l.title, kind: 'كويز الدرس', title: l.title, st: l.quiz === 'open' ? 'todo' : 'done', run: () => setSkQuiz({ id: l.id, part: l.goals[0].id, title: l.title }) })
        }
        const goals = out.filter((x) => x.kind.startsWith('الهدف')), wait = goals.some((x) => x.st === 'todo')
        if (mx.length || (wait && goals.length > 1)) out.push({ id: 'mix', kind: 'خليط', title: goals.length > 1 ? 'أسئلة مخلوطة من أهداف اليوم كلها' : 'أسئلة مخلوطة من هدف اليوم وما قبله', st: mx.length && !left(mx) && !wait ? 'done' : 'todo', open: some(mx), run: () => setRcl({ list: mx, title: 'الخليط', mix: true }) })
        if (old.length) out.push({ id: 'old', kind: its.length ? 'مراجعة' : 'تدريب اليوم', title: its.length ? 'أسئلة قصيرة من دروس سابقة' : 'أسئلة على ما سبق', st: left(old) ? 'todo' : 'done', open: some(old), run: () => setRcl({ list: old, title: its.length ? 'المراجعة' : 'تدريب اليوم' }) })
        return out
      }
      const lessons = subs.flatMap((s): Fixed[] => {
        const w = wayOf(s), now = w.find((x) => x.st === 'todo'), names = [...new Set(w.map((x) => x.lesson).filter(Boolean))].join('، '), base = { id: `s${s}`, sec: 'الدروس', title: s }
        if (!w.length) return []
        // خطوات المادة تظهر داخل بطاقتها، والزر يفتح التالية مباشرة
        return [now ? { ...base, st: 'todo', inner: w.map((x) => ({ t: x.kind === 'كويز الدرس' ? `كويز: ${x.title}` : x.id === 'mix' ? 'أسئلة مخلوطة' : x.id === 'old' && w.length > 1 ? 'مراجعة قصيرة' : x.title, done: x.st !== 'todo' })), todo: { id: `s${s}`, title: s, subj: names || 'لا درس جديد، فتدرّب على ما سبق', kind: now.id === 'old' ? 'recall' : now.id === 'mix' ? 'mix' : now.id[0] === 'q' ? 'quiz' : 'skills', label: now.open || w.some((x) => x.st === 'done') ? 'أكمل' : 'ابدأ', run: () => now.run?.() } } : { ...base, st: 'done', say: names || 'تدرّبت على ما سبق' }]
      })
      const place = 'أول مرة: أسئلة قصيرة تحدد من أين تبدأ', NAME: Record<string, string> = { mental: 'الحساب الذهني', rdar: 'القراءة', rden: 'القراءة بالإنجليزية', pgw: 'الكتابة', pgd: 'الإملاء', pgg: 'القواعد', pgf: 'فهم المقروء', pgm: 'حل المسائل', talk: 'محادثة الإنجليزية', voc: 'كلماتي بالإنجليزية' }
      const mine = (rc.skills ?? (rc.skill ? [rc.skill] : [])).map((k): Fixed => {
        const id = `m${k.skill}`, base = { id, sec: 'مهارتي', title: NAME[k.skill] ?? '' }, rd = k.skill.startsWith('rd') ? reads.find((l) => l.lang === k.skill.slice(2)) : undefined, pg = k.skill.startsWith('pg') ? progs.find((l) => l.prog === k.skill.slice(2)) : undefined
        const td = (subj: string, kind: Todo['kind'], run: () => void, note?: string): Fixed => ({ ...base, st: 'todo', todo: { id, title: base.title, subj, kind, note, run } })
        return k.done ? { ...base, st: 'done' } : k.skill === 'mental' ? td('الرياضيات', 'mental', () => setMm(k.step || 'day')) : k.skill === 'talk' ? td('اللغة الإنجليزية', 'talk', () => setTalk(Number(k.step))) : k.skill === 'voc' && voc && (voc.place || voc.next) ? td(vocNext(voc), 'vocab', () => setVocOn('go'), voc.place ? 'أول مرة: كلمات قصيرة تحدد من أين تبدأ' : undefined)
          : rd && (rd.place || rd.next) ? td(rd.steps.find((x) => !rd.place && x.id === rd.next)?.title ?? 'من أين نبدأ؟', 'reading', () => setRdg(rd), rd.place ? place : undefined) : pg && (pg.place || pg.next) ? td(pg.place ? 'من أين نبدأ؟' : progStep(pg)?.title ?? '', `prog${pg.prog}`, () => setPrg(pg), pg.place ? place : undefined) : { ...base, st: 'none', say: 'لا شيء فيها اليوم' }
      })
      const book: Fixed[] = [...booked, ...paper.map((t): Fixed => { const own = /^[hd]/.test(t.id), s = t.subj.split(':')[0]; return { id: `b${t.id}`, sec: 'الواجبات', title: own ? s : t.title, st: 'todo', todo: { ...t, timed: t.kind === 'paper' ? (t.id === 'note' ? `n${rc.note!.goal}` : t.id) : undefined, title: own ? s : t.title, subj: own ? t.title : t.subj } } })]
      if (!book.length) book.push(rc.note?.done ? { id: 'note', sec: 'الواجبات', title: 'كتبت في دفترك', st: 'done' } : { id: 'bk', sec: 'الواجبات', title: 'لا شيء على الدفتر اليوم', st: 'none' })
      // ليلة الامتحان: التحضير أول مهام اليوم، وشرط (طلب ماجد ٣٠/١٢). وقبلها بأيام أهداف تحت المهام، ليست شرطًا. القاعدة نفسها في skills-tasks/watch.ts
      const eve = exams.filter((e) => daysTo(e.day) === 1), prep = eve.map((e): Fixed => { const l = examLeft(e), n = e.steps.length, base = { id: `x${e.id}`, sec: 'امتحان الغد', title: `استعد لامتحان ${e.subj}` }
        return !l ? { ...base, st: 'done', say: 'أنت مستعد، نم مبكرًا.' } : { ...base, st: 'todo', inner: examInner(e), todo: { id: base.id, title: base.title, subj: e.parts.map((p) => p.title).join('، '), kind: 'exam', tip: l === n ? 'امتحانك غدًا. اتبع الخطة خطوة خطوة.' : `امتحانك غدًا. أنهيت ${N(n - l)} من ${N(n)}.`, label: l === n ? 'ابدأ' : 'أكمل', run: () => setExam(e.id) } } }), early = exams.filter((e) => !eve.includes(e))
      // كل واجب بعد درسه في الخط، ثم بقية الواجبات، ثم مهارتي. عدد الأقسام من الإدارة (max)
      const books = rc.max > 1 ? book : [], used = new Set<Fixed>(), line = lessons.flatMap((l) => { const own = books.filter((b) => !used.has(b) && b.title === l.title); own.forEach((b) => used.add(b)); return [l, ...own] })
      const fixed: Fixed[] = [...prep, ...line, ...books.filter((b) => !used.has(b)), ...(rc.max > 2 ? mine : [])]
      todoLine.current = fixed.flatMap((f) => (f.st === 'todo' && f.todo ? [f.todo] : []))
      if (road) return <Road today={(rc.skills ?? (rc.skill ? [rc.skill] : [])).map((k) => k.skill)} reads={reads} progs={progs} voc={voc} kept={{ done: rc.prog.kept, total: rc.prog.total }} onBack={() => setRoad(false)} />
      const star = core.map((l) => ({ l, g: nextGoal(l) })).find((x) => x.g?.star)
      return <Day first={focus} fixed={fixed} name={me.name.split(' ').slice(0, 2).join(' ')} cls={me.className} todo={[]} done={[]} later={later.map((h) => `${h.subject}: ${h.title}، للتسليم ${dayName(h.due)}`)} err={err} onWelcome={() => setHello(true)}
        live={live.map((i) => <button key={i.id} type="button" className="sp-live" onClick={() => go(i)}><span className="sp-pulse" /><b>{i.title}</b><small>الآن في الحصة، اضغط لتبدأ</small></button>)}
exams={early.length ? <ExamList plans={early} onOpen={setExam} /> : undefined}
          prog={<>{neo && lis && (lis.place || lis.next) && <button type="button" className="ln-road" onClick={() => { SND.tap(); setLisOn(true) }}><Headphones size={22} aria-hidden="true" /><span><b>جديد: السماع بالإنجليزية</b><small>{lis.place ? 'من أين نبدأ؟' : lis.next!.ar}</small></span></button>}<button type="button" className="ln-road" onClick={() => { SND.tap(); setRoad(true) }}><MapPin size={22} aria-hidden="true" /><span><b>رحلتي</b><small>أين وصلت في كل مهارة</small></span></button></>}
        extra={<><NotesList list={notes} />{voc && voc.words.length > 0 && <button type="button" className="sp-more-btn" onClick={() => { SND.tap(); setVocOn('album') }}>ألبوم كلماتي بالإنجليزية ({N(voc.words.length)})</button>}{rc.demo && /السابع/.test(me.className) && <button type="button" className="sp-more-btn" onClick={() => { SND.tap(); setTalk(1) }}>للتجربة: محادثة الإنجليزية</button>}{star && !must && <button type="button" className="sp-more-btn" onClick={() => { SND.tap(); setSkill(star.g!.id) }}>مهارة مميزة ★ {star.l.title} (لمن أراد)</button>}
          {rc.demo && <details className="dy-later"><summary>للتجربة فقط: انتقل بين الأيام</summary><div className="dy-row">{([['اليوم التالي', false], ['بعد أسبوع', true]] as const).map(([t, week]) => <button key={t} type="button" className="gd-low" onClick={() => { setReady(false); recallCall('skip', { week }).then(loadPaths).catch((e) => { setErr(e.message); setReady(true) }) }}>{t}</button>)}</div></details>}</>} />
    }
    // برنامج القراءة: درس واحد في اليوم مهمة، وما زاد عليه باختياره
    const rdTodo = reads.filter((l) => l.place || (l.next && !l.today)).map((l): Todo => ({ id: `rd${l.lang}`, subj: l.lang === 'en' ? 'اللغة الإنجليزية' : 'اللغة العربية', title: l.place ? `${readName(l)}: من أين نبدأ؟` : `${readName(l)}: ${l.steps.find((x) => x.id === l.next)?.title ?? ''}`, kind: 'reading', note: l.steps.find((x) => x.id === l.next)?.back != null ? 'أعادته إليك معلمتك' : undefined, run: () => setRdg(l) }))
    // سقف اليوم أربع مهام: البرامج تملأ ما بقي منها، وواحد على الأقل كل يوم دوام
    const lang: { id: string; back: boolean; t: Todo }[] = rdTodo.map((t) => ({ id: t.id, back: !!t.note, t }))
    // الكتابة والإملاء والقواعد: درس واحد في اليوم من أحدها
    lang.push(...progs.filter((l) => l.turn).map((l) => { const t = ((): Todo => { const x = progStep(l); return { id: `pg${l.prog}`, subj: PSUBJ(l.prog), title: l.place ? `${l.name}: من أين نبدأ؟` : `${l.name}: ${x?.title ?? ''}`, kind: `prog${l.prog}`, note: x?.back != null ? 'أعادته إليك معلمتك' : undefined, run: () => setPrg(l) } })(); return { id: t.id, back: !!t.note, t } }))
    const progDone = reads.filter((l) => l.today > 0).length + progs.filter((l) => l.today > 0).length
    const list = [...list0.filter((t) => examIds.has(t.id)), ...list0.filter((t) => !examIds.has(t.id))]
    const fin: Done[] = [
      ...(skills?.lessons ?? []).flatMap((l): Done[] => [...(!nextGoal(l) && l.goals.some((g) => g.today) ? [{ id: `g${l.id}`, title: l.goals.every((g) => g.job) ? `أعمال الدرس: ${l.title}` : `ورقة عمل: ${l.title}` }] : []), ...(l.quiz === 'today' ? [{ id: `gq${l.id}`, title: `كويز: ${l.title}` }] : [])]),
      ...reads.filter((l) => l.today > 0).map((l): Done => ({ id: `rd${l.lang}`, title: readName(l) })),
      ...progs.filter((l) => l.today > 0).map((l): Done => ({ id: `pg${l.prog}`, title: l.name })),
      ...P.done.filter((t) => t.kind !== 'path' || (!P.tasks.some((x) => x.station === t.station) && !(t.level === 'learn' && P.done.some((x) => x.station === t.station && x.level !== 'learn')))).map((t) => ({ id: `t${t.id}`, title: pilotName(t, paths, t.kind === 'path' && P.done.some((x) => x.station === t.station && x.level === 'learn')), undo: t.kind === 'homework' ? () => pathsCall({ action: 'pilot_tick', id: t.id, off: true }).then(loadPaths) : undefined })),
      ...(hw?.on ? hw.list.filter((h) => h.done && (!h.doneOn || h.doneOn === today)).map((h) => ({ id: `h${h.id}`, title: `${h.subject}: ${h.title}`, undo: () => pathsCall({ action: 'pilot_tick', hw: true, id: h.id, off: true }).then(loadHw) })) : []),
    ]
    list.push(...todayPrograms(lang, list.length + fin.length - progDone, progDone, today).map((x) => x.t))
    return <Day name={me.name.split(' ').slice(0, 2).join(' ')} cls={me.className} todo={list} done={fin} later={later.map((h) => `${h.subject}: ${h.title}، للتسليم ${dayName(h.due)}`)} err={err} onWelcome={() => setHello(true)}
      live={live.map((i) => <button key={i.id} type="button" className="sp-live" onClick={() => go(i)}><span className="sp-pulse" /><b>{i.title}</b><small>الآن في الحصة، اضغط لتبدأ</small></button>)}
      feel={P.ask.slice(0, 1).map((t) => <PilotAsk key={t.id} t={t} name={pilotName(t, paths)} onDone={loadPaths} />)}
      prog={P.prog && <Progress week={P.prog.week} skills={[...P.prog.skills.map((s) => ({ name: { mental: 'الحساب الذهني', write: 'التعبير المتدرّج', talk: 'محادثة الإنجليزية' }[s.k] ?? '', what: { mental: 'درجة', write: 'محطات', talk: 'أيام' }[s.k] ?? '', done: s.done, total: s.total })), ...(skills?.progs ?? []).map((p) => ({ name: `مهارات ${p.subj}`, what: 'مهارة', done: p.done, total: p.total })), ...paths.units.filter((u) => !skills?.progs.some((p) => p.subj === u.subject)).map((u) => ({ name: `دروس ${u.subject}`, what: 'دروس', done: u.stations.filter((x) => x.quiz === 'done').length, total: u.stations.length }))]} />}
      extra={<><NotesList list={notes} />{reads.filter((l) => l.next && !list.some((t) => t.id === `rd${l.lang}`)).map((l) => <button key={l.lang} type="button" className="sp-more-btn" onClick={() => { SND.tap(); setRdg(l) }}>{readName(l)}: أريد درسًا آخر</button>)}{!list.some((t) => t.id.startsWith('pg')) && progs.filter((l) => l.next || l.place).map((l) => <button key={l.prog} type="button" className="sp-more-btn" onClick={() => { SND.tap(); setPrg(l) }}>{l.name}: أريد درسًا آخر</button>)}{(paths.units.length > 0 || badges.some((b) => b.on)) && <details className="sp-more"><summary>أريد أن أتدرّب أكثر</summary><Tracks paths={paths} has={has} open={(k, v) => { SND.tap(); if (k === 'path') setPathU({ unit: v! }); else if (k === 'mental') setMm(true); else if (k === 'spelling') setSp(true); else if (k === 'write') setWr(true); else setLit(true) }} /><Badges list={badges} /></details>}</>} />
  }
  // حسابات التدريب (t01…): بلا مهام ولا دروس، البرامج المفتوحة لها فقط
  if (train && who.me) return (
    <div className="sp-app">
      <header className="sp-top">
        <img src={logoMark} alt="" width={40} height={40} />
        <div><b>أهلًا {who.me.name}</b><small>حساب التدريب <span dir="ltr">{me.username}</span></small></div>
        <button type="button" className="sp-out" onClick={() => { setMm(false); who.leave() }}>شخص آخر</button>
      </header>
      <main className="sp-main">
        {err && <div className="sp-err">{err}</div>}
        <Tracks paths={{ units: [], tasks: [] }} has={has} open={(k) => { SND.tap(); if (k === 'mental') setMm(true); else if (k === 'spelling') setSp(true); else if (k === 'write') setWr(true); else setLit(true) }} />
        {TRAIN.filter(([k]) => has(k)).map(([k, name]) => <Restart key={k} prog={k} name={name} />)}
        <button type="button" className="sp-more-btn" onClick={() => { who.leave(); void sb?.auth.signOut() }}>خروج من الحساب</button>
      </main>
    </div>
  )
  return (
    <div className="sp-app">
      <header className="sp-top">
        <img src={logoMark} alt="" width={40} height={40} />
        <div><b>{me ? `أهلًا ${me.name.split(' ')[0]} 👋` : 'بنان للطلاب'}</b><small>{me?.className}</small></div>
        <button type="button" className="sp-out" onClick={() => sb?.auth.signOut()}>خروج</button>
      </header>
      <main className="sp-main">
        {err && <div className="sp-err">{err}</div>}
        {!items ? <div className="sp-center"><span className="sp-spin" /></div> : (
          <>
            {live.length > 0 && (
              <section>
                <h2>🔴 الآن في الحصة</h2>
                {live.map((i) => (
                  <button key={i.id} type="button" className="sp-live" onClick={() => go(i)}>
                    <span className="sp-pulse" /><b>{i.title}</b><small>{i.subject} — اضغط لتبدأ</small>
                  </button>
                ))}
              </section>
            )}
            <section>
              <h2>📋 مهام اليوم</h2>
              {paths.tasks.map((t) => {
                const u = paths.units.find((x) => x.id === t.unit), st = u?.stations.find((x) => x.id === t.station)
                return u && st && (
                  <button key={`p${t.id}`} type="button" className="sp-task" onClick={() => { SND.tap(); setPathU({ unit: u.id, station: st.id }) }}>
                    <span className="sp-ic">🧭</span>
                    <span className="sp-tx"><b>{levelName(t.level)}: {st.title}</b><small>{u.subject} · {t.redo ? 'أعد القراءة، معلمتك تنتظر تسجيلًا أفضل' : t.late ? 'فات موعدها، أنجزها الآن' : `للإنجاز ${dayName(t.due)}`}</small></span>
                    <span className="sp-go">ابدأ</span>
                  </button>
                )
              })}
              {recs.filter((r) => !r.reviewed).map((r) => <RecRow key={`r${r.id}`} t={r} onOpen={() => setRecOpen(r)} />)}
              {!todo.length && !paths.tasks.length && !(hw?.on && hw.list.length) && !recs.some((r) => !r.reviewed) ? <p className="sp-empty">لا توجد مهام الآن. أحسنت! 🌟</p> : todo.map((i) => (
                <button key={i.id} type="button" className="sp-task" disabled={i.state === 'upcoming'} onClick={() => go(i)}>
                  <span className="sp-ic">{i.kind === 'html' ? '✨' : i.kind === 'game' ? '🎮' : i.kind === 'exam' ? '📝' : i.kind === 'quiz' ? '⚡' : '📄'}</span>
                  <span className="sp-tx"><b>{i.title}</b><small>{i.subject}{i.state === 'upcoming' ? ` · تبدأ ${when(i.opensAt)}` : i.closesAt ? ` · آخر موعد ${when(i.closesAt)}` : ''}{i.timeLimit ? ` · ⏱ ${N(i.timeLimit)} دقيقة من لحظة الفتح` : ''}</small></span>
                  <span className="sp-go">{i.state === 'upcoming' ? '⏳' : i.started ? 'أكمل' : 'ابدأ'}</span>
                </button>
              ))}
            </section>
            {reads.length > 0 && <section><h2>القراءة</h2>{reads.map((l) => <button key={l.lang} type="button" className="sp-task" disabled={!l.place && !l.next} onClick={() => { SND.tap(); setRdg(l) }}><span className="sp-ic">📖</span><span className="sp-tx"><b>{readName(l)}</b><small>{l.place ? 'نقرأ قليلًا لنعرف من أين نبدأ' : l.next ? l.steps.find((x) => x.id === l.next)?.title : l.soon ? 'الدرس التالي قيد التجهيز' : 'أحسنت، انتهت قراءة اليوم'}</small></span><span className="sp-go">{l.place || l.next ? 'ابدأ' : '✓'}</span></button>)}</section>}
            {progs.length > 0 && <section><h2>لغتي</h2>{progs.map((l) => <button key={l.prog} type="button" className="sp-task" disabled={!l.place && !l.next} onClick={() => { SND.tap(); setPrg(l) }}><span className="sp-ic">{{ w: '✍️', d: '👂', g: '🧩', f: '📖', m: '🧮' }[l.prog]}</span><span className="sp-tx"><b>{l.name}</b><small>{l.place ? 'أسئلة قصيرة لنعرف من أين نبدأ' : l.next ? progStep(l)?.title : 'أحسنت، انتهى درس اليوم'}</small></span><span className="sp-go">{l.place || l.next ? 'ابدأ' : '✓'}</span></button>)}</section>}
            {hw?.on && (
              <section>
                <h2>📒 واجباتي الورقية</h2>
                <p className="sp-hint">{hw.hidden ? 'للإدارة: واجبات الدفتر في هذا الصف يراها المشرف فقط، ولا تظهر في حساب الطالب الآن.' : 'تأكّد أنها مكتوبة في أجندتك 👌'}</p>
                {!hw.list.length ? <p className="sp-empty">لا توجد واجبات حاليًا.</p> : hw.list.map((h) => (
                  <div key={h.id} className="sp-hw">
                    <span className="sp-ic">📒</span>
                    <span className="sp-tx"><b>{h.subject}: {h.title}</b>{h.details && <small>{h.details}</small>}<small>للتسليم {dayName(h.due)}</small>
                      {h.done != null && <button type="button" className={'sp-tick' + (h.done ? ' on' : '')} aria-pressed={h.done} onClick={() => { SND.tap(); pathsCall({ action: 'pilot_tick', hw: true, id: h.id, off: h.done }).then(loadHw).catch(() => {}) }}>{h.done ? 'أنجزته ✓' : 'اضغط عندما تنجزه'}</button>}
                      {h.atts ? h.atts.map((a, k) => <HwAttView key={k} a={a} />) : h.file && <a className="sp-hwfile" href={h.file} target="_blank" rel="noreferrer">📎 {h.fileName || 'المرفق'}</a>}</span>
                  </div>
                ))}
              </section>
            )}
            {SUBJ.some((g) => paths.units.some((u) => g.is(u.subject)) || g.tracks.some(has)) && <h2 className="sp-h2">🧭 مساراتي</h2>}
            <Tracks paths={paths} has={has} open={(k, v) => { SND.tap(); if (k === 'path') setPathU({ unit: v! }); else if (k === 'mental') setMm(true); else if (k === 'spelling') setSp(true); else if (k === 'write') setWr(true); else setLit(true) }} />
            <NotesList list={notes} />
            <Badges list={badges} />
          </>
        )}
      </main>
    </div>
  )
}
const TRAIN = [['mental', 'الحساب الذهني'], ['spelling', 'القراءة والإملاء'], ['write', 'التعبير المتدرّج']] as const
/** لحسابات التدريب: يمسح المتدرّب تقدّمه هو ويبدأ البرنامج من أوله. الخادم يرفضه لغيرها */
function Restart({ prog, name }: { prog: string; name: string }) {
  const [st, setSt] = useState<'' | 'ask' | 'busy' | 'done'>(''), [err, setErr] = useState('')
  const go = async () => {
    setSt('busy'); setErr('')
    try { const r = await sb!.rpc('train_reset', { p_prog: prog }); if (r.error) throw r.error; SND.win(); setSt('done') } catch { setErr('لم يتم. تأكد من الإنترنت، ثم حاول مرة أخرى.'); setSt('ask') }
  }
  if (st === 'done') return <p className="sp-empty" role="status">{name}: صار جديدًا، وتبدأ من أوله.</p>
  if (!st) return <button type="button" className="sp-more-btn" onClick={() => { SND.tap(); setSt('ask') }}>ابدأ {name} من جديد</button>
  return <div className="sp-card" role="group" aria-label="تأكيد البدء من جديد"><b>هل تمسح تقدّمك في {name}؟</b><p>تُمسح النجوم والجولات كلها، ولا يمكن استرجاعها.</p>{err && <div className="sp-err">{err}</div>}
    <div className="sp-nav"><button type="button" className="sp-btn ghost" disabled={st === 'busy'} onClick={() => setSt('')}>لا، اتركه</button><button type="button" className="sp-btn gold" disabled={st === 'busy'} onClick={go}>{st === 'busy' ? 'لحظة…' : 'نعم، ابدأ من جديد'}</button></div></div>
}
/** مسارات الطالب ومهاراته حسب المادة */
function Tracks({ paths, has, open }: { paths: PList; has: (t: string) => boolean; open: (k: string, unit?: number) => void }) {
  return <>{SUBJ.map((g) => {
              const units = paths.units.filter((u) => g.is(u.subject)), tr = g.tracks.filter(has)
              return (units.length > 0 || tr.length > 0) && (
                <section key={g.name} className="sp-subj">
                  <h3>{g.name}</h3>
                  {units.map((u) => (
                    <button key={u.id} type="button" className={`sp-mm sp-pa ${g.cls}`} onClick={() => open('path', u.id)}>
                      <span className="ic">{g.icon}</span><span><b dir={u.lang === 'en' ? 'ltr' : undefined}>{u.title}</b><small>مسار الكتاب: {N(u.stations.filter((x) => x.levels.length).length)} من {N(u.stations.length)} محطات مفتوحة</small></span><span className="go">افتح</span>
                    </button>
                  ))}
                  {tr.includes('mental') && (
                    <button type="button" className="sp-mm" onClick={() => open('mental')}><span className="ic">🧠</span><span><b>الحساب الذهني</b><small>درّب عقلك ٥ دقائق كل يوم</small></span><span className="go">تدرّب</span></button>
                  )}
                  {tr.includes('spelling') && (
                    <button type="button" className="sp-mm sp-sl" onClick={() => open('spelling')}><span className="ic">✍️</span><span><b>القراءة والإملاء</b><small>اقرأ صحيحًا… واكتب صحيحًا</small></span><span className="go">تدرّب</span></button>
                  )}
                  {tr.includes('write') && (
                    <button type="button" className="sp-mm sp-sl" onClick={() => open('write')}><span className="ic">✍️</span><span><b>التعبير المتدرّج</b><small>من الجملة إلى فقرة مرتبة</small></span><span className="go">اكتب</span></button>
                  )}
                  {tr.includes('lit') && (
                    <button type="button" className="sp-mm sp-lit" onClick={() => open('lit')}><span className="ic">🏆</span><span><b>لغتي المتقدّمة</b><small>فهم المقروء · سرعة القراءة · الإملاء · طريق الكاتب</small></span><span className="go">ابدأ</span></button>
                  )}
                </section>
              )
            })}</>
}
/** طلاب التجربة: رأيهم في المهمة، وزر «عندي مشكلة» يصل إلى الإدارة */
const pilotName = (t: PilotTask, p: PList, lesson = false) => t.kind === 'homework' ? t.title ?? '' : t.kind === 'talk' ? `محادثة اليوم ${N(+(t.step ?? 1))}` : t.kind === 'mental' ? `الحساب الذهني${t.step ? `: ${t.step === '10' ? 'رحلة الضرب والقسمة' : stageOf(+t.step).title}` : ''}` : t.kind === 'write' ? `التعبير المتدرّج${t.step ? `: المحطة ${N(+t.step)}` : ''}` : t.kind === 'lit' ? `لغتي المتقدّمة${t.step ? `: ${LSEC_INFO[t.step[0] as LSec].title}` : ''}` : t.kind === 'spelling' ? 'القراءة والإملاء' : `${lesson ? 'ورقة عمل' : { learn: 'ورقة عمل', quiz: 'كويز', aloud: 'اقرأ بصوتك', support: 'ورقة عمل قصيرة', champ: 'تحدٍّ', review: 'مراجعة للامتحان' }[t.level!] ?? 'ورقة عمل'}: ${p.units.find((u) => u.id === t.unit)?.stations.find((s) => s.id === t.station)?.title ?? ''}`
function PilotAsk({ t, name, onDone }: { t: PilotTask; name: string; onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const send = async (feel: string) => { SND.tap(); setBusy(true); try { await pathsCall({ action: 'pilot_feel', task: t.id, feel }); onDone() } catch { setBusy(false) } }
  return <div className="sp-ask"><b>أنجزت «{name}». كيف كانت؟</b><div>{[['easy', 'سهلة'], ['ok', 'مناسبة'], ['hard', 'صعبة']].map(([k, n]) => <button key={k} type="button" disabled={busy} onClick={() => send(k)}>{n}</button>)}</div></div>
}
/** مسارات الطالب مرتّبة حسب المادة */
const SUBJ: { name: string; icon: string; cls: string; tracks: string[]; is: (s: string) => boolean }[] = [
  { name: 'الرياضيات', icon: '📐', cls: 'math', tracks: ['mental'], is: (s) => /رياض/.test(s) },
  { name: 'اللغة العربية', icon: '📖', cls: 'ar', tracks: ['write', 'spelling', 'lit'], is: (s) => /عربي/.test(s) },
  { name: 'اللغة الإنجليزية', icon: '🔤', cls: 'en', tracks: [], is: (s) => /نجليز/.test(s) },
  { name: 'مواد أخرى', icon: '🧭', cls: 'math', tracks: [], is: (s) => !/رياض|عربي|نجليز/.test(s) },
]
type HwAtt = { type: 'file' | 'link'; name: string; url: string; mime?: string }
interface Hw { id: number; title: string; details: string | null; kind: string; due: string; subject: string; on?: string; file: string | null; fileName: string | null; atts?: HwAtt[]; done?: boolean; redo?: boolean; doneOn?: string | null }
const hwEmbed = (url: string): string | null => {
  const y = url.match(/(?:youtu\.be\/|v=|shorts\/|embed\/)([\w-]{11})/)
  if (y) return `https://www.youtube-nocookie.com/embed/${y[1]}`
  const g = url.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([\w-]+)/)
  if (g) return `https://drive.google.com/file/d/${g[1]}/preview`
  return null
}
/** مرفق واجب عند الطالب: الصوت يُشغَّل هنا، والفيديو يُعرض هنا، والملفات تُفتح */
function HwAttView({ a }: { a: HwAtt }) {
  const [play, setPlay] = useState(false)
  const emb = a.type === 'link' ? hwEmbed(a.url) : null
  const audio = a.type === 'file' && (a.mime ?? '').startsWith('audio/')
  const video = a.type === 'file' && (a.mime ?? '').startsWith('video/')
  const ic = emb ? '🎬' : audio ? '🎧' : a.type === 'link' ? '🔗' : (a.mime ?? '').startsWith('image/') ? '🖼️' : '📄'
  return (
    <div className="sp-hwatt">
      {video ? <span className="sp-hwfile">🎬 {a.name}</span>
        : emb ? <button type="button" className="sp-hwfile" onClick={() => setPlay(!play)}>{ic} {play ? 'إخفاء' : 'شاهد'}: {a.name}</button>
        : audio ? <span className="sp-hwfile">{ic} {a.name}</span>
        : <a className="sp-hwfile" href={a.url} target="_blank" rel="noreferrer">{ic} {a.name}</a>}
      {audio && <audio controls preload="none" src={a.url} controlsList="nodownload" />}
      {video && <video className="sp-hwv" controls preload="metadata" playsInline controlsList="nodownload" src={a.url} />}
      {emb && play && <div className="sp-hwvid"><iframe src={emb} title={a.name} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen /></div>}
    </div>
  )
}
const dayName = (d: string) => {
  const t = new Date(); t.setHours(0, 0, 0, 0)
  const x = new Date(d + 'T00:00:00'); const n = Math.round((x.getTime() - t.getTime()) / 864e5)
  return n === 0 ? 'اليوم' : n === 1 ? 'غدًا' : x.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'numeric' })
}
const when = (s: string) => new Date(s).toLocaleString('ar-EG', { weekday: 'short', hour: '2-digit', minute: '2-digit' })

/** نشاط HTML من المعلمة: يعمل معزولًا تمامًا عن التطبيق (لا يصل لحساب الطالب ولا بياناته).
 *  التخزين المحلي غير متاح في الإطار المعزول، فنضع بديلًا في الذاكرة حتى لا يتعطّل النشاط. */
const LS_SHIM = '<script>(function(){try{window.localStorage.getItem("x")}catch(e){var mk=function(){var m={};return{getItem:function(k){return k in m?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null},get length(){return Object.keys(m).length}}};try{Object.defineProperty(window,"localStorage",{value:mk()});Object.defineProperty(window,"sessionStorage",{value:mk()})}catch(_){}}})()</script>'
const activityDoc = (html: string) => (/<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + LS_SHIM) : LS_SHIM + html)

/** الامتحانات وأوراق العمل والقراءة: صفحات من ٥ أسئلة؛ الكويزات والإملاء وصفوف التأسيس حتى الثالث: سؤال سؤال */
function Player({ item, young, onExit }: { item: Item; young: boolean; onExit: () => void }) {
  const [data, setData] = useState<Started | Result | null>(null)
  const [err, setErr] = useState('')
  const [ans, setAns] = useState<Record<string, unknown>>({})
  const [i, setI] = useState(0)
  const [busy, setBusy] = useState(false)
  const [left, setLeft] = useState<number | null>(null)
  const [reading, setReading] = useState(false)
  const [showText, setShowText] = useState(false)
  const [ask, setAsk] = useState(false)
  // الأسئلة التي علّمها الطالب ليرجع إليها (تُحفظ على الجهاز حتى لو خرج ورجع)
  const fKey = `banan-flags-${item.id}`
  const [flags, setFlags] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(fKey) ?? '[]') } catch { return [] } })
  const toggleFlag = (id: string) => {
    SND.tap()
    setFlags((f) => { const n = f.includes(id) ? f.filter((x) => x !== id) : [...f, id]; try { localStorage.setItem(fKey, JSON.stringify(n)) } catch { /* */ } return n })
  }
  const flagBtn = (id: string) => (
    <button type="button" className={'sp-flag' + (flags.includes(id) ? ' on' : '')} onClick={() => toggleFlag(id)} aria-pressed={flags.includes(id)}>
      {flags.includes(id) ? '🚩 مُعلَّم' : '🏳️ علّم للمراجعة'}
    </button>
  )
  const [review, setReview] = useState(false) // تأكيد التسليم داخل الصفحة (نوافذ المتصفح المنبثقة لا تعمل في كل الأجهزة)
  const saveT = useRef<number | undefined>(undefined)
  useEffect(() => {
    api<Started | Result>({ action: item.submitted ? 'result' : 'start', assignmentId: item.id })
      .then((d) => { setData(d); if (!d.done) { setAns(d.saved ?? {}); if (d.passage && d.fresh) setReading(true) } }).catch((e) => setErr(e.message))
  }, [item])
  const submit = useCallback(async () => {
    if (busy) return
    setBusy(true)
    try { const r = await api<Result>({ action: 'submit', assignmentId: item.id, answers: ans }); SND.win(); setData(r); try { localStorage.removeItem(`banan-flags-${item.id}`) } catch { /* */ } } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }, [ans, busy, item.id])
  // كل ١٥ ثانية: نتحقق من آخر موعد (قد تمدّده المعلمة أو تُنهي الامتحان أو تحذفه)
  const ansRef = useRef(ans); ansRef.current = ans
  const playing = !!data && !data.done
  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => {
      if (document.hidden) return
      api<{ done: false; closesAt: string | null } | Result>({ action: 'ping', assignmentId: item.id, answers: ansRef.current })
        .then((r) => {
          if (r.done) { setData(r); return }
          setData((d) => (d && !d.done && d.closesAt !== r.closesAt ? { ...d, closesAt: r.closesAt } : d))
        })
        .catch((e) => { if (/غير متاحة|غير موجودة/.test(String(e?.message))) setErr('ألغت المعلمة هذه المهمة.') })
    }, 15000)
    return () => clearInterval(t)
  }, [playing, item.id])
  // عدّاد الوقت والتسليم التلقائي عند انتهائه
  useEffect(() => {
    if (!data || data.done || !data.closesAt) return
    const end = Date.parse(data.closesAt)
    const t = setInterval(() => { const s = Math.max(0, Math.round((end - Date.now()) / 1000)); setLeft(s); if (s === 0) { clearInterval(t); submit() } }, 1000)
    return () => clearInterval(t)
  }, [data, submit])
  const set = (id: string, v: unknown) => {
    const next = { ...ans, [id]: v }
    setAns(next)
    clearTimeout(saveT.current)
    saveT.current = window.setTimeout(() => api({ action: 'save', assignmentId: item.id, answers: next }).catch(() => {}), 800)
  }

  if (err) return <div className="sp-app"><main className="sp-main"><div className="sp-err">{err}</div><button type="button" className="sp-btn" onClick={onExit}>رجوع</button></main></div>
  if (!data) return <div className="sp-center"><span className="sp-spin" /></div>
  if (data.done) return <ResultView r={data} onExit={onExit} />
  if (data.html) return (
    <div className="sp-app sp-play sp-htmlact">
      <header className="sp-top">
        <button type="button" className="sp-out" onClick={onExit}>→ خروج</button>
        <div><b>{data.title}</b><small>{data.finished ? 'أنجزته ✓ — يمكنك اللعب مرة أخرى' : 'نشاط تفاعلي'}</small></div>
        {left != null && left < 3 * 3600 && <span className={'sp-time' + (left < 60 ? ' low' : '')}>⏱ {N(Math.floor(left / 60))}:{String(left % 60).padStart(2, '0').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])}</span>}
      </header>
      <iframe className="sp-actframe" title={data.title} srcDoc={activityDoc(data.html)} sandbox="allow-scripts allow-forms allow-modals" allow="autoplay; fullscreen" />
      <footer className="sp-actfoot">
        {data.finished ? <button type="button" className="sp-btn" onClick={onExit}>رجوع إلى مهامي</button>
          : <button type="button" className="sp-btn gold" disabled={busy} onClick={submit}>✅ انتهيت من النشاط</button>}
      </footer>
    </div>
  )
  const qs = data.questions
  // مهمة إنجليزية: الأسئلة والخيارات من اليسار لليمين
  const en = (() => { const t = JSON.stringify(qs.map((x) => [x.q, x.options])); return (t.match(/[A-Za-z]/g) ?? []).length > 2 * (t.match(/[\u0600-\u06FF]/g) ?? []).length })()
  const q = qs[i]
  const clock = left != null && left < 3 * 3600 && <span className={'sp-time' + (left < 60 ? ' low' : '')}>⏱ {N(Math.floor(left / 60))}:{String(left % 60).padStart(2, '0').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])}</span>
  const passage = data.passage && (
    <article className="sp-passage">
      {data.passage.title && <h2>{data.passage.title}</h2>}
      {data.passage.text.split(/\n+/).filter(Boolean).map((p, k) => <p key={k}>{p}</p>)}
    </article>
  )
  if (reading) return (
    <div className="sp-app sp-play">
      <header className="sp-top">
        <button type="button" className="sp-out" onClick={onExit}>→ خروج</button>
        <div><b>{data.title}</b><small>اقرأ النص جيدًا</small></div>
        {clock}
      </header>
      <main className="sp-main">
        {passage}
        <button type="button" className="sp-btn gold" onClick={() => { SND.tap(); setReading(false) }}>قرأت النص — ابدأ الأسئلة</button>
      </main>
    </div>
  )
  const answered = qs.filter((x) => isAnswered(x, ans[x.id])).length
  const paged = !young && qs.length > 3 && (['exam', 'worksheet', 'quiz'].includes(item.kind) || !!data.passage || qs.some((x) => x.section))
  // صفحات حسب السؤال الرئيسي: كل سؤال رئيسي بفروعه بصفحة وحدة (والطويل بينقسم كل ١٠)
  const groups = qGroups(qs)
  const lab = qLabels(qs, groups)
  const mainOf = (k: number) => lab[k].split('.')[0]
  const pageOf = (k: number) => Math.max(0, groups.findIndex((g) => g.includes(k)))
  const wide = DEVICE === 'laptop' && !!data.passage
  const header = (sub: string) => (
    <>
      <header className="sp-top">
        <button type="button" className="sp-out" onClick={onExit}>→ خروج</button>
        <div><b>{data.title}</b><small>{sub}</small></div>
        {clock}
      </header>
      <div className="sp-prog"><i style={{ width: `${(answered / qs.length) * 100}%` }} /></div>
    </>
  )
  const dots = (
    <div className="sp-dots grouped">
      {groups.map((g, gi) => (
        <span key={gi} className={'sp-dgrp' + (g.every((k) => isAnswered(qs[k], ans[qs[k].id])) ? ' all' : '')}>
          {g.map((k) => { const x = qs[k]; return <button key={x.id} type="button" className={(paged ? (pageOf(k) === pageOf(i) ? 'cur ' : '') : (k === i ? 'cur ' : '')) + (isAnswered(x, ans[x.id]) ? 'on ' : '') + (flags.includes(x.id) ? 'flag' : '')}
            onClick={() => { setReview(false); setI(k); if (paged) setTimeout(() => document.getElementById('q-' + x.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60) }} aria-label={`سؤال ${lab[k]}`}>{lab[k]}</button> })}
        </span>
      ))}
    </div>
  )
  if (paged && review) {
    const empty = qs.map((x, k) => ({ x, k })).filter(({ x }) => !isAnswered(x, ans[x.id]))
    const marked = qs.map((x, k) => ({ x, k })).filter(({ x }) => flags.includes(x.id))
    const jump = (x: PQ, k: number) => { setReview(false); setI(k); setTimeout(() => document.getElementById('q-' + x.id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60) }
    return (
      <div className="sp-app sp-play">
        {header('راجع إجاباتك قبل التسليم')}
        <main className="sp-main">
          <div className="sp-card center" style={{ width: '100%' }}>
            <div className="sp-big">{empty.length || marked.length ? '🧐' : '✅'}</div>
            <h2>{empty.length ? empty.length === 1 ? 'بقي سؤال واحد بدون إجابة' : empty.length === 2 ? 'بقي سؤالان بدون إجابة' : `بقي ${N(empty.length)} ${empty.length <= 10 ? 'أسئلة' : 'سؤالًا'} بدون إجابة` : 'أجبت عن كل الأسئلة'}</h2>
            {empty.length > 0 && <p>اضغط على رقم السؤال لترجع إليه:</p>}
            {empty.length > 0 && <div className="sp-dots">{empty.map(({ x, k }) => <button key={x.id} type="button" onClick={() => jump(x, k)}>{lab[k]}</button>)}</div>}
            {marked.length > 0 && (
              <div className="sp-marked">
                <p>🚩 علّمت {marked.length === 1 ? 'سؤالًا واحدًا' : marked.length === 2 ? 'سؤالين' : `${N(marked.length)} ${marked.length <= 10 ? 'أسئلة' : 'سؤالًا'}`} لتراجعه. اضغط لترجع إليه:</p>
                <div className="sp-dots">{marked.map(({ x, k }) => <button key={x.id} type="button" className={'flag' + (isAnswered(x, ans[x.id]) ? ' on' : '')} onClick={() => jump(x, k)}>{lab[k]}</button>)}</div>
              </div>
            )}
          </div>
          <div className="sp-nav">
            <button type="button" className="sp-btn ghost" disabled={busy} onClick={() => setReview(false)}>رجوع إلى الأسئلة</button>
            <button type="button" className="sp-btn gold" disabled={busy} onClick={() => submit()}>{busy ? 'جارٍ التسليم…' : `سلّم الآن (${N(answered)}/${N(qs.length)})`}</button>
          </div>
        </main>
      </div>
    )
  }
  if (paged) {
    const pages = groups.length
    const p = pageOf(i)
    const goP = (n: number) => { setI(groups[n][0]); window.scrollTo({ top: 0, behavior: 'smooth' }) }
    const grp = groups[p].map((k) => qs[k])
    const head = grp[0]?.section
    const multi = grp.length > 1
    return (
      <div className="sp-app sp-play">
        {header(`${data.mode === 'live' ? 'نشاط الحصة' : 'مهمة'} · السؤال ${mainOf(groups[p][0])} من ${lab.length ? mainOf(lab.length - 1) : N(pages)}`)}
        <main className={'sp-main' + (wide ? ' sp-split' : '')}>
          {wide && <aside className="sp-side">{passage}</aside>}
          <div className="sp-col">
          {data.passage && !wide && <button type="button" className="sp-btn ghost sp-showtext" onClick={() => setShowText((v) => !v)}>{showText ? 'أخفِ النص ▲' : '📖 ارجع إلى النص ▼'}</button>}
          {showText && !wide && passage}
          {dots}
          <div className={'sp-group' + (multi ? ' multi' : '')}>
            {head && <div className="sp-ghead" dir={en ? 'ltr' : undefined}><span className="sp-qn">{mainOf(groups[p][0])}</span><h2>{head}</h2>{grp[0]?.points != null && <small>({N(Math.round(grp.reduce((a, x) => a + (x.points || 0), 0) * 100) / 100)} علامات)</small>}</div>}
            {grp.map((q, k) => (
              <div key={q.id} id={'q-' + q.id} dir={en ? 'ltr' : undefined} className={'sp-q sp-qp' + (multi ? ' sub' : '') + (isAnswered(q, ans[q.id]) ? ' done' : '')}>
                <span className="sp-qn">{lab[groups[p][k]]}</span>
                {flagBtn(q.id)}
                {q.stage && <span className="sp-stage">{q.stage}</span>}
                {!head && q.section && <small>{q.section}</small>}
                {q.img && (k === 0 || grp[k - 1].img !== q.img) && <img className="sp-qimg" src={q.img} alt="" />}<h2>{q.type === 'fill' || q.type === 'text' ? q.q.replace(/_{2,}|\.{3,}|…/g, ' ____ ') : q.q}</h2>
                <Answer q={q} v={ans[q.id]} text={data.passage?.text ?? ''} set={(v) => { SND.tap(); set(q.id, v) }} />
              </div>
            ))}
          </div>
          <div className="sp-nav">
            <button type="button" className="sp-btn ghost" disabled={p === 0} onClick={() => goP(p - 1)}>الصفحة السابقة</button>
            {p < pages - 1
              ? <button type="button" className="sp-btn" onClick={() => goP(p + 1)}>الصفحة التالية</button>
              : <button type="button" className="sp-btn gold" onClick={() => { setReview(true); window.scrollTo({ top: 0 }) }}>راجع وسلّم</button>}
          </div>
          </div>
        </main>
      </div>
    )
  }
  return (
    <div className="sp-app sp-play">
      <header className="sp-top">
        <button type="button" className="sp-out" onClick={onExit}>→ خروج</button>
        <div><b>{data.title}</b><small>{data.mode === 'live' ? 'نشاط الحصة' : 'مهمة'} · سؤال {lab[i]}</small></div>
        {clock}
      </header>
      <div className="sp-prog"><i style={{ width: `${(answered / qs.length) * 100}%` }} /></div>
      <main className="sp-main">
        {data.passage && q.type !== 'pick' && <button type="button" className="sp-btn ghost sp-showtext" onClick={() => setShowText((v) => !v)}>{showText ? 'أخفِ النص ▲' : '📖 ارجع إلى النص ▼'}</button>}
        {showText && q.type !== 'pick' && passage}
        <div className="sp-q sp-qf" dir={en ? 'ltr' : undefined}>
          {flagBtn(q.id)}
          {q.stage && <span className="sp-stage">{q.stage}</span>}
          {q.section && <small>{q.section}</small>}
          {q.img && <img className="sp-qimg" src={q.img} alt="" />}<h2>{q.type === 'fill' ? q.q.replace(/_{2,}|\.{3,}|…/g, ' ____ ') : q.q}</h2>
          <Answer q={q} v={ans[q.id]} text={data.passage?.text ?? ''} set={(v) => { SND.tap(); set(q.id, v) }} />
        </div>
        <div className="sp-dots">
          {qs.map((x, k) => <button key={x.id} type="button" className={(k === i ? 'cur ' : '') + (isAnswered(x, ans[x.id]) ? 'on ' : '') + (flags.includes(x.id) ? 'flag' : '')} onClick={() => setI(k)} aria-label={`سؤال ${lab[k]}`}>{lab[k]}</button>)}
        </div>
        <div className="sp-nav">
          <button type="button" className="sp-btn ghost" disabled={i === 0} onClick={() => setI(i - 1)}>السابق</button>
          {i < qs.length - 1
            ? <button type="button" className="sp-btn" onClick={() => setI(i + 1)}>التالي</button>
            : (ask ? (
              <span className="sp-ask">
                <b>{answered < qs.length ? `بقي ${N(qs.length - answered)} بدون إجابة. ` : ''}{flags.length ? `🚩 ${N(flags.length)} مُعلَّم للمراجعة. ` : ''}متأكد؟</b>
                <button type="button" className="sp-btn gold" disabled={busy} onClick={() => submit()}>{busy ? 'جارٍ التسليم…' : 'نعم، سلّم'}</button>
                <button type="button" className="sp-btn" disabled={busy} onClick={() => setAsk(false)}>رجوع</button>
              </span>
            ) : <button type="button" className="sp-btn gold" onClick={() => setAsk(true)}>{`سلّم (${N(answered)}/${N(qs.length)})`}</button>)}
        </div>
      </main>
    </div>
  )
}

/** ترقيم متل ورقة الامتحان: السؤال الرئيسي ٤ وفروعه ٤.١، ٤.٢… (السؤال بلا فروع = ٤) */
const qKey = (x: PQ) => (x.section ? 'T|' + x.section : x.id.split('-')[0]) // نفس عنوان السؤال الرئيسي = نفس السؤال
function qGroups(qs: PQ[]): number[][] {
  const out: number[][] = []
  let cur: number[] = [], key = ''
  qs.forEach((x, k) => { const sk = qKey(x); if (cur.length && (sk !== key || cur.length >= 10)) { out.push(cur); cur = [] } key = sk; cur.push(k) })
  if (cur.length) out.push(cur)
  return out
}
function qLabels(qs: PQ[], groups = qGroups(qs)): string[] {
  const lab: string[] = []
  // الأقسام المقسومة (أكثر من ١٠ فروع) بتكمل نفس رقم السؤال
  let g = 0, prevSec = ''
  groups.forEach((grp) => {
    const sec = qKey(qs[grp[0]])
    const cont = sec === prevSec
    if (!cont) g++
    const base = cont ? lab.filter((_, k) => qs[k] && qKey(qs[k]) === sec).length : 0
    const single = !cont && grp.length === 1
    grp.forEach((k, j) => { lab[k] = single ? N(g) : `${N(g)}.${N(base + j + 1)}` })
    prevSec = sec
  })
  return lab
}

function isAnswered(q: PQ, v: unknown) {
  if (q.paper) return true
  if (v == null || v === '') return false
  if (q.type === 'order') return Array.isArray(v) && v.length === q.items!.length
  if (q.type === 'match') return Array.isArray(v) && v.filter(Boolean).length === q.left!.length
  return true
}

function Answer({ q, v, set, text }: { q: PQ; v: unknown; set: (v: unknown) => void; text: string }) {
  if (q.type === 'pick') return <Pick text={text} v={typeof v === 'string' ? v : ''} set={set} />
  if (q.type === 'dict') return <Dict key={q.id} say={q.say ?? ''} v={typeof v === 'string' ? v : ''} set={set} />
  if (q.type === 'mcq' || q.type === 'fill') return (
    <div className="sp-opts">{q.options!.map((o, k) => <button key={k} type="button" className={v === k ? 'sel' : ''} onClick={() => set(k)}>{o}</button>)}</div>
  )
  if (q.type === 'tf') return (
    <div className="sp-opts two"><button type="button" className={v === true ? 'sel' : ''} onClick={() => set(true)}>✔️ صح</button><button type="button" className={v === false ? 'sel' : ''} onClick={() => set(false)}>❌ خطأ</button></div>
  )
  if (q.type === 'text') return <input className="sp-in" value={String(v ?? '')} onChange={(e) => set(e.target.value)} placeholder="اكتب الإجابة هنا" />
  if (q.type === 'short' && q.paper) return <div className="sp-paper">✍️ أجب عن هذا السؤال على الورقة، وستصحّحه معلّمتك.</div>
  if (q.type === 'short') return <textarea className="sp-in" rows={4} value={String(v ?? '')} onChange={(e) => set(e.target.value)} placeholder="اكتب إجابتك" />
  if (q.type === 'order') return <Order items={q.items!} v={Array.isArray(v) ? (v as string[]) : []} set={set} />
  if (q.type === 'match') return <Match left={q.left!} right={q.right!} v={Array.isArray(v) ? (v as string[]) : []} set={set} />
  return null
}

/** الإملاء: يسمع الطالب الجملة بصوت الجهاز ويكتبها */
function arVoice() { try { return window.speechSynthesis?.getVoices().find((x) => x.lang?.toLowerCase().startsWith('ar')) ?? null } catch { return null } }
function Dict({ say, v, set }: { say: string; v: string; set: (v: unknown) => void }) {
  const [ok, setOk] = useState<boolean | null>(() => (window.speechSynthesis ? (arVoice() ? true : null) : false))
  const [times, setTimes] = useState(0)
  useEffect(() => {
    const ss = window.speechSynthesis
    if (!ss) return
    const check = () => setOk(!!arVoice())
    ss.addEventListener?.('voiceschanged', check)
    const t = setTimeout(check, 1500) // بعض الأجهزة تحمّل الأصوات متأخرة
    return () => { ss.removeEventListener?.('voiceschanged', check); clearTimeout(t); ss.cancel() }
  }, [])
  const speak = (rate: number) => {
    const ss = window.speechSynthesis
    if (!ss) return
    ss.cancel()
    const u = new SpeechSynthesisUtterance(say)
    u.lang = 'ar-SA'
    const voice = arVoice()
    if (voice) u.voice = voice
    u.rate = rate
    ss.speak(u)
    setTimes((n) => n + 1)
  }
  return (
    <div className="sp-dict">
      {ok === false
        ? <p className="sp-hint">جهازك لا يدعم النطق بالعربية. اطلب من المعلّمة أن تقرأ الجملة لك، ثم اكتبها.</p>
        : <div className="sp-listen">
            <button type="button" className="sp-btn gold" onClick={() => speak(0.85)}>🔊 استمع</button>
            <button type="button" className="sp-btn ghost" onClick={() => speak(0.55)}>🐢 ببطء</button>
            {times > 0 && <small>استمعت {N(times)} {times === 1 ? 'مرة' : 'مرات'}</small>}
          </div>}
      <textarea className="sp-in sp-dict-in" rows={2} dir="rtl" lang="ar" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
        value={v} onChange={(e) => set(e.target.value)} placeholder="اكتب الجملة هنا" />
    </div>
  )
}

/** «اضغط على الكلمة في النص»: كل كلمة في النص زر */
function Pick({ text, v, set }: { text: string; v: string; set: (v: unknown) => void }) {
  const clean = (w: string) => w.replace(/[^\p{L}\p{M}\p{N}]/gu, '')
  return (
    <div>
      <p className="sp-hint">{v ? <>اخترت: <b>{v}</b> — المس كلمة أخرى للتغيير.</> : 'المس الكلمة المطلوبة في النص.'}</p>
      <div className="sp-passage sp-pick">
        {text.split(/\n+/).filter(Boolean).map((p, k) => (
          <p key={k}>{p.split(/\s+/).filter(Boolean).map((w, j) => {
            const c = clean(w)
            return c ? <button key={j} type="button" className={c === v ? 'sel' : ''} onClick={() => set(c === v ? '' : c)}>{w}</button> : <span key={j}>{w} </span>
          })}</p>
        ))}
      </div>
    </div>
  )
}

function Order({ items, v, set }: { items: string[]; v: string[]; set: (v: unknown) => void }) {
  const rest = items.filter((x) => !v.includes(x))
  return (
    <div>
      <p className="sp-hint">المس العناصر بالترتيب الصحيح. المس عنصرًا في الأعلى لإرجاعه.</p>
      <div className="sp-slots">{items.map((_, k) => <button key={k} type="button" className={v[k] ? 'on' : ''} onClick={() => v[k] && set(v.filter((_x, j) => j !== k))}>{N(k + 1)}. {v[k] ?? ''}</button>)}</div>
      <div className="sp-opts">{rest.map((x) => <button key={x} type="button" onClick={() => set([...v, x])}>{x}</button>)}</div>
    </div>
  )
}

function Match({ left, right, v, set }: { left: string[]; right: string[]; v: string[]; set: (v: unknown) => void }) {
  const [cur, setCur] = useState<number | null>(null)
  const used = new Set(v.filter(Boolean))
  return (
    <div className="sp-match">
      <p className="sp-hint">المس عبارة من اليمين، ثم ما يناسبها من اليسار.</p>
      <div className="sp-mcols">
        <div>{left.map((l, k) => <button key={k} type="button" className={(cur === k ? 'cur ' : '') + (v[k] ? 'on' : '')} onClick={() => setCur(k)}>{l}{v[k] && <small>← {v[k]}</small>}</button>)}</div>
        <div>{right.map((r) => <button key={r} type="button" className={used.has(r) ? 'used' : ''} disabled={cur == null} onClick={() => {
          if (cur == null) return
          const nx = left.map((_, k) => (v[k] === r ? '' : v[k] ?? ''))
          nx[cur] = r; set(nx); setCur(null)
        }}>{r}</button>)}</div>
      </div>
    </div>
  )
}

function ResultView({ r, onExit }: { r: Result; onExit: () => void }) {
  const scored = r.showResults && r.max != null
  const p = r.max ? (r.score ?? 0) / r.max : 0
  const stars = p >= 0.9 ? 3 : p >= 0.6 ? 2 : p > 0 ? 1 : 0
  const list = useMemo(() => r.questions ?? [], [r.questions])
  return (
    <div className="sp-app sp-result">
      <main className="sp-main">
        <div className="sp-card center">
          <div className="sp-big">{scored ? (p >= 0.6 ? '🎉' : '💪') : '✅'}</div>
          <h1>{scored ? (p >= 0.9 ? 'ممتاز!' : p >= 0.6 ? 'أحسنت!' : 'حاول أكثر في المرة القادمة') : 'تم التسليم، أحسنت!'}</h1>
          <p>{r.title}</p>
          {scored && (
            <>
              <div className="sp-stars">{[0, 1, 2].map((k) => <span key={k} className={k < stars ? 'on' : ''}>★</span>)}</div>
              <div className="sp-mark">{N(r.score ?? 0)} / {N(r.max ?? 0)}</div>
              {r.review && <small>* بعض الأسئلة تصحّحها المعلمة لاحقًا</small>}
            </>
          )}
          {list.length > 0 && r.detail && (
            <div className="sp-review">
              {(() => { const lb = qLabels(list); return list.map((q, k) => <div key={q.id} className={r.detail![q.id]?.ok === true ? 'ok' : r.detail![q.id]?.ok === false ? 'no' : 'rv'}>{lb[k]} — {q.q}</div>) })()}
            </div>
          )}
          <button type="button" className="sp-btn" onClick={onExit}>رجوع إلى مهامي</button>
        </div>
      </main>
    </div>
  )
}
