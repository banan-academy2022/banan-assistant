/**
 * ✖️➗ رحلة الضرب والقسمة (المستوى ٣ من الحساب الذهني).
 * محطة لكل جدول، وكل محطة ٤ خطوات: تعلّم ← تدريب ← مراجعة مع اللي قبل ← إتقان بالوقت.
 * التصحيح والتقدّم بالخادم (mental-math: tt_finish).
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { TT_ORDER, TT_MULT, TT_STEPS, TT_PASS, makeSkip, makeTt, ttAnswer } from '../features/mental/times'
import type { TQ, TtOp, TtProg, TtStep } from '../features/mental/times'
import { N, sb, tone } from './core'

export interface TtInfo { tt: TtProg; ttSecs: number; ttSkip: boolean; ttFails: number }
interface Res { passed: boolean; correct: number; total: number; avgMs: number; tt: TtProg; moved: string; ttSkip: boolean; ttFails: number }
type Log = { a: number; b: number; op: string; given: number; ms: number; ok: boolean }

const S = {
  key: () => tone(660, 0.04, 0, 'sine'),
  ok: () => { tone(784, 0.09, 0, 'sine'); tone(1175, 0.12, 0.07, 'sine') },
  no: () => tone(196, 0.22, 0, 'square'),
  up: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.32, i * 0.11)),
}
const OPN = { x: 'الضرب', d: 'القسمة' } as const
const COLOR = { x: '#c58b16', d: '#2c8a8a' } as const
const qText = (q: Pick<TQ, 'a' | 'b' | 'op'>) => `${N(q.a)} ${q.op} ${N(q.b)}`
const tName = (op: TtOp, t: number) => (op === 'x' ? `جدول ${N(t)}` : `القسمة على ${N(t)}`)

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

export function Times({ info, onExit, onChanged }: { info: TtInfo; onExit: () => void; onChanged: () => void }) {
  const [p, setP] = useState(info)
  useEffect(() => setP(info), [info])
  const [view, setView] = useState<{ k: 'map' } | { k: 'intro'; skip?: boolean } | { k: 'play'; skip?: boolean } | { k: 'res'; r: Res; skip?: boolean; was: { op: TtOp; st: number; step: TtStep } }>({ k: 'map' })
  const tt = p.tt
  const op: TtOp = tt.op ?? 'x', st = tt.st ?? 0, step = (tt.step ?? 0) as TtStep, t = TT_ORDER[st]
  const done = !!tt.done
  const failsLeft = 3 - (p.ttFails ?? 0)

  if (view.k === 'intro') return <Intro op={op} st={st} step={step} skip={!!view.skip} secs={p.ttSecs} failsLeft={failsLeft} onBack={() => setView({ k: 'map' })} onGo={() => setView({ k: 'play', skip: view.skip })} />
  if (view.k === 'play') return (
    <Play op={op} st={st} step={step} skip={!!view.skip} secs={p.ttSecs} miss={tt.miss ?? {}}
      onQuit={() => setView({ k: 'map' })}
      onDone={(r) => { setP({ tt: r.tt, ttSecs: p.ttSecs, ttSkip: r.ttSkip, ttFails: r.ttFails }); setView({ k: 'res', r, skip: view.skip, was: { op, st, step } }); onChanged() }} />
  )
  if (view.k === 'res') return <Result r={view.r} op={view.was.op} st={view.was.st} step={view.was.step} skip={!!view.skip} onMap={() => setView({ k: 'map' })} onNext={() => setView({ k: 'intro' })} />

  const cur = (o: TtOp, i: number) => !done && o === op && i === st
  const passedSt = (o: TtOp, i: number) => done || (o === 'x' && op === 'd') || (o === op && i < st)
  return (
    <div className="mm tt">
      <header className="mm-top">
        <button type="button" className="mm-x" onClick={onExit}>→ رجوع</button>
        <div className="mm-brand"><b>✖️ رحلة الضرب والقسمة</b><small>جدولًا جدولًا… حتى تصير بطلًا</small></div>
        <span className="mm-chip">{done ? '🏆' : `${N(op === 'x' ? st : 11 + st)}/${N(22)}`}</span>
      </header>
      <main className="mm-main">
        <section className="mm-hero" style={{ ['--lc' as string]: COLOR[op] }}>
          <div className="tt-big">{done ? '🏆' : op === 'x' ? '✖️' : '➗'}</div>
          <div>
            {done ? <><h1>أنهيت الرحلة! بطل الضرب والقسمة 🏆</h1><p>فُتح لك المستوى الرابع في الحساب الذهني.</p></> : <>
              <h1>{tName(op, t)} · {TT_STEPS[step].icon} {TT_STEPS[step].name}</h1>
              <p>{TT_STEPS[step].hint}</p>
              <div className="tt-steps">{TT_STEPS.map((s, i) => <span key={i} className={i < step ? 'ok' : i === step ? 'cur' : ''}>{s.icon} {s.name}</span>)}</div>
              <div className="mm-row" style={{ justifyContent: 'flex-start' }}>
                <button type="button" className="mm-go" onClick={() => setView({ k: 'intro' })}>هيّا ←</button>
                {p.ttSkip && <button type="button" className="mm-go ghost" onClick={() => setView({ k: 'intro', skip: true })}>⚡ اختبار التخطّي</button>}
              </div>
            </>}
          </div>
        </section>
        {(['x', 'd'] as TtOp[]).map((o) => (
          <section key={o} className="mm-level" style={{ ['--lc' as string]: COLOR[o] }}>
            <h2><span>{o === 'x' ? '✖️' : '➗'}</span> رحلة {OPN[o]}</h2>
            <div className="tt-path">
              {TT_ORDER.map((tb, i) => {
                const state = passedSt(o, i) ? 'done' : cur(o, i) ? 'cur' : 'lock'
                return (
                  <button key={tb} type="button" className={'tt-node ' + state} disabled={state !== 'cur'} onClick={() => setView({ k: 'intro' })}>
                    <span className="tt-n">{state === 'done' ? '✓' : state === 'lock' ? '🔒' : N(tb)}</span>
                    <small>{o === 'x' ? `× ${N(tb)}` : `÷ ${N(tb)}`}</small>
                    {state === 'cur' && <i className="tt-dots">{TT_STEPS.map((_, k) => <b key={k} className={k < step ? 'ok' : k === step ? 'now' : ''} />)}</i>}
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </main>
    </div>
  )
}

function Intro({ op, st, step, skip, secs, failsLeft, onBack, onGo }: { op: TtOp; st: number; step: TtStep; skip: boolean; secs: number; failsLeft: number; onBack: () => void; onGo: () => void }) {
  const t = TT_ORDER[st]
  const prev = TT_ORDER.slice(0, st)
  const sym = op === 'x' ? '×' : '÷'
  const lines = skip ? ['كل حقائق الجدول، سؤال لكل واحدة', `كل سؤال خلال ${N(secs)} ثوانٍ`, 'دون أي خطأ! وإذا نجحت تنتقل إلى الجدول التالي', '⚠️ فرصة واحدة فقط لهذه المحطة']
    : step === 0 ? [op === 'x' ? `نتعرّف على ${tName(op, t)}` : `القسمة عكس الضرب: ${N(t)} × ${N(4)} = ${N(t * 4)}، فـ ${N(t * 4)} ÷ ${N(t)} = ${N(4)}`, 'تأمّل الجدول جيدًا', 'ثم املأه بالترتيب']
      : step === 1 ? [`أسئلة من ${tName(op, t)} فقط`, 'خذ وقتك، فالمهم الجواب الصحيح', `النجاح: ${N(TT_PASS.practice)}٪`]
        : step === 2 ? [`${tName(op, t)} مع ${prev.length ? prev.map((x) => `${sym}${N(x)}`).join('، ') : 'نفسه'}${op === 'd' ? '، ومعها قليل من الضرب' : ''}`, 'وقت مفتوح', `النجاح: ${N(TT_PASS.review)}٪`]
          : [`أسئلة من ${tName(op, t)}`, `كل سؤال خلال ${N(secs)} ثوانٍ`, `النجاح: ${N(TT_PASS.mastery)}٪ (مسموح خطأ واحد)`]
  return (
    <div className="mm mm-center" style={{ ['--lc' as string]: COLOR[op] }}>
      <div className="mm-card">
        <span className="mm-tag">{op === 'x' ? '✖️' : '➗'} {tName(op, t)} · {skip ? '⚡ اختبار التخطّي' : `${TT_STEPS[step].icon} ${TT_STEPS[step].name}`}</span>
        {step === 0 && !skip ? (
          <div className="tt-table">{TT_MULT.map((k) => <span key={k}>{op === 'x' ? `${N(t)} × ${N(k)}` : `${N(t * k)} ÷ ${N(t)}`} = <b>{N(op === 'x' ? t * k : k)}</b></span>)}</div>
        ) : null}
        <div className="mm-tip"><ol>{lines.map((l, i) => <li key={i} style={{ animationDelay: `${0.2 + i * 0.3}s` }}>{l}</li>)}</ol></div>
        {step === 3 && !skip && (failsLeft <= 0 ? <p className="mm-limit">⛔ حاولت ٣ مرات اليوم. عُد غدًا بتركيز 💪</p>
          : failsLeft < 3 && <p className="mm-limit soft">بقي لك {failsLeft === 1 ? 'محاولة واحدة' : 'محاولتان'} اليوم</p>)}
        <div className="mm-row">
          <button type="button" className="mm-btn ghost" onClick={onBack}>الخريطة</button>
          <button type="button" className="mm-btn" disabled={step === 3 && !skip && failsLeft <= 0} onClick={onGo}>{step === 0 && !skip ? 'حفظته، هيّا نملأ ✍️' : 'ابدأ ⚡'}</button>
        </div>
      </div>
    </div>
  )
}

function Play({ op, st, step, skip, secs, miss, onQuit, onDone }: { op: TtOp; st: number; step: TtStep; skip: boolean; secs: number; miss: Record<string, number>; onQuit: () => void; onDone: (r: Res) => void }) {
  const learn = step === 0 && !skip
  const timed = skip || step === 3
  const [qs, setQs] = useState<TQ[]>(() => (skip ? makeSkip(op, st) : makeTt(op, st, step, miss)))
  const [i, setI] = useState(0)
  const [val, setVal] = useState('')
  const [fb, setFb] = useState<null | { ok: boolean; ans: number; late?: boolean }>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const log = useRef<Log[]>([])
  const t0 = useRef(performance.now())
  const ended = useRef(false)
  const [, tick] = useState(0)
  useEffect(() => { if (!timed) return; const id = setInterval(() => tick((x) => x + 1), 200); return () => clearInterval(id) }, [timed])
  const q = qs[i]
  const limit = secs * 1000
  const el = performance.now() - t0.current

  const finish = useCallback(async () => {
    ended.current = true; setBusy(true)
    try {
      const r = await call<Res>({ action: 'tt_finish', mode: skip ? 'skip' : 'step', op, st, step, qs: log.current.map(({ ok: _o, ...x }) => x) })
      if (r.passed) S.up()
      onDone(r)
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(false) }
  }, [op, st, step, skip, onDone])

  const advance = useCallback((ok: boolean) => {
    setTimeout(() => {
      setFb(null); setVal('')
      if (ended.current) return
      // بالتعلّم: الغلط بيرجع بآخر القائمة لحد ما يجاوبه صح
      if (learn && !ok) setQs((xs) => [...xs, xs[i]])
      const last = i + 1 >= qs.length + (learn && !ok ? 1 : 0)
      if (last) finish()
      else { setI(i + 1); t0.current = performance.now() }
    }, ok ? 380 : 1500)
  }, [i, qs.length, learn, finish])

  const late = useCallback(() => {
    if (fb || ended.current) return
    log.current.push({ a: q.a, b: q.b, op: q.op, given: -1, ms: Math.round(limit), ok: false })
    setFb({ ok: false, ans: ttAnswer(q), late: true }); S.no(); advance(false)
  }, [fb, q, limit, advance])
  useEffect(() => { if (timed && !busy && !fb && !ended.current && el >= limit) late() })

  const submit = useCallback(() => {
    if (fb || !val) return
    const ans = ttAnswer(q), given = Number(val), ok = given === ans
    log.current.push({ a: q.a, b: q.b, op: q.op, given, ms: Math.round(performance.now() - t0.current), ok })
    setFb({ ok, ans }); if (ok) S.ok(); else S.no()
    advance(ok)
  }, [fb, val, q, advance])

  const press = useCallback((k: string) => {
    if (fb || busy) return
    if (k === 'ok') return submit()
    S.key()
    if (k === 'del') setVal((v) => v.slice(0, -1))
    else setVal((v) => (v.length < 4 ? (v === '0' ? k : v + k) : v))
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

  const t = TT_ORDER[st]
  return (
    <div className="mm mm-play" style={{ ['--lc' as string]: COLOR[op] }}>
      <header className="mm-top">
        <button type="button" className="mm-x" onClick={onQuit}>✕ إنهاء</button>
        <div className="mm-brand"><b>{tName(op, t)}</b><small>{skip ? '⚡ اختبار التخطّي' : `${TT_STEPS[step].icon} ${TT_STEPS[step].name}`}</small></div>
        <span className="mm-chip">✔ {N(log.current.filter((x) => x.ok).length)}</span>
      </header>
      <div className="mm-segs">{qs.map((_, k) => <i key={k} className={k < log.current.length ? (log.current[k].ok ? 'ok' : 'no') : k === i ? 'cur' : ''} />)}</div>
      <main className="mm-stage">
        <div className={'mm-q' + (fb ? (fb.ok ? ' ok' : ' no') : '')}>
          {timed && <><div className="mm-timer"><i className={el / limit > 0.75 ? 'low' : ''} style={{ width: `${fb ? 0 : Math.max(0, 100 - (el / limit) * 100)}%` }} /></div>
            <small className="mm-qsec">{fb ? '' : `${N(Math.max(0, Math.ceil((limit - el) / 1000)))} ث`}</small></>}
          <div className="mm-expr">{qText(q)} =</div>
          <div className="mm-ans">{fb && fb.late ? <><small className="mm-late">⏰ انتهى الوقت</small> <b>{N(fb.ans)}</b></> : fb && !fb.ok ? <><s>{N(val)}</s> <b>{N(fb.ans)}</b></> : val ? N(val) : <span className="mm-cursor">؟</span>}</div>
          {learn && fb && !fb.ok && <small className="tt-again">سيعود إليك بعد قليل 🔁</small>}
        </div>
        {err && <div className="mm-err">{err} <button type="button" className="mm-btn" onClick={finish}>أعد الإرسال</button> <button type="button" className="mm-btn ghost" onClick={onQuit}>رجوع</button></div>}
        <div className="mm-pad" dir="ltr">
          {['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((k) => <button key={k} type="button" onClick={() => press(k)}>{N(k)}</button>)}
          <button type="button" className="del" onClick={() => press('del')} aria-label="مسح">⌫</button>
          <button type="button" onClick={() => press('0')}>{N(0)}</button>
          <button type="button" className="ok" disabled={!val || !!fb || busy} onClick={() => press('ok')} aria-label="تأكيد">✓</button>
        </div>
        <small className="mm-count">سؤال {N(i + 1)} من {N(qs.length)}</small>
      </main>
    </div>
  )
}

function Result({ r, op, st, step, skip, onMap, onNext }: { r: Res; op: TtOp; st: number; step: TtStep; skip: boolean; onMap: () => void; onNext: () => void }) {
  const t = TT_ORDER[st]
  const pct = Math.round((r.correct / Math.max(1, r.total)) * 100)
  const nt = r.tt, nop = nt.op ?? 'x', ntb = TT_ORDER[nt.st ?? 0], nstep = (nt.step ?? 0) as TtStep
  const title = r.moved === 'done' ? 'أنهيت رحلة الضرب والقسمة! 🏆'
    : r.moved === 'division' ? 'أنهيت رحلة الضرب كلها! بدأنا القسمة ➗'
      : r.moved === 'station' ? `أتقنت ${tName(op, t)}! 🎉`
        : r.passed ? `ممتاز! ${TT_STEPS[step].icon} ${TT_STEPS[step].name} ✓`
          : skip ? 'لم ينجح التخطّي… سنتبع الخطوات 💪' : 'اقتربت! جرّب مرة ثانية 💪'
  const nextLabel = nt.done ? null : `${tName(nop, ntb)} · ${TT_STEPS[nstep].icon} ${TT_STEPS[nstep].name} ←`
  return (
    <div className="mm mm-center" style={{ ['--lc' as string]: COLOR[op] }}>
      <div className={'mm-card res' + (r.passed ? ' win' : '')}>
        {r.passed && <div className="mm-confetti">{Array.from({ length: 24 }, (_, k) => <i key={k} style={{ left: `${(k * 37) % 100}%`, animationDelay: `${(k % 8) * 0.12}s` }} />)}</div>}
        <div className="mm-big">{r.moved ? '🏆' : r.passed ? '🌟' : '💪'}</div>
        <h1>{title}</h1>
        {step !== 0 || skip ? (
          <div className="mm-stats">
            <div><b>{N(r.correct)}/{N(r.total)}</b><small>صحيحة</small></div>
            <div><b>{N(pct)}٪</b><small>الدقة</small></div>
            <div><b>{Number((r.avgMs / 1000).toFixed(1)).toLocaleString('ar-EG')}</b><small>ثانية للسؤال</small></div>
          </div>
        ) : null}
        {!r.passed && step === 3 && !skip && <p className="mm-rule">أعدناك إلى المراجعة قليلًا، ثم جرّب الإتقان من جديد.</p>}
        {!r.passed && r.ttFails >= 3 && <p className="mm-limit">⛔ انتهت محاولاتك لاختبار الإتقان اليوم. عُد غدًا 💪</p>}
        <div className="mm-row">
          <button type="button" className="mm-btn ghost" onClick={onMap}>الخريطة</button>
          {nextLabel && !(nstep === 3 && r.ttFails >= 3 && !r.moved) && <button type="button" className="mm-btn" onClick={onNext}>{nextLabel}</button>}
        </div>
      </div>
    </div>
  )
}
