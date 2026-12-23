/** 🧭 مسارات بنان — لكل وحدة محطات، ولكل محطة مستويات: فهم ← سهل ← متوسط ← تحدي ← كويز. لكل مادة هويتها. نجوم بلا علامات. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { CardView, Feedback, ItemView, MarkText, Passage, Tx, complete } from '../features/paths/item'
import type { Card, PItem, Verdict } from '../features/paths/item'
import { N, sb, tone } from './core'
import { Listen } from './Listen'
import type { Gloss } from '../features/paths/speech'
import './paths.css'

type Lv = 'learn' | 'aloud' | 'easy' | 'medium' | 'hard' | 'quiz' | 'support' | 'champ' | 'review'
interface Station { id: number; title: string; levels: Lv[]; stars: Record<string, number>; learned: boolean; quiz: string | null; hasAloud: boolean; free?: boolean; aloud: string | null }
export interface PUnit { id: number; title: string; lang: 'ar' | 'en'; subject: string; classStars: number; goal: number; stations: Station[] }
export interface PTask { id: number; station: number; unit: number; level: string; due: string; late: boolean; redo?: boolean }
/** مهام اليوم لطلاب التجربة (تنزل من الإدارة أو حسب الأداء) */
export interface PilotTask { id: number; kind: 'path' | 'mental' | 'lit' | 'spelling' | 'homework' | 'write' | 'talk'; title?: string | null; step?: string | null; mins?: number | null; exam?: boolean; station: number | null; unit: number | null; level: string | null; due?: string; late?: boolean }
export interface Prog { week: { day: string; n: number; done: number }[]; skills: { k: string; done: number; total: number }[] }
export interface PList { units: PUnit[]; tasks: PTask[]; pilot?: { prog?: Prog | null; tasks: PilotTask[]; ask: PilotTask[]; done: PilotTask[] } | null }
interface Pass { title: string; text: string }

// أعطال طلاب التجربة تُسجَّل وحدها عند الإدارة
let pilotOn = false, lastPlace = 'الرئيسية'
export const setPilot = (x: boolean) => { pilotOn = x }
export function pilotLog(text: string) { if (pilotOn && text && !/ResizeObserver/.test(text)) sb?.functions.invoke('paths', { body: { action: 'pilot_issue', auto: true, text, place: lastPlace } }).catch(() => {}) }
if (typeof window !== 'undefined') {
  window.addEventListener('error', (e) => pilotLog(`خطأ في الشاشة: ${e.message}`))
  window.addEventListener('unhandledrejection', (e) => pilotLog(`خطأ في الشاشة: ${String((e.reason as Error)?.message ?? e.reason)}`))
}
export async function pathsCall<T>(body: Record<string, unknown>): Promise<T> {
  if (!sb) throw new Error('الموقع غير متصل.')
  const { data, error } = await sb.functions.invoke('paths', { body })
  if (error) {
    let msg = 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.'
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error } catch { /* */ }
    if (!String(body.action).startsWith('pilot_')) pilotLog(`${msg} (${body.action})`)
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data as T
}

const S = {
  tap: () => tone(660, 0.05, 0, 'sine'), ok: () => { tone(784, 0.1); tone(1175, 0.16, 0.08) }, no: () => tone(262, 0.2),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, i * 0.12)),
}
const LVS: { k: Lv; n: string; d: string }[] = [
  { k: 'learn', n: 'فهم الفكرة', d: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.5 1 2.5h6c0-1 .2-1.7 1-2.5A6 6 0 0 0 12 3z' },
  { k: 'aloud', n: 'قراءة جهرية', d: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6' },
  { k: 'easy', n: 'سهل', d: 'M5 13l4 4L19 7' },
  { k: 'medium', n: 'متوسط', d: 'M20 13a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM12 2v11m-3-3 3 3 3-3' },
  { k: 'hard', n: 'التحدي', d: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 1.5-2 .5-6 2-9.5z' },
  { k: 'quiz', n: 'كويز المحطة', d: 'M13 2 5 14h6l-1 8 8-12h-6z' },
]
const PLAY = ['easy', 'medium', 'hard']
const sum = (s: Station) => PLAY.reduce((a, k) => a + (s.stars[k] ?? 0), 0)
const Stars = ({ n }: { n: number }) => <span className="pa-str" role="img" aria-label={`${n} من ٣ نجوم`}>{'★'.repeat(n)}{'☆'.repeat(3 - n)}</span>
const isDone = (s: Station, k: Lv) => (k === 'learn' ? s.learned : k === 'quiz' ? s.quiz === 'done' : k === 'aloud' ? s.aloud === 'sent' || s.aloud === 'ok' : (s.stars[k] ?? 0) > 0)
function unlocked(s: Station, k: Lv) {
  if (!s.levels.includes(k)) return false
  if (s.free || k === 'learn' || k === 'quiz') return true
  if (k === 'aloud') return !s.levels.includes('learn') || s.learned
  const i = PLAY.indexOf(k)
  return i === 0 ? !s.levels.includes('learn') || s.learned : !s.levels.includes(PLAY[i - 1] as Lv) || (s.stars[PLAY[i - 1]] ?? 0) > 0
}

type Theme = 'math' | 'ar' | 'en'
const themeOf = (u: PUnit): Theme => (u.lang === 'en' ? 'en' : /رياض/.test(u.subject) ? 'math' : 'ar')
const thClass = (t: Theme) => `pa pt-dark th-${t}`
// شكل المحطة لكل مادة: دائرة بتدريج هندسي، نجمة ثمانية، سداسي
const SHAPE: Record<Theme, React.ReactNode> = {
  math: <><circle cx="50" cy="50" r="38" className="f" />{Array.from({ length: 24 }, (_, i) => <path key={i} className="t" d={`M50 ${i % 6 ? 5 : 2}V9`} transform={`rotate(${i * 15} 50 50)`} />)}</>,
  ar: <><path className="t" d="M50 2 64 16H84V36L98 50 84 64V84H64L50 98 36 84H16V64L2 50 16 36V16H36z" /><path className="f" d="M50 10 61.5 22H78V38.5L90 50 78 61.5V78H61.5L50 90 38.5 78H22V61.5L10 50 22 38.5V22H38.5z" /></>,
  en: <><path className="t" d="M50 2 91.6 26V74L50 98 8.4 74V26z" /><path className="f" d="M50 11 83.8 30.5V69.5L50 89 16.200 69.5V30.5z" /></>,
}
interface Stop { key: string | number; label: string; ltr?: boolean; sub: React.ReactNode; mark: React.ReactNode; state: 'done' | 'cur' | 'open' | 'lock'; onClick: () => void }
const ROW = 132
/** خط السير: محطات متعرّجة على خط واحد، والجزء المنجز مضاء */
function Route({ stops, theme }: { stops: Stop[]; theme: Theme }) {
  const x = (i: number) => (i % 2 ? 26 : 74), y = (i: number) => ROW * i + ROW / 2
  const seg = (i: number) => { const a = y(i), b = y(i + 1), m = (a + b) / 2; return `M${x(i)} ${a}C${x(i)} ${m} ${x(i + 1)} ${m} ${x(i + 1)} ${b}` }
  return (
    <div className="pa-route" style={{ height: ROW * stops.length }}>
      <svg className="pa-line" viewBox={`0 0 100 ${ROW * stops.length}`} preserveAspectRatio="none" aria-hidden="true">
        {stops.slice(1).map((_, i) => <g key={i}><path className="rail" d={seg(i)} />{stops[i].state === 'done' && <path className="lit" d={seg(i)} />}</g>)}
      </svg>
      {stops.map((s, i) => {
        const right = x(i) > 50
        return (
          <div key={s.key}>
            <button type="button" className={'pa-stop ' + s.state} disabled={s.state === 'lock'} aria-label={s.label} style={{ left: `${x(i)}%`, top: y(i) }} onClick={s.onClick}>
              <svg viewBox="0 0 100 100" aria-hidden="true">{SHAPE[theme]}</svg><span>{s.mark}</span>
            </button>
            <div className={'pa-tag ' + s.state} style={{ top: y(i), ...(right ? { right: 'calc(26% + 58px)', left: 0, textAlign: 'left' } : { left: 'calc(26% + 58px)', right: 0, textAlign: 'right' }) }}>
              <b dir={s.ltr ? 'ltr' : 'rtl'}>{s.label}</b>{s.sub}
            </div>
          </div>
        )
      })}
    </div>
  )
}
/** نجوم الصف كله معًا: هدف جماعي بلا ترتيب بين الطلاب */
const ClassGoal = ({ have, goal }: { have: number; goal: number }) => (
  <section className="pa-goal"><div><b>هدف الصف</b><span>{N(have)} من {N(goal)} نجمة</span></div><i><u style={{ width: `${Math.min(100, (have / goal) * 100)}%` }} /></i><p>نجومك ونجوم زملائك تتجمّع هنا للوصول إلى الهدف معًا.</p></section>
)

/** الدرس عند الطالب ثلاث خطوات، ولا يرى اسم مستواه: افهم، تدرّب، أثبت */
export const stepOf = (k: string) => (k === 'learn' ? 0 : k === 'quiz' ? 2 : 1)
export const stepName = (k: string) => (k === 'learn' ? 'افهم' : k === 'quiz' ? 'أثبت' : k === 'aloud' ? 'اقرأ بصوتك' : k === 'champ' ? 'أسئلة أعمق' : 'تدرّب')
export const levelName = (k: string) => ({ support: 'تدريب قصير', champ: 'أسئلة أعمق' } as Record<string, string>)[k] ?? LVS.find((l) => l.k === k)?.n ?? ''
export function Paths({ units: u0, unit, station, level, then, onExit }: { units: PUnit[]; unit: number; station?: number; level?: string; /** جولة التدريب التي تلي الشرح في الجلسة نفسها */ then?: string; onExit: () => void }) {
  const [units, setUnits] = useState(u0)
  const [view, setView] = useState<{ k: 'unit' } | { k: 'map' | 'learn' | 'aloud'; s: number } | { k: 'play'; s: number; lv: Lv; n: number }>(!station ? { k: 'unit' } : !level ? { k: 'map', s: station } : level === 'learn' || level === 'aloud' ? { k: level, s: station } : { k: 'play', s: station, lv: level as Lv, n: 0 })
  const load = useCallback(() => pathsCall<PList>({ action: 'list' }).then((x) => setUnits(x.units)).catch(() => {}), [])
  const u = units.find((x) => x.id === unit)
  useEffect(() => { window.scrollTo(0, 0) }, [view])
  if (!u) return <div className="pa pt-dark"><main><p>هذه الوحدة غير متاحة الآن.</p><button type="button" className="pa-btn" onClick={onExit}>رجوع</button></main></div>
  const s = view.k === 'unit' ? null : u.stations.find((x) => x.id === view.s)!
  const en = u.lang === 'en', th = themeOf(u)
  lastPlace = `${s?.title ?? u.title}${view.k === 'play' ? ' · ' + levelName(view.lv) : view.k === 'aloud' ? ' · قراءة جهرية' : view.k === 'learn' ? ' · فهم الفكرة' : ''}`
  const map = () => { if (level) { onExit(); return } load(); if (s) setView({ k: 'map', s: s.id }) }
  const go = (k: Lv) => { S.tap(); setView(k === 'learn' || k === 'aloud' ? { k, s: s!.id } : { k: 'play', s: s!.id, lv: k, n: Date.now() }) }
  if (s && view.k === 'learn') return <Learn direct={!!level} s={s} en={en} th={th} onMap={map} last={!then && !!level} onDone={() => { S.win(); if (then) setView({ k: 'play', s: s.id, lv: then as Lv, n: Date.now() }); else if (level === 'learn') onExit(); else map() }} />
  if (s && view.k === 'aloud') return <Aloud direct={!!level} s={s} en={en} th={th} onMap={map} />
  if (s && view.k === 'play') return <Play key={view.n} onHome={level ? onExit : undefined} s={s} lv={view.lv} en={en} th={th} onMap={map} onGo={(k) => { load(); go(k) }} />
  if (s) {
    const lvs = LVS.filter((l) => (l.k !== 'aloud' || s.hasAloud) && (!pilotOn || s.levels.includes(l.k)))
    const cur = lvs.findIndex((l) => l.k !== 'quiz' && unlocked(s, l.k) && !isDone(s, l.k))
    const no = u.stations.indexOf(s) + 1
    return (
      <div className={thClass(th)}><Top title={u.subject} back="المحطات" onBack={() => setView({ k: 'unit' })} />
        <main className="pa-narrow"><div className="pa-head"><small>المحطة {N(no)} من {N(u.stations.length)}</small><h1 dir={en ? 'ltr' : 'rtl'}>{s.title}</h1></div>
          <Route theme={th} stops={lvs.map((l, i) => {
            const quizDone = l.k === 'quiz' && s.quiz === 'done', ok = unlocked(s, l.k) && !quizDone
            const sub = !s.levels.includes(l.k) ? 'لم تفتحه المعلمة بعد' : l.k === 'learn' ? (s.learned ? 'راجعه متى شئت' : 'ابدأ من هنا') : l.k === 'quiz' ? (quizDone ? 'تم التسليم' : 'محاولة واحدة') : l.k === 'aloud' && ok ? ({ sent: 'وصل تسجيلك إلى معلمتك', ok: 'اعتمدته معلمتك', redo: 'تدرّب على الكلمات الملوّنة ثم سجّل' }[s.aloud ?? ''] ?? 'سجّل ضمن الوقت') : ok ? null : 'مقفل الآن'
            return { key: l.k, label: l.n, sub: sub ? <small>{sub}</small> : <Stars n={s.stars[l.k] ?? 0} />, mark: <svg className="ic" viewBox="0 0 24 24"><path d={l.d} /></svg>,
              state: quizDone || (ok && isDone(s, l.k)) ? 'done' : !ok ? 'lock' : i === cur ? 'cur' : 'open', onClick: () => { if (!quizDone) go(l.k) } } as Stop
          })} /></main></div>
    )
  }
  const now = u.stations.findIndex((x) => x.levels.length > 0 && sum(x) < 3)
  return (
    <div className={thClass(th)}><Top title={u.subject} back="الرئيسية" onBack={onExit} />
      <main className="pa-narrow"><div className="pa-head"><small>{N(u.stations.length)} محطات، ثم امتحان الوحدة</small><h1 dir={en ? 'ltr' : 'rtl'}>{u.title}</h1></div>
        <ClassGoal have={u.classStars} goal={u.goal} />
        <Route theme={th} stops={u.stations.map((x, i) => {
          const on = x.levels.length > 0
          return { key: x.id, label: x.title, ltr: en, mark: en ? i + 1 : N(i + 1), sub: on ? <span className="pa-str">★ <em>{N(sum(x))} / {N(9)}</em></span> : <small>تُفتح لاحقًا</small>,
            state: !on ? 'lock' : i === now ? 'cur' : sum(x) >= 3 ? 'done' : 'open', onClick: () => { S.tap(); setView({ k: 'map', s: x.id }) } } as Stop
        })} /></main></div>
  )
}
const Top = ({ title, back, onBack, children }: { title: string; back: string; onBack: () => void; children?: React.ReactNode }) => (
  <header className="pa-top"><button type="button" onClick={onBack}>→ {back}</button>{children ?? <b>{title}</b>}</header>
)
const Bar = ({ n, i, tw }: { n: number; i: number; tw?: boolean[] }) => <div className="pa-bar" role="img" aria-label={`${i + 1} من ${n}`}>{Array.from({ length: n }, (_, k) => <i key={k} className={k < i ? (tw?.[k] ? 'f' : 'd') : ''} />)}</div>

function Learn({ s, en, th, onMap, onDone, direct, last }: { direct?: boolean; last?: boolean; s: Station; en: boolean; th: Theme; onMap: () => void; onDone: () => void }) {
  const [d, setD] = useState<{ cards: Card[]; passage: Pass | null } | null>(null)
  const [i, setI] = useState(0), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { pathsCall<{ cards: Card[]; passage: Pass | null }>({ action: 'learn', station: s.id }).then(setD).catch((e) => setErr(e.message)) }, [s.id])
  const n = (d?.cards.length ?? 0) + (d?.passage ? 1 : 0)
  const text = !!d?.passage && i === 0, c = d?.cards[i - (d.passage ? 1 : 0)]
  const next = async () => { S.tap(); if (i < n - 1) { setI(i + 1); window.scrollTo(0, 0); return } setBusy(true); try { await pathsCall({ action: 'learned', station: s.id }); onDone() } catch (e) { setErr((e as Error).message); setBusy(false) } }
  return (
    <div className={thClass(th)}><Top title={s.title} back={direct ? 'واجباتي' : 'المحطة'} onBack={onMap}>{n > 0 && <Bar n={n} i={i + 1} />}</Top>
      <main className="pa-play">{err && <p className="pa-err">{err}</p>}{!d ? !err && <div className="pa-load" /> : <>
        <h1 dir={en ? 'ltr' : 'rtl'}>{text ? d.passage!.title : c?.title}</h1>
        {text ? <article className="pa-read" dir={en ? 'ltr' : 'rtl'}>{d.passage!.text.split('\n').map((p, k) => <p key={k}>{p}</p>)}</article> : c && <CardView key={i} c={c} en={en} />}
        <div className="pa-row">{i > 0 && <button type="button" className="pa-btn g" onClick={() => setI(i - 1)}>السابق</button>}<button type="button" className="pa-btn" disabled={busy} onClick={next}>{i < n - 1 ? 'التالي' : last ? 'فهمت' : 'فهمت، إلى التدريب'}</button></div></>}
      </main></div>
  )
}

const mmss = (x: number, en: boolean) => { const t = `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`; return en ? t : t.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]) }
/** قراءة جهرية: النص على الشاشة، وعدّاد تنازلي بالوقت الذي حددته المعلمة. إذا انتهى الوقت قبل النص يعيد الطالب المحاولة. */
function Aloud({ s, en, th, onMap, direct }: { direct?: boolean; s: Station; en: boolean; th: Theme; onMap: () => void }) {
  const [d, setD] = useState<{ title: string; text: string; limit: number; tries: number; status: string | null; feedback: string | null; words?: number[]; many?: boolean; listen?: boolean; gloss?: Gloss[] } | null>(null)
  const [phase, setPhase] = useState<'listen' | 'intro' | 'rec' | 'late' | 'review' | 'sent'>('intro')
  const [sec, setSec] = useState(0), [url, setUrl] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const R = useRef<{ rec?: MediaRecorder; st?: MediaStream; chunks: Blob[]; t0: number; took: number; blob?: Blob; late: boolean }>({ chunks: [], t0: 0, took: 0, late: false })
  useEffect(() => { pathsCall<NonNullable<typeof d>>({ action: 'aloud', station: s.id }).then((x) => { setD(x); if (x.listen && x.status !== 'ok' && x.status !== 'sent') setPhase('listen') }).catch((e) => setErr(e.message)); const r = R.current; return () => { if (r.rec) r.rec.onstop = null; r.st?.getTracks().forEach((t) => t.stop()) } }, [s.id])
  const stop = useCallback((late: boolean) => { const r = R.current; r.took = (Date.now() - r.t0) / 1000; r.late = late; if (r.rec?.state === 'recording') r.rec.stop() }, [])
  useEffect(() => {
    if (phase !== 'rec' || !d) return
    const i = setInterval(() => { const x = (Date.now() - R.current.t0) / 1000; setSec(x); if (x >= d.limit) stop(true) }, 200)
    return () => clearInterval(i)
  }, [phase, d, stop])
  const start = async () => {
    setErr(''); setBusy(true)
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true }); const r = R.current; r.st = st
      const { limit } = await pathsCall<{ limit: number }>({ action: 'aloud_try', station: s.id }); setD((x) => x && { ...x, limit, tries: x.tries + 1 })
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac'].find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(m))
      const rec = new MediaRecorder(st, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined); r.rec = rec; r.chunks = []
      rec.ondataavailable = (e) => { if (e.data.size) r.chunks.push(e.data) }
      rec.onstop = () => { st.getTracks().forEach((t) => t.stop()); if (r.late) { setPhase('late'); S.no(); return } r.blob = new Blob(r.chunks, { type: rec.mimeType || 'audio/webm' }); setUrl((u) => { if (u) URL.revokeObjectURL(u); return URL.createObjectURL(r.blob!) }); setPhase('review') }
      rec.start(); r.t0 = Date.now(); setSec(0); setPhase('rec')
    } catch (e) {
      R.current.st?.getTracks().forEach((t) => t.stop())
      const n = (e as { name?: string })?.name
      pilotLog(`تعذّر التسجيل: ${n ?? ''} ${(e as Error)?.message ?? ''}`.trim())
      setErr(n === 'NotFoundError' ? 'لا يوجد ميكروفون في هذا الجهاز.' : n === 'NotAllowedError' ? 'اسمح للموقع باستعمال الميكروفون: اضغط «سماح / Allow» عندما يسألك المتصفح، ثم حاول مرة أخرى.' : e instanceof Error ? e.message : 'تعذّر التسجيل.')
    } finally { setBusy(false) }
  }
  const send = async () => {
    const r = R.current; if (!r.blob || !sb) return
    setBusy(true); setErr('')
    try {
      const mime = r.blob.type || 'audio/webm', secs = Math.max(1, Math.round(r.took))
      const { path, token } = await pathsCall<{ path: string; token: string }>({ action: 'aloud_url', station: s.id, mime, secs })
      const up = await sb.storage.from('recordings').uploadToSignedUrl(path, token, r.blob, { contentType: mime.split(';')[0] })
      if (up.error) throw new Error('تعذّر رفع التسجيل. تأكد من الإنترنت وحاول مرة أخرى.')
      await pathsCall({ action: 'aloud_done', station: s.id, path, secs }); S.win(); setPhase('sent')
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const left = d ? Math.max(0, d.limit - sec) : 0
  if (phase === 'sent') return <div className={thClass(th)}><main className="pa-play pa-res"><h1>وصل تسجيلك إلى معلمتك</h1><p>أنهيت النص ضمن الوقت. ستستمع معلمتك إلى قراءتك وتخبرك برأيها.</p><button type="button" className="pa-btn" onClick={onMap}>{direct ? 'إلى واجباتي' : 'المحطة'}</button></main></div>
  return (
    <div className={thClass(th)}><Top title="قراءة جهرية" back={direct ? 'واجباتي' : 'المحطة'} onBack={onMap}>{phase === 'rec' ? <span className={'pa-clock' + (left < 15 ? ' low' : '')} role="timer">{mmss(Math.ceil(left), en)}</span> : <b>قراءة جهرية</b>}</Top>
      <main className="pa-play">{err && <p className="pa-err">{err}</p>}{!d ? !err && <div className="pa-load" /> : <>
        {phase === 'listen' && <Listen station={s.id} title={d.title} text={d.text} gloss={d.gloss ?? []} marks={d.words ?? []} onReady={() => setPhase('intro')} note={<>{d.feedback && <p className="pa-note"><b>ملاحظة معلمتك:</b> {d.feedback}</p>}{!!d.words?.length && <p className="pa-note">الكلمات الملوّنة أخطأت فيها من قبل. اضغط عليها لتسمعها.</p>}</>} />}
        {phase === 'intro' && <><h1>اقرأ النص بصوت واضح خلال {mmss(d.limit, en)} دقيقة</h1>
          <p className="pa-note">{d.status === 'ok' ? 'اعتمدت معلمتك قراءتك لهذا النص. أحسنت.' : d.status === 'sent' ? 'وصل تسجيلك إلى معلمتك. يمكنك إرسال تسجيل أفضل بدلًا منه.' : d.status === 'redo' ? (d.many ? 'في التسجيل أخطاء كثيرة، حاول مرة ثانية.' : 'طلبت معلمتك أن تعيد القراءة.') : 'يتوقف التسجيل وحده عند انتهاء الوقت. إن لم تُنهِ النص، أعد المحاولة، فكل مرة ستكون أسرع.'}</p>
          {d.feedback && <p className="pa-note"><b>ملاحظة معلمتك:</b> {d.feedback}</p>}
          {!!d.words?.length && <p className="pa-note">الكلمات الملوّنة تحتاج إلى تدريب. {d.status === 'ok' ? 'اقرأها بصوت واضح حتى تتقنها.' : 'اقرأ كل كلمة منها بصوت واضح، ثم ابدأ التسجيل.'}</p>}
          {d.status !== 'ok' && <div className="pa-row"><button type="button" className="pa-btn" disabled={busy} onClick={start}>ابدأ التسجيل</button>{d.listen && <button type="button" className="pa-btn g" onClick={() => setPhase('listen')}>ارجع إلى الاستماع</button>}</div>}</>}
        {phase === 'late' && <><h1>انتهى الوقت قبل أن تنهي النص</h1><p className="pa-note">هذه المحاولة رقم {N(d.tries)}. لم يُرسل شيء. أعد قراءة الكلمات الصعبة أولًا، ثم حاول من جديد.</p><div className="pa-row"><button type="button" className="pa-btn" disabled={busy} onClick={start}>حاول مرة أخرى</button>{d.listen && <button type="button" className="pa-btn g" onClick={() => setPhase('listen')}>ارجع إلى الاستماع</button>}</div></>}
        {phase === 'review' && <><h1>أنهيت خلال {mmss(R.current.took, en)}</h1><p className="pa-note">استمع إلى تسجيلك، ثم أرسله إذا قرأت النص كاملًا.</p><audio controls src={url} style={{ width: '100%' }} /><div className="pa-row"><button type="button" className="pa-btn" disabled={busy} onClick={send}>{busy ? 'يُرسل…' : 'أرسل إلى معلمتي'}</button><button type="button" className="pa-btn g" disabled={busy} onClick={start}>أعد التسجيل</button></div></>}
        {phase !== 'review' && phase !== 'listen' && <article className="pa-read" dir={en ? 'ltr' : 'rtl'}><h2>{d.title}</h2><MarkText text={d.text} marks={d.words ?? []} /></article>}
        {phase === 'rec' && <div className="pa-row pa-stick"><button type="button" className="pa-btn" onClick={() => stop(false)}>أنهيت القراءة</button></div>}</>}
      </main></div>
  )
}

interface Round { session: number; items: PItem[]; passage: Pass | null; done: string[] }
interface End { quiz?: boolean; stars?: number; best?: Record<string, number>; fixed?: number }
function Play({ s, lv, en, th, onMap, onGo, onHome }: { onHome?: () => void; s: Station; lv: Lv; en: boolean; th: Theme; onMap: () => void; onGo: (k: Lv) => void }) {
  const [r, setR] = useState<Round | null>(null), [i, setI] = useState(0), [v, setV] = useState<unknown>(), [res, setRes] = useState<Verdict | null>(null)
  const [end, setEnd] = useState<End | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [fixes, setFixes] = useState(0)
  const quiz = lv === 'quiz', onlyOnce = lv === 'support' || lv === 'champ'
  useEffect(() => { let on = true; pathsCall<Round>({ action: 'start', station: s.id, level: lv }).then((d) => { if (!on) return; const k = d.items.findIndex((x) => !d.done.includes(String(x.id))); setR(d); setI(k < 0 ? d.items.length - 1 : k); if (k < 0) finish(d.session) }).catch((e) => on && setErr(e.message)); return () => { on = false } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const finish = async (session: number) => { setBusy(true); try { const e = await pathsCall<End>({ action: 'finish', session }); if (e.quiz || e.stars) S.win(); setEnd(e); window.scrollTo(0, 0) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } }
  const next = async (items = r!.items) => { setErr(''); if (i < items.length - 1) { setI(i + 1); setV(undefined); setRes(null); window.scrollTo(0, 0) } else await finish(r!.session) }
  const send = async () => {
    if (!r || busy) return
    const q = r.items[i]; setBusy(true); setErr('')
    try {
      const a = await pathsCall<Verdict & { saved?: boolean; twin?: PItem; swap?: PItem[] | null }>({ action: 'answer', session: r.session, item: q.id, value: v })
      setBusy(false)
      if (quiz) { S.tap(); await next(); return }
      if (a.ok) { S.ok(); if (q.twin) setFixes((x) => x + 1) } else S.no()
      if (a.twin || a.swap) {
        // swap: باقي الورقة صار أصعب أو أسهل حسب إجاباته، والأسئلة العلاجية المنتظرة تبقى
        const l = a.swap ? [...r.items.slice(0, i + 1), ...r.items.slice(i + 1).filter((x) => x.twin), ...a.swap] : r.items.slice()
        if (a.twin) l.splice(Math.min(i + 3, l.length), 0, a.twin)
        setR({ ...r, items: l })
      }
      setRes(a)
      setTimeout(() => document.querySelector('.pt-fb')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60)
    } catch (e) { setErr((e as Error).message); setBusy(false) }
  }
  if (end) {
    const st = end.stars ?? 0, k = PLAY.indexOf(lv), nx = LVS.find((l) => l.k === PLAY[k + 1])!
    const can = !end.quiz && k >= 0 && k < 2 && s.levels.includes(nx.k) && (!!s.free || (end.best?.[lv] ?? 0) > 0)
    return <div className={thClass(th)}><main className="pa-play pa-res">
      {end.quiz ? <><h1>تم التسليم</h1><p>أحسنت، أنهيت هذه المحطة. وصلت إجاباتك إلى معلمتك، وستراجعان معًا ما يحتاج إلى تقوية.</p></> : <>
        <div className="pa-big" role="img" aria-label={`${st} من ٣ نجوم`}>{[1, 2, 3].map((j) => <svg key={j} viewBox="0 0 24 24" className={j <= st ? 'on' : ''}><path d="M12 1.8l3.1 6.7 7.3.9-5.4 5 1.4 7.2L12 18l-6.4 3.6L7 14.4l-5.4-5 7.3-.9z" /></svg>)}</div>
        <h1>{lv === 'champ' && st > 1 ? 'بطل التحدي' : ['اقتربت كثيرًا', 'بداية قوية', 'رائع جدًّا', 'إتقان كامل'][st]}</h1>
        <p>{fixes ? 'أخطأت ثم فهمت وأصلحت بنفسك، وهذا هو التعلّم الحقيقي. ' : ''}{onlyOnce && !(onHome && lv === 'support') ? (lv === 'champ' ? 'هذه أسئلة أعمق من المعتاد، ومجرد محاولتها تقوّيك.' : 'هذه جولة قصيرة تقوّيك في الأفكار التي تحتاج إلى تدريب.') : onHome ? (st === 0 ? 'أنهيت المطلوب اليوم. سيعود إليك تدريب أقصر على ما أخطأت فيه.' : lv === 'review' ? 'أنهيت مراجعة اليوم للامتحان.' : 'أنهيت المطلوب من هذا الدرس اليوم.') : st === 0 ? 'راجع بطاقات الفكرة ثم عد، فالأسئلة تتبدّل في كل جولة.' : st < 3 ? 'أعد الجولة لتجمع باقي النجوم، فالأسئلة تتبدّل في كل جولة.' : 'جمعت النجوم الثلاث في هذا المستوى.'}</p></>}
      <div className="pa-row">{onHome && <button type="button" className="pa-btn" onClick={onHome}>إلى واجباتي</button>}{!onHome && !end.quiz && st === 0 && s.levels.includes('learn') && <button type="button" className="pa-btn" onClick={() => onGo('learn')}>راجع الفكرة</button>}{!onHome && can && <button type="button" className="pa-btn" onClick={() => onGo(nx.k)}>إلى مستوى {nx.n}</button>}{!onHome && !end.quiz && !onlyOnce && <button type="button" className="pa-btn g" onClick={() => onGo(lv)}>أعد الجولة</button>}{!onHome && <button type="button" className="pa-btn g" onClick={onMap}>المحطة</button>}</div>
    </main></div>
  }
  const q = r?.items[i]
  return (
    <div className={thClass(th)}><Top title={s.title} back={onHome ? 'واجباتي' : quiz ? 'خروج' : 'المحطة'} onBack={onMap}>{r && <Bar n={r.items.length} i={i} tw={r.items.map((x) => !!x.twin)} />}</Top>
      <main className="pa-play">{err && <p className="pa-err">{err}</p>}{!q ? !err && <div className="pa-load" /> : <>
        {onlyOnce && i === 0 && !res && <p className="pa-note"><b>{levelName(lv)}.</b> {lv === 'champ' ? 'خمسة أسئلة أعمق من المعتاد. فكّر على مهل، فكل سؤال يحتاج أكثر من خطوة.' : 'خمسة أسئلة فقط على ما أخطأت فيه. خذ وقتك.'}</p>}
        {r!.passage && <Passage p={r!.passage} en={en} />}
        {q.twin && <b className="pa-twin">سؤال شبيه بالذي أخطأت فيه. جرّب من جديد.</b>}
        <h1 dir={en ? 'ltr' : 'rtl'}><Tx t={q.q} /></h1>
        <div dir={en ? 'ltr' : 'rtl'}><ItemView key={q.id} q={q} v={v} set={(x) => { S.tap(); setV(x) }} verdict={res} en={en} /></div>
        {res && <Feedback r={res} twin={q.twin} moved={q.kind === 'place' || q.kind === 'sort'} en={en} />}
        <div className="pa-row">{res ? <button type="button" className="pa-btn" disabled={busy} onClick={() => next()}>التالي</button> : <button type="button" className="pa-btn" disabled={busy || !complete(q, v)} onClick={send}>{quiz ? (i < r!.items.length - 1 ? 'التالي' : 'سلّم الكويز') : 'تأكيد'}</button>}</div></>}
      </main></div>
  )
}
