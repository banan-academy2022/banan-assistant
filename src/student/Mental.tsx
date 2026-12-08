/**
 * 🧠 الحساب الذهني — خريطة من ١٨ درجة في أربعة مستويات.
 * الدرجات المفتوحة يختارها المعلم لكل صف تدريجيًا. لكل درجة: بطاقة استراتيجية ← جولة ٢٠ سؤالًا ← نجوم؛ الإتقان = ٩٠٪ وسرعة معقولة.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { LEVELS, MAX_STAGE, ROUND, STAGES, compute, makeRound, show, stageOf } from '../features/mental/stages'
import type { MQ } from '../features/mental/stages'
import { N, sb, tone } from './core'
import './mental.css'

interface Task { id: number; stage: number; rounds: number; minStars: number; dueAt: string | null; note: string | null; done: number }
interface Prog { stage: number; stars: Record<string, number>; open: number[]; size: number; pass: number; tasks: Task[] }
interface Res { correct: number; total: number; avgMs: number; passed: boolean; stars: number; stage: number; up: boolean; totalMs?: number; limitMs?: number }

async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!sb) throw new Error('الموقع غير متصل.')
  const { data, error } = await sb.functions.invoke('mental-math', { body })
  if (error) {
    let msg = 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.'
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error } catch { /* */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data as T
}

const S = {
  key: () => tone(660, 0.04, 0, 'sine'),
  ok: () => { tone(784, 0.09, 0, 'sine'); tone(1175, 0.12, 0.07, 'sine') },
  no: () => tone(196, 0.22, 0, 'square'),
  up: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.32, i * 0.11)),
}
const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)

export function MentalMath({ onExit }: { onExit: () => void }) {
  const [p, setP] = useState<Prog | null>(null)
  const [err, setErr] = useState('')
  const [view, setView] = useState<{ k: 'map' } | { k: 'intro'; n: number } | { k: 'play'; n: number } | { k: 'res'; n: number; r: Res }>({ k: 'map' })
  const load = useCallback(() => call<Prog>({ action: 'get' }).then(setP).catch((e) => setErr(e.message)), [])
  useEffect(() => { load() }, [load])

  const size = p?.size ?? ROUND, pass = p?.pass ?? 90
  if (view.k === 'intro') return <Intro n={view.n} size={size} pass={pass} onBack={() => setView({ k: 'map' })} onGo={() => setView({ k: 'play', n: view.n })} />
  if (view.k === 'play') return <Play n={view.n} size={size} onQuit={() => setView({ k: 'map' })} onDone={(r) => { setView({ k: 'res', n: view.n, r }); load() }} />
  const open = new Set(p?.open ?? [1])
  const got = (n: number) => (p?.stars[String(n)] ?? 0) > 0
  /** الدرجة المقترحة: أول درجة مفتوحة لم تُتقن بعد */
  const nextOf = (after = 0) => STAGES.find((s) => s.n > after && open.has(s.n) && !got(s.n))?.n ?? null
  if (view.k === 'res') { const nx = nextOf(view.n); return <Result n={view.n} r={view.r} next={view.r.passed ? nx : null} onMap={() => setView({ k: 'map' })} onAgain={() => setView({ k: 'play', n: view.n })} onNext={() => nx && setView({ k: 'intro', n: nx })} /> }

  const cur = nextOf()
  const total = Object.values(p?.stars ?? {}).reduce((a, b) => a + b, 0)
  const done = STAGES.filter((s) => got(s.n)).length
  return (
    <div className="mm">
      <header className="mm-top">
        <button type="button" className="mm-x" onClick={onExit}>→ رجوع</button>
        <div className="mm-brand"><b>🧠 الحساب الذهني</b><small>كل يوم ٥ دقائق… وعقلك يصير أسرع</small></div>
        <span className="mm-chip">⭐ {N(total)}</span>
      </header>
      {err && <div className="mm-err">{err}</div>}
      {!p ? <div className="mm-load"><span /></div> : (
        <main className="mm-main">
          <section className="mm-hero">
            <div className="mm-ring" style={{ ['--p' as string]: `${(done / MAX_STAGE) * 360}deg` }}><b>{N(done)}</b><small>من {N(MAX_STAGE)}</small></div>
            <div>
              {cur == null ? <><h1>{done >= MAX_STAGE ? 'بطل الحساب الذهني 🏆' : 'أتقنت كل الدرجات المفتوحة 🌟'}</h1><p>{done >= MAX_STAGE ? 'حسّن نجومك في أي درجة.' : 'انتظر معلمتك لتفتح الدرجة التالية، وحسّن نجومك الآن.'}</p></>
                : <><h1>الدرجة {N(cur)}: {stageOf(cur).title}</h1><p>أتقنها بـ ٩٠٪ دقة لتأخذ نجومها</p>
                  <button type="button" className="mm-go" onClick={() => setView({ k: 'intro', n: cur })}>ابدأ الآن ←</button></>}
            </div>
          </section>
          {(p.tasks ?? []).length > 0 && (
            <section className="mm-tasks">
              <h2>📌 مطلوب من معلمتك</h2>
              {p.tasks.map((t) => {
                const ok = t.done >= t.rounds
                return (
                  <button key={t.id} type="button" className={'mm-task' + (ok ? ' ok' : '')} onClick={() => setView({ k: 'intro', n: t.stage })}>
                    <span className="mm-dot" style={{ background: LEVELS[stageOf(t.stage).level - 1].color }}>{N(t.stage)}</span>
                    <span className="mm-task-tx">
                      <b>{stageOf(t.stage).title}</b>
                      <small>{t.rounds === 1 ? 'جولة واحدة' : t.rounds === 2 ? 'جولتان' : `${N(t.rounds)} جولات`}{t.minStars ? ` · بـ ${'★'.repeat(t.minStars)} على الأقل` : ''}{t.dueAt ? ` · حتى ${new Date(t.dueAt).toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' })}` : ''}</small>
                      {t.note && <small className="mm-note">«{t.note}»</small>}
                    </span>
                    <span className="mm-task-n">{ok ? '✅' : `${N(t.done)}/${N(t.rounds)}`}</span>
                  </button>
                )
              })}
            </section>
          )}
          {LEVELS.map((lv) => (
            <section key={lv.n} className="mm-level" style={{ ['--lc' as string]: lv.color }}>
              <h2><span>{lv.icon}</span> المستوى {N(lv.n)}: {lv.title}</h2>
              <div className="mm-path">
                {STAGES.filter((s) => s.level === lv.n).map((s) => {
                  const st = p.stars[String(s.n)] ?? 0
                  const state = !open.has(s.n) ? 'lock' : got(s.n) ? 'done' : s.n === cur ? 'cur' : 'open'
                  return (
                    <button key={s.n} type="button" className={'mm-node ' + state} disabled={state === 'lock'} onClick={() => setView({ k: 'intro', n: s.n })}>
                      <span className="mm-dot">{state === 'lock' ? '🔒' : N(s.n)}</span>
                      <b>{s.title}</b>
                      <small>{s.example}</small>
                      {state === 'done' && <i className="mm-stars">{stars(st)}</i>}
                      {state === 'cur' && <i className="mm-now">أنت هنا</i>}
                      {state === 'lock' && <i className="mm-soon">تفتحها المعلمة</i>}
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </main>
      )}
    </div>
  )
}

function Intro({ n, size, pass, onBack, onGo }: { n: number; size: number; pass: number; onBack: () => void; onGo: () => void }) {
  const s = stageOf(n), lv = LEVELS[s.level - 1]
  return (
    <div className="mm mm-center" style={{ ['--lc' as string]: lv.color }}>
      <div className="mm-card">
        <span className="mm-tag">{lv.icon} المستوى {N(s.level)} · الدرجة {N(n)}</span>
        <h1>{s.title}</h1>
        <div className="mm-tip">
          <b>💡 {s.tip.title}</b>
          <ol>{s.tip.lines.map((l, i) => <li key={i} style={{ animationDelay: `${0.25 + i * 0.35}s` }}>{l}</li>)}</ol>
        </div>
        <p className="mm-rule">{N(size)} سؤالًا · احسب في رأسك واكتب الجواب · أتقنها بـ {N(Math.ceil((size * pass) / 100))} إجابة صحيحة</p>
        <div className="mm-row">
          <button type="button" className="mm-btn ghost" onClick={onBack}>الخريطة</button>
          <button type="button" className="mm-btn" onClick={onGo}>ابدأ الجولة ⚡</button>
        </div>
      </div>
    </div>
  )
}

function Play({ n, size, onQuit, onDone }: { n: number; size: number; onQuit: () => void; onDone: (r: Res) => void }) {
  const [qs] = useState<MQ[]>(() => makeRound(n, size))
  const [i, setI] = useState(0)
  const [val, setVal] = useState('')
  const [fb, setFb] = useState<null | { ok: boolean; ans: number; late?: boolean }>(null)
  const [streak, setStreak] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const log = useRef<{ a: number; b: number; op: string; given: number; ms: number; ok: boolean }[]>([])
  const t0 = useRef(performance.now())
  const start = useRef(performance.now())
  const ended = useRef(false)
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 200); return () => clearInterval(id) }, [])
  const q = qs[i]
  /** وقت السؤال: ٢٫٥ ضعف الهدف؛ ووقت الجولة كلها: ضعف الهدف لكل سؤال */
  const qLimit = (x: MQ) => stageOf(x.stage).target * 2500
  const limit = qLimit(q)
  const roundLimit = useRef(qs.reduce((a, x) => a + stageOf(x.stage).target * 2000, 0)).current
  const el = performance.now() - t0.current
  const roundEl = performance.now() - start.current
  const roundLeft = Math.max(0, Math.ceil((roundLimit - roundEl) / 1000))

  const finish = useCallback(async () => {
    ended.current = true
    setBusy(true)
    const totalMs = Math.round(performance.now() - start.current)
    try { onDone({ ...(await call<Res>({ action: 'finish', stage: n, qs: log.current })), totalMs, limitMs: roundLimit }) } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(false) }
  }, [n, onDone, roundLimit])

  /** انتهى وقت السؤال: يُحسب خطأً ويظهر الجواب الصحيح ثم ننتقل */
  const late = useCallback(() => {
    if (fb || ended.current) return
    log.current.push({ a: q.a, b: q.b, op: q.op, given: -1, ms: Math.round(limit), ok: false })
    setFb({ ok: false, ans: compute(q), late: true }); setStreak(0); S.no()
    setTimeout(() => {
      setFb(null); setVal('')
      if (ended.current) return
      if (i + 1 >= qs.length) finish()
      else { setI(i + 1); t0.current = performance.now() }
    }, 1400)
  }, [fb, q, limit, i, qs.length, finish])
  /** انتهى وقت الجولة: الأسئلة الباقية بلا إجابة، ونسلّم */
  const timeUp = useCallback(() => {
    if (ended.current) return
    ended.current = true
    for (let k = log.current.length; k < qs.length; k++) log.current.push({ a: qs[k].a, b: qs[k].b, op: qs[k].op, given: -1, ms: Math.round(qLimit(qs[k])), ok: false })
    S.no(); finish()
  }, [qs, finish])
  useEffect(() => {
    if (busy || ended.current) return
    if (roundEl >= roundLimit) timeUp()
    else if (!fb && el >= limit) late()
  })

  const submit = useCallback(() => {
    if (fb || !val) return
    const ans = compute(q), given = Number(val), ok = given === ans
    log.current.push({ a: q.a, b: q.b, op: q.op, given, ms: Math.round(performance.now() - t0.current), ok })
    setFb({ ok, ans }); setStreak((s) => (ok ? s + 1 : 0)); if (ok) S.ok(); else S.no()
    setTimeout(() => {
      setFb(null); setVal('')
      if (ended.current) return
      if (i + 1 >= qs.length) finish()
      else { setI(i + 1); t0.current = performance.now() }
    }, ok ? 380 : 1400)
  }, [fb, val, q, i, qs.length, finish])

  const press = useCallback((k: string) => {
    if (fb || busy) return
    if (k === 'ok') return submit()
    S.key()
    if (k === 'del') setVal((v) => v.slice(0, -1))
    else setVal((v) => (v.length < 5 ? (v === '0' ? k : v + k) : v))
  }, [fb, busy, submit])

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const d = '٠١٢٣٤٥٦٧٨٩'.indexOf(e.key)
      if (/^[0-9]$/.test(e.key)) press(e.key)
      else if (d >= 0) press(String(d))
      else if (e.key === 'Backspace') press('del')
      else if (e.key === 'Enter') press('ok')
    }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [press])

  const okCount = log.current.filter((x) => x.ok).length
  return (
    <div className="mm mm-play">
      <header className="mm-top">
        <button type="button" className="mm-x" onClick={onQuit}>✕ إنهاء</button>
        <div className="mm-brand"><b>الدرجة {N(n)}</b><small>{stageOf(n).title}</small></div>
        <span className={'mm-clock' + (roundLeft <= 10 ? ' low' : '')}>⏱ {N(Math.floor(roundLeft / 60))}:{N(String(roundLeft % 60).padStart(2, '0'))}</span>
        <span className={'mm-chip' + (streak >= 3 ? ' fire' : '')}>{streak >= 3 ? `🔥 ${N(streak)}` : `✔ ${N(okCount)}`}</span>
      </header>
      <div className="mm-segs">{qs.map((_, k) => <i key={k} className={k < log.current.length ? (log.current[k].ok ? 'ok' : 'no') : k === i ? 'cur' : ''} />)}</div>
      <main className="mm-stage">
        <div className={'mm-q' + (fb ? (fb.ok ? ' ok' : ' no') : '') + (q.text ? ' word' : '')}>
          <div className="mm-timer"><i className={el / limit > 0.75 ? 'low' : ''} style={{ width: `${fb ? 0 : Math.max(0, 100 - (el / limit) * 100)}%` }} /></div>
          <small className="mm-qsec">{fb ? '' : `${N(Math.max(0, Math.ceil((limit - el) / 1000)))} ث`}</small>
          <div className="mm-expr">{show(q, N)}{!q.text && ' ='}</div>
          <div className="mm-ans">{fb && fb.late ? <><small className="mm-late">⏰ انتهى الوقت</small> <b>{N(fb.ans)}</b></> : fb && !fb.ok ? <><s>{N(val)}</s> <b>{N(fb.ans)}</b></> : val ? N(val) : <span className="mm-cursor">؟</span>}</div>
        </div>
        {err && <div className="mm-err">{err} <button type="button" className="mm-btn" onClick={finish}>أعد الإرسال</button></div>}
        <div className="mm-pad" dir="ltr">
          {['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((k) => <button key={k} type="button" onClick={() => press(k)}>{N(k)}</button>)}
          <button type="button" className="del" onClick={() => press('del')} aria-label="مسح">⌫</button>
          <button type="button" onClick={() => press('0')}>{N(0)}</button>
          <button type="button" className="ok" disabled={!val || !!fb || busy} onClick={() => press('ok')} aria-label="تأكيد">✓</button>
        </div>
        <small className="mm-count">سؤال {N(i + 1)} من {N(qs.length)}{q.stage !== n ? ' · مراجعة 🔁' : ''}</small>
      </main>
    </div>
  )
}

function Result({ n, r, next, onMap, onAgain, onNext }: { n: number; r: Res; next: number | null; onMap: () => void; onAgain: () => void; onNext: () => void }) {
  useEffect(() => { if (r.passed) S.up() }, [r.passed])
  const pct = Math.round((r.correct / r.total) * 100)
  const sec = (r.avgMs / 1000).toFixed(1)
  const t = stageOf(n).target
  const advice = r.passed ? (r.stars < 3 ? `للنجمة الثالثة: حاول أن تجيب خلال ${N(t)} ثوانٍ للسؤال.` : 'أداء بطل! سرعة ودقة معًا.')
    : pct < 90 ? 'ركّز على الدقة قبل السرعة، وارجع لبطاقة الطريقة الذكية.' : 'دقتك ممتازة! الآن حاول أن تكون أسرع قليلًا.'
  return (
    <div className="mm mm-center">
      <div className={'mm-card res' + (r.passed ? ' win' : '')}>
        {r.passed && <div className="mm-confetti">{Array.from({ length: 24 }, (_, k) => <i key={k} style={{ left: `${(k * 37) % 100}%`, animationDelay: `${(k % 8) * 0.12}s` }} />)}</div>}
        <div className="mm-big">{r.passed ? (r.up ? '🏅' : '🌟') : '💪'}</div>
        <h1>{r.passed ? (r.up ? 'أتقنت الدرجة!' : 'أحسنت!') : 'قربت! جرّب مرة ثانية'}</h1>
        <div className="mm-starsbig">{[0, 1, 2].map((k) => <span key={k} className={k < r.stars ? 'on' : ''} style={{ animationDelay: `${0.3 + k * 0.25}s` }}>★</span>)}</div>
        <div className="mm-stats">
          <div><b>{N(r.correct)}/{N(r.total)}</b><small>صحيحة</small></div>
          <div><b>{N(pct)}٪</b><small>الدقة</small></div>
          <div><b>{Number(sec).toLocaleString('ar-EG')}</b><small>ثانية للسؤال</small></div>
        </div>
        {r.totalMs != null && <p className="mm-time">⏱ أنجزت الجولة في <b>{N(Math.round(r.totalMs / 1000))} ثانية</b>{r.limitMs ? ` من ${N(Math.round(r.limitMs / 1000))}` : ''}{r.limitMs && r.totalMs >= r.limitMs - 300 ? ' — انتهى وقت الجولة' : ''}</p>}
        <p className="mm-rule">{advice}</p>
        {r.passed && next != null && <p className="mm-unlock">⬅ التالي: الدرجة {N(next)} — {stageOf(next).title}</p>}
        <div className="mm-row">
          <button type="button" className="mm-btn ghost" onClick={onMap}>الخريطة</button>
          <button type="button" className={'mm-btn' + (r.passed && next != null ? ' ghost' : '')} onClick={onAgain}>أعد الجولة</button>
          {r.passed && next != null && <button type="button" className="mm-btn" onClick={onNext}>الدرجة التالية ←</button>}
        </div>
      </div>
    </div>
  )
}
