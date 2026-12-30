/**
 * ✍️ القراءة والإملاء — سلّم علاجي من ٢٠ درجة. يبدأ الطالب بامتحان تحديد المستوى فتُفتح له درجته،
 * والمعلمة تفتح بقية الدرجات تدريجيًا. تصحيح فوري بعد كل سؤال + خريطة أخطاء شخصية.
 * لوحة حروف خاصة بدل لوحة الآيباد (حتى لا يصحّح الجهاز الإملاء تلقائيًا).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CAT_LABEL, ITEM, LEVELS, PLACEMENT_STAGES, STAGES, judge, starsOf } from '../features/spelling/bank'
import type { BItem, Cat } from '../features/spelling/bank'
import { DEVICE, N, sb, tone } from './core'
import './spelling.css'

interface Task { id: number; stage: number; rounds: number; minStars: number; dueAt: string | null; note: string | null; done: number }
interface Prog { stars: Record<string, number>; errors: Record<string, number>; place: number | null; placed: boolean; needPlacement: boolean; open: number[]; size: number; pass: number; tasks: Task[] }
interface Res { correct: number; total: number; stars: number; passed: boolean; place: number | null; up: boolean; errs: Record<string, number>; res: { id: string; ok: boolean; right: string }[] }

async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!sb) throw new Error('الموقع غير متصل.')
  const { data, error } = await sb.functions.invoke('spelling', { body })
  if (error) {
    let msg = 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.'
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error } catch { /* */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data as T
}
const S = {
  key: () => tone(700, 0.035, 0, 'sine'),
  ok: () => { tone(784, 0.09, 0, 'sine'); tone(1175, 0.12, 0.07, 'sine') },
  no: () => tone(196, 0.22, 0, 'square'),
  up: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.32, i * 0.11)),
}
const starsTxt = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)
export const shuffle = <T,>(a: T[]) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }

/* ===== الصوت ===== */
const arVoice = () => { try { return window.speechSynthesis?.getVoices().find((v) => v.lang?.toLowerCase().startsWith('ar')) ?? null } catch { return null } }
export function speak(text: string, rate = 0.8) {
  try {
    const ss = window.speechSynthesis; if (!ss) return
    ss.cancel()
    const u = new SpeechSynthesisUtterance(text)
    const v = arVoice(); if (v) u.voice = v
    u.lang = v?.lang ?? 'ar-SA'; u.rate = rate
    ss.speak(u)
  } catch { /* */ }
}

export function Spelling({ onExit }: { onExit: () => void }) {
  const [p, setP] = useState<Prog | null>(null)
  const [err, setErr] = useState('')
  const [view, setView] = useState<{ k: 'map' } | { k: 'intro'; n: number } | { k: 'play'; n: number } | { k: 'res'; n: number; r: Res; items: BItem[]; given: Record<string, unknown> }>({ k: 'map' })
  const load = useCallback(() => call<Prog>({ action: 'get' }).then(setP).catch((e) => setErr(e.message)), [])
  useEffect(() => { load() }, [load])
  useEffect(() => { try { window.speechSynthesis?.getVoices() } catch { /* */ } }, [])

  const size = p?.size ?? 10, pass = p?.pass ?? 85
  if (view.k === 'intro') return <Intro n={view.n} size={size} pass={pass} onBack={() => setView({ k: 'map' })} onGo={() => setView({ k: 'play', n: view.n })} />
  if (view.k === 'play') return <Play n={view.n} size={size} pass={pass} onQuit={() => setView({ k: 'map' })} onDone={(r, items, given) => { setView({ k: 'res', n: view.n, r, items, given }); load() }} />
  if (view.k === 'res') return <Result n={view.n} r={view.r} items={view.items} given={view.given} onMap={() => setView({ k: 'map' })} onAgain={() => setView({ k: 'play', n: view.n })} />

  const open = new Set(p?.open ?? [])
  const got = (n: number) => (p?.stars[String(n)] ?? 0) > 0
  const total = Object.values(p?.stars ?? {}).reduce((a, b) => a + b, 0)
  const topErr = Object.entries(p?.errors ?? {}).filter(([k]) => k !== 'other' && k !== 'drop' && k !== 'extra').sort((a, b) => b[1] - a[1]).slice(0, 3)
  const cur = p?.place && open.has(p.place) && !got(p.place) ? p.place : STAGES.find((s) => open.has(s.n) && !got(s.n))?.n ?? null
  return (
    <div className="sl">
      <header className="sl-top">
        <button type="button" className="sl-x" onClick={onExit}>→ رجوع</button>
        <div className="sl-brand"><b>✍️ القراءة والإملاء</b><small>اقرأ صحيحًا… واكتب صحيحًا</small></div>
        <span className="sl-chip">⭐ {N(total)}</span>
      </header>
      {err && <div className="sl-err">{err} <button type="button" onClick={() => { setErr(''); load() }}>أعد المحاولة</button></div>}
      {!p ? <div className="sl-load">…</div> : (
        <>
          {p.needPlacement && (
            <button type="button" className="sl-place" onClick={() => setView({ k: 'intro', n: 0 })}>
              <span>🧭</span><div><b>ابدأ هنا: امتحان تحديد المستوى</b><small>{N(PLACEMENT_STAGES.length)} سؤالًا قصيرًا نعرف بها من أين تبدأ</small></div><i>←</i>
            </button>
          )}
          {p.tasks.length > 0 && (
            <div className="sl-tasks">
              <b>📌 مطلوب من معلمتك</b>
              {p.tasks.map((t) => (
                <button type="button" key={t.id} className={'sl-task' + (t.done >= t.rounds ? ' done' : '')} onClick={() => setView({ k: 'intro', n: t.stage })}>
                  <span>{STAGES[t.stage - 1]?.icon}</span><div><b>{STAGES[t.stage - 1]?.title}</b><small>{t.note || `${N(t.done)}/${N(t.rounds)} جولة${t.minStars ? ` بـ ${N(t.minStars)} نجوم` : ''}`}</small></div>
                  <i>{t.done >= t.rounds ? '✅' : '←'}</i>
                </button>
              ))}
            </div>
          )}
          {cur && !p.needPlacement && (
            <button type="button" className="sl-next" onClick={() => setView({ k: 'intro', n: cur })}>
              <span>{STAGES[cur - 1].icon}</span><div><small>تمرينك التالي</small><b>{N(cur)}. {STAGES[cur - 1].title}</b></div><i>ابدأ ←</i>
            </button>
          )}
          {topErr.length > 0 && (
            <div className="sl-mine"><b>🎯 أكثر ما أحتاج التدرّب عليه</b>
              <div>{topErr.map(([k, v]) => <span key={k}>{CAT_LABEL[k as Cat] ?? k} <i>{N(v)}</i></span>)}</div>
            </div>
          )}
          {LEVELS.map((L) => (
            <section key={L.n} className="sl-level" style={{ ['--lv' as string]: L.color }}>
              <h3>المستوى {N(L.n)}: {L.title}</h3>
              <div className="sl-grid">
                {STAGES.filter((s) => s.level === L.n).map((s) => {
                  const o = open.has(s.n), st = p.stars[String(s.n)] ?? 0
                  return (
                    <button type="button" key={s.n} className={'sl-stage' + (o ? '' : ' lock') + (st ? ' won' : '') + (s.n === cur ? ' cur' : '')} disabled={!o} onClick={() => setView({ k: 'intro', n: s.n })}>
                      <span className="sl-ic">{o ? s.icon : '🔒'}</span>
                      <b>{N(s.n)}. {s.title}</b>
                      <small className="sl-st">{starsTxt(st)}</small>
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
          {open.size === 0 && !p.needPlacement && <p className="sl-note">ستفتح لك معلمتك الدرجات قريبًا 🌱</p>}
        </>
      )}
    </div>
  )
}

function Intro({ n, size, pass, onBack, onGo }: { n: number; size: number; pass: number; onBack: () => void; onGo: () => void }) {
  const s = n ? STAGES[n - 1] : null
  return (
    <div className="sl sl-intro">
      <header className="sl-top"><button type="button" className="sl-x" onClick={onBack}>→ الخريطة</button></header>
      <div className="sl-card">
        <div className="sl-big">{s ? s.icon : '🧭'}</div>
        <h2>{s ? `${N(n)}. ${s.title}` : 'امتحان تحديد المستوى'}</h2>
        {s ? (<><p className="sl-tip">💡 {s.tip}</p><div className="sl-ex">{s.example}</div><p className="muted">جولة من {N(Math.min(size, s.items.length))} أسئلة · الإتقان {N(pass)}٪</p></>)
          : <p className="sl-tip">أسئلة قصيرة من كل الدرجات: اقرأ، اسمع، واكتب. لا تقلق من الخطأ، فهو يدلّنا من أين تبدأ 🌱</p>}
        <p className="muted">🔊 شغّل الصوت واستعمل السمّاعة إن وُجدت.{DEVICE === 'laptop' ? ' ⌨️ اختر بالأرقام ١–٤، واكتب بلوحة المفاتيح.' : ''}</p>
        <button type="button" className="sl-go" onClick={onGo}>ابدأ</button>
      </div>
    </div>
  )
}

function Play({ n, size, pass, onQuit, onDone }: { n: number; size: number; pass: number; onQuit: () => void; onDone: (r: Res, items: BItem[], given: Record<string, unknown>) => void }) {
  const items = useMemo<BItem[]>(() => (n
    ? shuffle(STAGES[n - 1].items).slice(0, Math.min(size, STAGES[n - 1].items.length))
    : PLACEMENT_STAGES.map((k) => shuffle(STAGES[k - 1].items)[0])), [n, size])
  const [i, setI] = useState(0)
  const [given, setGiven] = useState<Record<string, unknown>>({})
  const [shown, setShown] = useState<null | { ok: boolean; right: string }>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const it = items[i]
  const cat = STAGES[Number(it.id.split('-')[0]) - 1].cat
  const say = 'say' in it ? it.say : null
  useEffect(() => { if (say && it.t !== 'read') setTimeout(() => speak(say), 250) }, [i]) // eslint-disable-line react-hooks/exhaustive-deps
  const right = items.filter((x) => given[x.id] !== undefined && judge(x, given[x.id], cat).ok).length

  const check = (v: unknown) => {
    if (shown) return
    const j = judge(it, v, cat)
    setGiven((g) => ({ ...g, [it.id]: v }))
    setShown({ ok: j.ok, right: j.right })
    if (j.ok) S.ok(); else S.no()
  }
  const next = async () => {
    if (i + 1 < items.length) { setI(i + 1); setShown(null); return }
    setBusy(true)
    try {
      const r = await call<Res>({ action: 'finish', stage: n, ans: items.map((x) => ({ id: x.id, given: given[x.id] ?? '' })) })
      if (r.passed && n) S.up()
      onDone(r, items, given)
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(false) }
  }
  const est = n ? starsOf(right, items.length, pass) : null
  return (
    <div className="sl sl-play">
      <header className="sl-top">
        <button type="button" className="sl-x" onClick={onQuit}>✕</button>
        <div className="sl-prog"><i style={{ width: `${((i + (shown ? 1 : 0)) / items.length) * 100}%` }} /></div>
        <span className="sl-chip">{N(i + 1)}/{N(items.length)}</span>
      </header>
      <div className="sl-q" key={it.id}>
        <Question it={it} disabled={!!shown} onAnswer={check} />
        {shown && (
          <div className={'sl-fb ' + (shown.ok ? 'ok' : 'no')}>
            <b>{shown.ok ? ['أحسنت! 🌟', 'رائع! ✨', 'ممتاز! 👏'][i % 3] : 'انتبه 💡'}</b>
            {!shown.ok && <span>الصواب: <strong>{shown.right}</strong></span>}
            {!shown.ok && say && <button type="button" onClick={() => speak(say, 0.6)}>🔊 اسمعها مرة أخرى</button>}
            <button type="button" className="sl-go sm" disabled={busy} onClick={next}>{i + 1 < items.length ? 'التالي ←' : busy ? '…' : 'النتيجة'}</button>
          </div>
        )}
        {err && <div className="sl-err">{err} <button type="button" onClick={() => { setErr(''); next() }}>أعد المحاولة</button></div>}
      </div>
      {est != null && <small className="sl-foot">✅ {N(right)}</small>}
    </div>
  )
}

/* ===== عرض السؤال حسب نوعه ===== */
export function Question({ it, disabled, onAnswer, neutral }: { it: BItem; disabled: boolean; onAnswer: (v: unknown) => void; neutral?: boolean }) {
  const say = 'say' in it ? it.say : null
  const Ear = say ? (
    <div className="sl-ear">
      <button type="button" onClick={() => speak(say, 0.8)}>🔊 استمع</button>
      <button type="button" className="slow" onClick={() => speak(say, 0.5)}>🐢 ببطء</button>
    </div>
  ) : null
  if (it.t === 'choose' || it.t === 'read') return <Choose it={it} ear={Ear} disabled={disabled} onAnswer={onAnswer} neutral={neutral} />
  if (it.t === 'write') return <Write it={it} ear={Ear} disabled={disabled} onAnswer={onAnswer} />
  if (it.t === 'build') return <Build it={it} ear={Ear} disabled={disabled} onAnswer={onAnswer} />
  if (it.t === 'split') return <Split it={it} ear={Ear} disabled={disabled} onAnswer={onAnswer} />
  return <Pick it={it} disabled={disabled} onAnswer={onAnswer} neutral={neutral} />
}

function Choose({ it, ear, disabled, onAnswer, neutral }: { it: Extract<BItem, { t: 'choose' | 'read' }>; ear: React.ReactNode; disabled: boolean; onAnswer: (v: unknown) => void; neutral?: boolean }) {
  const opts = useMemo(() => shuffle(it.o), [it.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [pick, setPick] = useState<string | null>(null)
  const emoji = it.t === 'read' && !it.q
  useEffect(() => {
    if (DEVICE !== 'laptop') return
    const h = (e: KeyboardEvent) => { const k = Number(e.key); if (!disabled && k >= 1 && k <= opts.length) { const o = opts[k - 1]; S.key(); setPick(o); onAnswer(o) } }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [disabled, opts]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <p className="sl-ask">{it.t === 'read' ? (it.q ? '📖 اقرأ الجملة ثم أجب:' : '👀 اقرأ الكلمة واختر صورتها:') : it.q ?? '🔊 اسمع واختر الكتابة الصحيحة:'}</p>
      {it.t === 'read' && <div className={'sl-text' + (it.q ? ' sent' : '')}>{it.s}</div>}
      {it.t === 'read' && it.q && <p className="sl-ask2">{it.q}</p>}
      {ear}
      <div className={'sl-opts' + (emoji ? ' emo' : '')}>
        {opts.map((o) => (
          <button type="button" key={o} disabled={disabled} className={neutral ? (pick === o ? 'sel' : '') : pick === o ? (o === it.o[0] ? 'ok' : 'no') : disabled && o === it.o[0] ? 'ok' : ''}
            onClick={() => { S.key(); setPick(o); onAnswer(o) }}>{DEVICE === 'laptop' && <kbd>{opts.indexOf(o) + 1}</kbd>}{o}</button>
        ))}
      </div>
    </>
  )
}

const KEYS = [['ض', 'ص', 'ث', 'ق', 'ف', 'غ', 'ع', 'ه', 'خ', 'ح', 'ج', 'د'], ['ش', 'س', 'ي', 'ب', 'ل', 'ا', 'ت', 'ن', 'م', 'ك', 'ط', 'ذ'], ['ئ', 'ء', 'ؤ', 'ر', 'ى', 'ة', 'و', 'ز', 'ظ', 'أ', 'إ', 'آ']]
function Write({ it, ear, disabled, onAnswer }: { it: Extract<BItem, { t: 'write' }>; ear: React.ReactNode; disabled: boolean; onAnswer: (v: unknown) => void }) {
  const [v, setV] = useState('')
  const sentence = it.a.includes(' ')
  const add = (c: string) => { if (disabled) return; S.key(); setV((x) => (x + c).slice(0, 80)) }
  // لوحة الآيباد الخارجية/المتصلة تعمل أيضًا، لكن بلا تصحيح تلقائي لأننا لا نستعمل حقل إدخال
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (disabled || DEVICE === 'laptop') return
      if (e.key === 'Backspace') { setV((x) => x.slice(0, -1)); e.preventDefault() }
      else if (e.key === 'Enter') { if (v.trim()) onAnswer(v) }
      else if (/^[\u0621-\u064A ]$/.test(e.key)) add(e.key)
    }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [disabled, v]) // eslint-disable-line react-hooks/exhaustive-deps
  if (DEVICE === 'laptop') return (
    <>
      <p className="sl-ask">✍️ اسمع واكتب {sentence ? 'الجملة' : 'الكلمة'} بلوحة المفاتيح، ثمّ اضغط Enter:</p>
      {ear}
      <input className="sl-native" dir="rtl" lang="ar" autoFocus autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} disabled={disabled}
        value={v} onChange={(e) => setV(e.target.value.slice(0, 80))} onKeyDown={(e) => { if (e.key === 'Enter' && v.trim()) { e.preventDefault(); onAnswer(v) } }} />
      <button type="button" className="sl-go sm" disabled={disabled || !v.trim()} onClick={() => onAnswer(v)}>تحقّق ✓</button>
    </>
  )
  return (
    <>
      <p className="sl-ask">✍️ اسمع واكتب {sentence ? 'الجملة' : 'الكلمة'}:</p>
      {ear}
      <div className="sl-typed" ref={ref}>{v || <span className="ph">…</span>}<i className="caret" /></div>
      <div className="sl-kb">
        {KEYS.map((row, r) => <div key={r}>{row.map((c) => <button type="button" key={c} disabled={disabled} onClick={() => add(c)}>{c}</button>)}</div>)}
        <div className="sl-kb-row2">
          <button type="button" className="wide del" disabled={disabled} onClick={() => { S.key(); setV((x) => x.slice(0, -1)) }}>⌫ امسح</button>
          {sentence && <button type="button" className="wide" disabled={disabled} onClick={() => add(' ')}>مسافة</button>}
          <button type="button" className="wide go" disabled={disabled || !v.trim()} onClick={() => onAnswer(v)}>تحقّق ✓</button>
        </div>
      </div>
    </>
  )
}

function Build({ it, ear, disabled, onAnswer }: { it: Extract<BItem, { t: 'build' }>; ear: React.ReactNode; disabled: boolean; onAnswer: (v: unknown) => void }) {
  const pool = useMemo(() => shuffle(it.p.map((x, k) => ({ x, k }))), [it.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [seq, setSeq] = useState<number[]>([])
  const put = (k: number) => { if (disabled) return; S.key(); const s = [...seq, k]; setSeq(s); if (s.length === it.p.length) onAnswer(s.map((j) => it.p[j])) }
  return (
    <>
      <p className="sl-ask">🧩 اسمع ورتّب المقاطع لتكوّن الكلمة:</p>
      {ear}
      <div className="sl-train">{it.p.map((_, k) => <span key={k} className={seq[k] != null ? 'on' : ''} onClick={() => !disabled && seq.length && setSeq(seq.slice(0, k))}>{seq[k] != null ? it.p[seq[k]] : ''}</span>)}</div>
      <div className="sl-tiles">{pool.map(({ x, k }) => <button type="button" key={k} disabled={disabled || seq.includes(k)} onClick={() => put(k)}>{x}</button>)}</div>
      {!disabled && seq.length > 0 && <button type="button" className="sl-undo" onClick={() => setSeq(seq.slice(0, -1))}>↩ تراجع</button>}
    </>
  )
}

/** حروف الكلمة مع تشكيلها (الحرف + علاماته) */
const graphemes = (w: string) => w.match(/[\u0621-\u064A\u0671-\u06D3][\u064B-\u0652\u0670]*/g) ?? []
function Split({ it, ear, disabled, onAnswer }: { it: Extract<BItem, { t: 'split' }>; ear: React.ReactNode; disabled: boolean; onAnswer: (v: unknown) => void }) {
  const g = useMemo(() => graphemes(it.p.join('')), [it.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const [cut, setCut] = useState<Set<number>>(new Set())
  const toggle = (k: number) => { if (disabled) return; S.key(); const c = new Set(cut); if (c.has(k)) c.delete(k); else c.add(k); setCut(c) }
  const parts = () => { const out: string[] = []; let cur = ''; g.forEach((x, k) => { cur += x; if (cut.has(k) || k === g.length - 1) { out.push(cur); cur = '' } }); return out }
  return (
    <>
      <p className="sl-ask">✂️ اضغط بين الحروف لتقطيع الكلمة إلى مقاطع:</p>
      {ear}
      <div className="sl-split">
        {g.map((x, k) => (
          <span key={k} className="sl-g">
            <b>{x}</b>
            {k < g.length - 1 && <button type="button" aria-label="قطع هنا" className={cut.has(k) ? 'on' : ''} disabled={disabled} onClick={() => toggle(k)}>{cut.has(k) ? '|' : '·'}</button>}
          </span>
        ))}
      </div>
      <div className="sl-preview">{parts().join(' ـ ')}</div>
      <button type="button" className="sl-go sm" disabled={disabled || !cut.size} onClick={() => onAnswer(parts())}>تحقّق ✓</button>
    </>
  )
}

function Pick({ it, disabled, onAnswer, neutral }: { it: Extract<BItem, { t: 'pick' }>; disabled: boolean; onAnswer: (v: unknown) => void; neutral?: boolean }) {
  const [p, setP] = useState<number | null>(null)
  return (
    <>
      <p className="sl-ask">🔎 في الجملة كلمة مكتوبة خطأً. اضغط عليها:</p>
      <div className="sl-pick">
        {it.w.map((w, k) => (
          <button type="button" key={k} disabled={disabled} className={neutral ? (p === k ? 'sel' : '') : p === k ? (k === it.x ? 'ok' : 'no') : disabled && k === it.x ? 'ok' : ''}
            onClick={() => { S.key(); setP(k); onAnswer(k) }}>{w}</button>
        ))}
      </div>
    </>
  )
}

function Result({ n, r, items, given, onMap, onAgain }: { n: number; r: Res; items: BItem[]; given: Record<string, unknown>; onMap: () => void; onAgain: () => void }) {
  const wrong = r.res.filter((x) => !x.ok)
  const show = (it: BItem | undefined, v: unknown) => !it ? '' : it.t === 'pick' ? it.w[Number(v)] ?? '—' : Array.isArray(v) ? v.join(' ـ ') : String(v ?? '—') || '—'
  const errs = Object.entries(r.errs).filter(([k]) => k !== 'other').sort((a, b) => b[1] - a[1])
  return (
    <div className="sl sl-res">
      <div className="sl-card">
        <div className="sl-big">{n === 0 ? '🧭' : r.passed ? (r.stars === 3 ? '🏆' : '🌟') : '💪'}</div>
        <h2>{n === 0 ? 'انتهى تحديد المستوى!' : r.passed ? (r.up ? 'أتقنتَ الدرجة!' : 'أحسنت!') : 'قريب… حاول مرة أخرى'}</h2>
        {n > 0 && <div className="sl-stars">{starsTxt(r.stars)}</div>}
        <p className="sl-score">{N(r.correct)} من {N(r.total)} صحيحة</p>
        {n === 0 && r.place && <p className="sl-tip">ستبدأ من الدرجة {N(r.place)}: <b>{STAGES[r.place - 1]?.title}</b></p>}
        {errs.length > 0 && (
          <div className="sl-mine"><b>🎯 انتبه في المرة القادمة إلى:</b><div>{errs.map(([k, v]) => <span key={k}>{CAT_LABEL[k as Cat] ?? k} <i>{N(v)}</i></span>)}</div></div>
        )}
        {wrong.length > 0 && (
          <div className="sl-review">
            {wrong.map((w) => { const it = ITEM.get(w.id) ?? items.find((x) => x.id === w.id); return (
              <div key={w.id}><span className="no">✗ {show(it, given[w.id])}</span><span className="ok">✓ {w.right}</span></div>
            ) })}
          </div>
        )}
        <div className="sl-btns">
          {n > 0 && <button type="button" className="sl-go" onClick={onAgain}>{r.passed ? 'العب مرة أخرى' : 'حاول مرة أخرى'}</button>}
          <button type="button" className="sl-go ghost" onClick={onMap}>الخريطة</button>
        </div>
      </div>
    </div>
  )
}
