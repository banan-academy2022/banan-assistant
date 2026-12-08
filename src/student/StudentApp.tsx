/**
 * بنان للطلاب — واجهة الطالب على التابلت:
 * دخول باسم المستخدم وكلمة السر ← «الآن في الحصة» و«مهامي» و«نتائجي» ← حلّ سؤال بعد سؤال ← التصحيح التلقائي.
 */
import { createClient } from '@supabase/supabase-js'
import type { Session } from '@supabase/supabase-js'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import logoMark from '../assets/logo-mark.webp'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
// مفتاح تخزين مستقل حتى لا تختلط جلسة الطالب بجلسة الطاقم على نفس الجهاز
const sb = url && key ? createClient(url, key, { auth: { storageKey: 'banan-student-auth' } }) : null
const emailOf = (u: string) => `${u.trim().toLowerCase()}@students.banan.academy`
const N = (x: number | string) => Number(x).toLocaleString('ar-EG')

async function api<T>(body: Record<string, unknown>): Promise<T> {
  if (!sb) throw new Error('الموقع غير متصل بقاعدة البيانات.')
  const { data, error } = await sb.functions.invoke('student-api', { body })
  if (error) {
    let msg = 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.'
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error } catch { /* */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data as T
}

/* ===== أصوات بسيطة ===== */
let AC: AudioContext | null = null
function tone(f: number, d: number, delay = 0, type: OscillatorType = 'triangle') {
  try {
    AC = AC || new AudioContext()
    const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain()
    o.type = type; o.frequency.value = f
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d)
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + 0.05)
  } catch { /* */ }
}
const SND = { tap: () => tone(880, 0.06, 0, 'sine'), win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, i * 0.12)) }

interface Me { id: number; name: string; className: string; username: string }
interface Item { id: number; title: string; mode: 'live' | 'task'; opensAt: string; closesAt: string | null; timeLimit: number | null; state: 'open' | 'upcoming' | 'closed'; subject: string; kind: string; submitted: boolean; started: boolean; score?: number; max?: number; review?: boolean }
interface PQ { id: string; type: 'mcq' | 'tf' | 'fill' | 'text' | 'order' | 'match' | 'short' | 'pick' | 'dict'; say?: string; q: string; options?: string[]; items?: string[]; left?: string[]; right?: string[]; points: number; section?: string; stage?: string }
interface Started { done: false; title: string; mode: 'live' | 'task'; closesAt: string | null; questions: PQ[]; saved: Record<string, unknown>; passage: { title: string; text: string } | null; fresh: boolean }
interface Result { done: true; title: string; showResults: boolean; score?: number; max?: number; review?: boolean; detail?: Record<string, { ok: boolean | null }>; questions?: PQ[]; answers?: Record<string, unknown> }

export default function StudentApp() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  useEffect(() => {
    if (!sb) { setSession(null); return }
    sb.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => sub.subscription.unsubscribe()
  }, [])
  if (session === undefined) return <div className="sp-center"><span className="sp-spin" /></div>
  return session ? <Home /> : <Login />
}

function Login() {
  const [u, setU] = useState('')
  const [p, setP] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!sb) return setErr('الموقع غير متصل بقاعدة البيانات.')
    setBusy(true); setErr('')
    const { error } = await sb.auth.signInWithPassword({ email: emailOf(u), password: p.trim() })
    setBusy(false)
    if (error) setErr('اسم المستخدم أو كلمة السر غير صحيحة.')
  }
  return (
    <div className="sp-login">
      <form className="sp-card" onSubmit={submit}>
        <img src={logoMark} alt="" width={84} height={84} />
        <h1>بنان للطلاب</h1>
        <p>أهلًا بك! اكتب اسم المستخدم وكلمة السر من بطاقتك.</p>
        <label>اسم المستخدم<input dir="ltr" autoCapitalize="none" autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} placeholder="b1002" /></label>
        <label>كلمة السر<input dir="ltr" type="password" inputMode="numeric" autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} /></label>
        {err && <div className="sp-err">{err}</div>}
        <button type="submit" className="sp-btn" disabled={busy || !u || !p}>{busy ? 'لحظة…' : 'دخول'}</button>
      </form>
    </div>
  )
}

function Home() {
  const [me, setMe] = useState<Me | null>(null)
  const [items, setItems] = useState<Item[] | null>(null)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<Item | null>(null)
  const [ask, setAsk] = useState<Item | null>(null)
  // مهمة بمدة شخصية: ننبّه الطالب قبل أول فتح لأن العدّاد يبدأ فورًا
  const go = (i: Item) => { SND.tap(); if (i.timeLimit && !i.started && !i.submitted) setAsk(i); else setOpen(i) }
  const load = useCallback(async () => {
    try { const l = await api<Item[]>({ action: 'list' }); setItems(l); setErr('') } catch (e) { setErr(e instanceof Error ? e.message : String(e)) }
  }, [])
  useEffect(() => {
    api<Me>({ action: 'me' }).then(setMe).catch((e) => setErr(e.message))
    load()
    const t = setInterval(() => { if (!document.hidden) load() }, 12000) // تظهر أنشطة الحصة الجديدة تلقائيًا
    return () => clearInterval(t)
  }, [load])
  if (open) return <Player item={open} onExit={() => { setOpen(null); load() }} />
  if (ask) return (
    <div className="sp-app sp-result"><main className="sp-main"><div className="sp-card center">
      <div className="sp-big">⏱️</div>
      <h1>{ask.title}</h1>
      <p>عندك <b>{N(ask.timeLimit!)} دقيقة</b> للحل، والوقت يبدأ <b>لحظة ما تضغط «ابدأ»</b> ولا يتوقف حتى لو خرجت.</p>
      <p>تأكد أنك جاهز ومعك وقت كافٍ.</p>
      <div className="sp-nav"><button type="button" className="sp-btn ghost" onClick={() => setAsk(null)}>ليس الآن</button>
        <button type="button" className="sp-btn gold" onClick={() => { const i = ask; setAsk(null); setOpen(i) }}>ابدأ</button></div>
    </div></main></div>
  )
  const live = (items ?? []).filter((i) => i.state === 'open' && i.mode === 'live' && !i.submitted)
  const todo = (items ?? []).filter((i) => i.state !== 'closed' && !i.submitted && !(i.mode === 'live' && i.state === 'open'))
  const done = (items ?? []).filter((i) => i.submitted || i.state === 'closed')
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
              <h2>📚 مهامي</h2>
              {!todo.length ? <p className="sp-empty">لا توجد مهام الآن. أحسنت! 🌟</p> : todo.map((i) => (
                <button key={i.id} type="button" className="sp-task" disabled={i.state === 'upcoming'} onClick={() => go(i)}>
                  <span className="sp-ic">{i.kind === 'game' ? '🎮' : i.kind === 'exam' ? '📝' : i.kind === 'quiz' ? '⚡' : '📄'}</span>
                  <span className="sp-tx"><b>{i.title}</b><small>{i.subject}{i.state === 'upcoming' ? ` · تبدأ ${when(i.opensAt)}` : i.closesAt ? ` · آخر موعد ${when(i.closesAt)}` : ''}{i.timeLimit ? ` · ⏱ ${N(i.timeLimit)} دقيقة من لحظة الفتح` : ''}</small></span>
                  <span className="sp-go">{i.state === 'upcoming' ? '⏳' : i.started ? 'أكمل' : 'ابدأ'}</span>
                </button>
              ))}
            </section>
            {done.length > 0 && (
              <section>
                <h2>⭐ نتائجي</h2>
                {done.map((i) => (
                  <button key={i.id} type="button" className="sp-task done" onClick={() => (i.submitted || i.started) && setOpen(i)} disabled={!i.submitted && !i.started}>
                    <span className="sp-ic">{i.submitted ? '✅' : '⌛'}</span>
                    <span className="sp-tx"><b>{i.title}</b><small>{i.subject}{!i.submitted ? ' · لم تُسلَّم' : ''}</small></span>
                    {i.score != null && <span className="sp-score">{N(i.score)}/{N(i.max ?? 0)}{i.review ? '*' : ''}</span>}
                  </button>
                ))}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  )
}
const when = (s: string) => new Date(s).toLocaleString('ar-EG', { weekday: 'short', hour: '2-digit', minute: '2-digit' })

function Player({ item, onExit }: { item: Item; onExit: () => void }) {
  const [data, setData] = useState<Started | Result | null>(null)
  const [err, setErr] = useState('')
  const [ans, setAns] = useState<Record<string, unknown>>({})
  const [i, setI] = useState(0)
  const [busy, setBusy] = useState(false)
  const [left, setLeft] = useState<number | null>(null)
  const [reading, setReading] = useState(false)
  const [showText, setShowText] = useState(false)
  const [ask, setAsk] = useState(false) // تأكيد التسليم داخل الصفحة (نوافذ المتصفح المنبثقة لا تعمل في كل الأجهزة)
  const saveT = useRef<number | undefined>(undefined)
  useEffect(() => {
    api<Started | Result>({ action: item.submitted ? 'result' : 'start', assignmentId: item.id })
      .then((d) => { setData(d); if (!d.done) { setAns(d.saved ?? {}); if (d.passage && d.fresh) setReading(true) } }).catch((e) => setErr(e.message))
  }, [item])
  const submit = useCallback(async (auto = false) => {
    if (busy) return
    setBusy(true)
    try { const r = await api<Result>({ action: 'submit', assignmentId: item.id, answers: ans }); SND.win(); setData(r) } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }, [ans, busy, item.id])
  // عدّاد الوقت والتسليم التلقائي عند انتهائه
  useEffect(() => {
    if (!data || data.done || !data.closesAt) return
    const end = Date.parse(data.closesAt)
    const t = setInterval(() => { const s = Math.max(0, Math.round((end - Date.now()) / 1000)); setLeft(s); if (s === 0) { clearInterval(t); submit(true) } }, 1000)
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
  const qs = data.questions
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
  return (
    <div className="sp-app sp-play">
      <header className="sp-top">
        <button type="button" className="sp-out" onClick={onExit}>→ خروج</button>
        <div><b>{data.title}</b><small>{data.mode === 'live' ? 'نشاط الحصة' : 'مهمة'} · سؤال {N(i + 1)} من {N(qs.length)}</small></div>
        {clock}
      </header>
      <div className="sp-prog"><i style={{ width: `${(answered / qs.length) * 100}%` }} /></div>
      <main className="sp-main">
        {data.passage && q.type !== 'pick' && <button type="button" className="sp-btn ghost sp-showtext" onClick={() => setShowText((v) => !v)}>{showText ? 'أخفِ النص ▲' : '📖 ارجع للنص ▼'}</button>}
        {showText && q.type !== 'pick' && passage}
        <div className="sp-q">
          {q.stage && <span className="sp-stage">{q.stage}</span>}
          {q.section && <small>{q.section}</small>}
          <h2>{q.type === 'fill' ? q.q.replace(/_{2,}|\.{3,}|…/g, ' ____ ') : q.q}</h2>
          <Answer q={q} v={ans[q.id]} text={data.passage?.text ?? ''} set={(v) => { SND.tap(); set(q.id, v) }} />
        </div>
        <div className="sp-dots">
          {qs.map((x, k) => <button key={x.id} type="button" className={(k === i ? 'cur ' : '') + (isAnswered(x, ans[x.id]) ? 'on' : '')} onClick={() => setI(k)} aria-label={`سؤال ${k + 1}`}>{N(k + 1)}</button>)}
        </div>
        <div className="sp-nav">
          <button type="button" className="sp-btn ghost" disabled={i === 0} onClick={() => setI(i - 1)}>السابق</button>
          {i < qs.length - 1
            ? <button type="button" className="sp-btn" onClick={() => setI(i + 1)}>التالي</button>
            : (ask ? (
              <span className="sp-ask">
                <b>{answered < qs.length ? `بقي ${N(qs.length - answered)} بدون إجابة. ` : ''}متأكد؟</b>
                <button type="button" className="sp-btn gold" disabled={busy} onClick={() => submit(false)}>{busy ? 'جارٍ التسليم…' : 'نعم، سلّم'}</button>
                <button type="button" className="sp-btn" disabled={busy} onClick={() => setAsk(false)}>رجوع</button>
              </span>
            ) : <button type="button" className="sp-btn gold" onClick={() => setAsk(true)}>{`سلّم (${N(answered)}/${N(qs.length)})`}</button>)}
        </div>
      </main>
    </div>
  )
}

function isAnswered(q: PQ, v: unknown) {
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
  const p = r.max ? (r.score ?? 0) / r.max : 0
  const stars = p >= 0.9 ? 3 : p >= 0.6 ? 2 : p > 0 ? 1 : 0
  const list = useMemo(() => r.questions ?? [], [r.questions])
  return (
    <div className="sp-app sp-result">
      <main className="sp-main">
        <div className="sp-card center">
          <div className="sp-big">{r.showResults ? (p >= 0.6 ? '🎉' : '💪') : '✅'}</div>
          <h1>{r.showResults ? (p >= 0.9 ? 'ممتاز!' : p >= 0.6 ? 'أحسنت!' : 'حاول أكثر في المرة القادمة') : 'تم التسليم'}</h1>
          <p>{r.title}</p>
          {r.showResults && r.max != null && (
            <>
              <div className="sp-stars">{[0, 1, 2].map((k) => <span key={k} className={k < stars ? 'on' : ''}>★</span>)}</div>
              <div className="sp-mark">{N(r.score ?? 0)} / {N(r.max)}</div>
              {r.review && <small>* بعض الأسئلة تصحّحها المعلمة لاحقًا</small>}
            </>
          )}
          {list.length > 0 && r.detail && (
            <div className="sp-review">
              {list.map((q, k) => <div key={q.id} className={r.detail![q.id]?.ok === true ? 'ok' : r.detail![q.id]?.ok === false ? 'no' : 'rv'}>{N(k + 1)}. {q.q}</div>)}
            </div>
          )}
          <button type="button" className="sp-btn" onClick={onExit}>رجوع لمهامي</button>
        </div>
      </main>
    </div>
  )
}
