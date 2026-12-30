/**
 * 🧠 الحساب الذهني — خريطة من ١٨ درجة في أربعة مستويات.
 * الدرجات المفتوحة يختارها المعلم لكل صف تدريجيًا. لكل درجة: بطاقة استراتيجية ← جولة ٢٠ سؤالًا ← نجوم؛ الإتقان = ٩٠٪ وسرعة معقولة.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { LEVELS, MAX_STAGE, ROUND, STAGES, TIER_NAME, compute, gatePassed, gateReady, makeGate, makeRound, qSecs, show, stageOf, starOf, starSum, stagesOf } from '../features/mental/stages'
import type { MQ } from '../features/mental/stages'
import { N, sb, tone } from './core'
import { Times } from './Times'
import type { TtInfo } from './Times'
import { Clock, Lightbulb, PencilLine } from 'lucide-react'
import { mentalTrip } from './Road'
import { Head, SkillEnd, SkillIntro, toGo } from './SkillShell'
import type { NextTask } from './SkillShell'
import { TT_ORDER, TT_STEPS } from '../features/mental/times'
import './mental.css'

interface Task { id: number; stage: number; rounds: number; minStars: number; dueAt: string | null; note: string | null; done: number }
interface Prog extends Partial<TtInfo> { stage: number; stars: Record<string, number>; seq?: boolean; open: number[]; size: number; pass: number; tasks: Task[]; today?: { fails: Record<string, number>; gate: Record<string, number> }; maxFails?: number; maxGate?: number }
interface Miss { t: string; ans: number; given: number }
interface Res { correct: number; total: number; avgMs: number; passed: boolean; stars: number; stage: number; up: boolean; tier?: number; gate?: number; best?: Record<string, number>; left?: number | null; misses?: Miss[] }
/** جولة على درجة بمستوى وقت (نجمة ١–٣)، أو اختبار عبور لمستوى */
type Mode = { n: number; tier: number } | { gate: number }
const isGate = (m: Mode): m is { gate: number } => 'gate' in m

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
const lvColor = (lv: number) => LEVELS[lv - 1].color

export function MentalMath({ onExit, start, daily, next }: { onExit: () => void; start?: number; daily?: boolean; /** الإطار الجديد: مهمة اليوم وحدها، بلا خريطة ولا أرقام في النهاية */ next?: NextTask }) {
  const [p, setP] = useState<Prog | null>(null)
  const [err, setErr] = useState(''), rounds = useRef(0)
  const [view, setView] = useState<{ k: 'map' } | { k: 'times' } | { k: 'intro'; n: number } | { k: 'gate'; lv: number } | { k: 'play'; m: Mode } | { k: 'res'; m: Mode; r: Res }>(!start ? { k: 'map' } : start === 10 ? { k: 'times' } : { k: 'intro', n: start })
  const load = useCallback(() => call<Prog>({ action: 'get' }).then(setP).catch((e) => setErr(e.message)), [])
  useEffect(() => { load() }, [load])

  const size = p?.size ?? ROUND, pass = p?.pass ?? 90
  const st = p?.stars ?? {}
  const open = new Set(p?.open ?? [1]), seq = !!p?.seq
  const full = (n: number) => starOf(st, n) >= 3
  /** المستوى ٣ صار «رحلة الضرب والقسمة» بدل درجاته القديمة (١٠–١٣) */
  const isTT = (n: number) => stageOf(n).level === 3
  const ttOpen = open.has(10)
  const ttDone = !!p?.tt?.done
  /** الدرجة المقترحة: أول درجة مفتوحة لم تكتمل نجومها الثلاث */
  const nextOf = (after = 0) => STAGES.find((s) => s.n > after && !isTT(s.n) && open.has(s.n) && !full(s.n))?.n ?? null
  /** الجدية: ٣ محاولات فاشلة بالدرجة باليوم، ومحاولتين لاختبار العبور */
  const failsLeft = (n: number) => (p?.maxFails ?? 3) - (p?.today?.fails[String(n)] ?? 0)
  const gateLeft = (lv: number) => (p?.maxGate ?? 2) - (p?.today?.gate[String(lv)] ?? 0)
  /** اختبار عبور جاهز ولم يُجتز بعد */
  const gateDue = LEVELS.find((lv) => lv.n !== 3 && gateReady(st, lv.n) && !gatePassed(st, lv.n))?.n ?? null

  // الإطار الجديد بلا خريطة: مهمة اليوم بلا درجة محددة تبدأ بأول درجة لم يكملها
  if (next && p && view.k === 'map') { const n = nextOf(); if (n) setView({ k: 'intro', n }) }
  if (view.k === 'times' && p) return <Times info={{ tt: p.tt ?? {}, ttSecs: p.ttSecs ?? 3, ttSkip: !!p.ttSkip, ttFails: p.ttFails ?? 0 }} onExit={() => { if (daily) onExit(); else { setView({ k: 'map' }); load() } }} onChanged={() => {}} />
  if (next && (view.k !== 'map' || !p) && view.k !== 'times' && view.k !== 'gate') {
    const name = 'الحساب الذهني'
    if (!p) return <div className="nk"><Head name={name} onBack={onExit} /><main>{err ? <p className="nk-box">{err}</p> : <p>لحظة…</p>}</main></div>
    if (view.k === 'intro') { const n = view.n, s = stageOf(n), tier = Math.min(3, starOf(st, n) + 1), left = failsLeft(n)
      return <SkillIntro name={name} title={s.title} trip={mentalTrip({ stars: st, open: p.open.length ? p.open : [1] })} onBack={onExit} off={left <= 0} onGo={() => setView({ k: 'play', m: { n, tier } })}
        does={[[PencilLine, `${N(size)} سؤالًا، تحسبها في رأسك`], [Clock, `لكل سؤال ${N(qSecs(n, tier))} ${qSecs(n, tier) > 10 ? 'ثانية' : 'ثوانٍ'}`]]}
        more={<><section className="nk-box"><p><Lightbulb size={20} aria-hidden="true" style={{ verticalAlign: -3, color: '#76561a' }} /> <b>{s.tip.title}</b></p><ol>{s.tip.lines.map((x) => <li key={x}>{x}</li>)}</ol></section>{left <= 0 && <p className="nk-box">انتهت محاولاتك في هذه الدرجة اليوم. عُد إليها غدًا.</p>}</>} /> }
    if (view.k === 'play') return <Play neo m={view.m} size={size} onQuit={() => { load(); onExit() }} onDone={(r) => { rounds.current++; setView({ k: 'res', m: view.m, r }); load() }} />
    if (view.k !== 'res') return null
    return <NeoEnd name={name} rounds={rounds.current} r={view.r} max={p.maxFails ?? 3} trip={mentalTrip({ stars: view.r.best ?? st, open: p.open.length ? p.open : [1] })} n={(view.m as { n: number }).n} next={next} again={() => setView({ k: 'play', m: view.m })} />
  }
  if (view.k === 'intro') return <Intro n={view.n} have={starOf(st, view.n)} left={failsLeft(view.n)} size={size} pass={pass} onBack={() => setView({ k: 'map' })} onGo={(tier) => setView({ k: 'play', m: { n: view.n, tier } })} />
  if (view.k === 'gate') return <GateIntro lv={view.lv} passed={gatePassed(st, view.lv)} left={gateLeft(view.lv)} size={size} pass={pass} onBack={() => setView({ k: 'map' })} onGo={() => setView({ k: 'play', m: { gate: view.lv } })} />
  if (view.k === 'play') return <Play m={view.m} size={size} onQuit={() => { setView({ k: 'map' }); load() }} onDone={(r) => { setView({ k: 'res', m: view.m, r }); load() }} />
  if (view.k === 'res') {
    const { m, r } = view
    const best = r.best ?? st
    let next: { label: string; go: () => void } | null = null
    if (isGate(m)) {
      const first = m.gate < LEVELS.length ? stagesOf(m.gate + 1)[0] : null
      if (r.passed && first && (!seq || open.has(first.n))) next = { label: `المستوى ${N(m.gate + 1)} ←`, go: () => setView({ k: 'intro', n: first.n }) }
    } else if (r.passed) {
      const have = Math.max(r.stars, best[String(m.n)] ?? 0)
      const lv = stageOf(m.n).level
      if (have < 3) next = { label: `${'⭐'.repeat(have + 1)} ${TIER_NAME[have]} ←`, go: () => setView({ k: 'play', m: { n: m.n, tier: have + 1 } }) }
      else if (gateReady(best, lv) && !gatePassed(best, lv)) next = { label: '🏁 اختبار العبور ←', go: () => setView({ k: 'gate', lv }) }
      else { const nx = nextOf(m.n); if (nx) next = { label: `الدرجة ${N(nx)} ←`, go: () => setView({ k: 'intro', n: nx }) } }
    }
    return <Result home={daily && r.passed ? onExit : undefined} m={m} r={r} next={next} onIntro={() => setView(isGate(m) ? { k: 'gate', lv: m.gate } : { k: 'intro', n: m.n })} onMap={() => setView({ k: 'map' })} onAgain={() => setView({ k: 'play', m })} />
  }

  const cur0 = nextOf()
  // الرحلة أولوية إذا مفتوحة وما خلصت، والدرجة المقترحة بعدها
  const ttNow = ttOpen && !ttDone && (cur0 == null || cur0 > 13)
  const cur = ttNow ? null : cur0
  const total = starSum(st)
  const done = STAGES.filter((s) => !isTT(s.n) && full(s.n)).length + (ttDone ? 4 : 0)
  const ttOp = p?.tt?.op ?? 'x', ttSt = p?.tt?.st ?? 0, ttStep = p?.tt?.step ?? 0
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
              {ttNow && gateDue == null ? <><h1>✖️ رحلة الضرب والقسمة</h1><p>{ttOp === 'x' ? 'جدول' : 'القسمة على'} {N(TT_ORDER[ttSt])} · {TT_STEPS[ttStep].icon} {TT_STEPS[ttStep].name}</p>
                <button type="button" className="mm-go" onClick={() => setView({ k: 'times' })}>أكمل الرحلة ←</button></>
                : gateDue != null ? <><h1>🏁 اختبار عبور المستوى {N(gateDue)} جاهز!</h1><p>جمعت كل النجوم. انجح فيه وانتقل إلى المستوى التالي</p>
                <button type="button" className="mm-go" onClick={() => setView({ k: 'gate', lv: gateDue })}>ادخل الاختبار ←</button></>
                : cur == null ? <><h1>{done >= MAX_STAGE ? 'بطل الحساب الذهني 🏆' : !open.size ? 'لم تُفتح لك درجة بعد' : 'أكملت كل الدرجات المفتوحة 🌟'}</h1><p>{done >= MAX_STAGE ? 'حسّن سرعتك في أي درجة.' : 'انتظر معلمتك لتفتح الدرجة التالية.'}</p></>
                : <><h1>الدرجة {N(cur)}: {stageOf(cur).title}</h1><p>النجمة التالية: {'⭐'.repeat(starOf(st, cur) + 1)} {TIER_NAME[starOf(st, cur)]} · {N(qSecs(cur, starOf(st, cur) + 1))} ثوانٍ للسؤال</p>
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
          {LEVELS.map((lv) => {
            // وضع التسلسل: يرى الطالب ما فُتح له فقط
            if (seq && !stagesOf(lv.n).some((s) => open.has(s.n))) return null
            if (lv.n === 3) return (
              <section key={lv.n} className="mm-level" style={{ ['--lc' as string]: lv.color }}>
                <h2><span>{lv.icon}</span> المستوى {N(lv.n)}: رحلة الضرب والقسمة</h2>
                <div className="mm-path">
                  <button type="button" className={'mm-node tt-card ' + (!ttOpen ? 'lock' : ttDone ? 'done' : 'cur')} disabled={!ttOpen} onClick={() => setView({ k: 'times' })}>
                    <span className="mm-dot">{!ttOpen ? '🔒' : ttDone ? '🏆' : ttOp === 'x' ? '✖️' : '➗'}</span>
                    <b>{ttDone ? 'أنهيت الرحلة 🏆' : `${ttOp === 'x' ? 'جدول' : 'القسمة على'} ${N(TT_ORDER[ttSt])}`}</b>
                    <small>{!ttOpen ? 'تُفتح بعد اختبار عبور المستوى الثاني' : ttDone ? 'الضرب والقسمة من ٢ إلى ١٢' : `${TT_STEPS[ttStep].icon} ${TT_STEPS[ttStep].name} · محطة ${N(ttOp === 'x' ? ttSt + 1 : 12 + ttSt)} من ${N(22)}`}</small>
                    {ttOpen && !ttDone && <i className="mm-now">{ttNow ? 'أنت هنا' : 'أكمل'}</i>}
                  </button>
                </div>
              </section>
            )
            const ready = gateReady(st, lv.n), passed = gatePassed(st, lv.n)
            const left = stagesOf(lv.n).reduce((a, s) => a + Math.max(0, 3 - starOf(st, s.n)), 0)
            return (
              <section key={lv.n} className="mm-level" style={{ ['--lc' as string]: lv.color }}>
                <h2><span>{lv.icon}</span> المستوى {N(lv.n)}: {lv.title}</h2>
                <div className="mm-path">
                  {stagesOf(lv.n).filter((s) => !seq || open.has(s.n)).map((s) => {
                    const n = starOf(st, s.n)
                    const state = !open.has(s.n) ? 'lock' : n >= 3 ? 'done' : s.n === cur && gateDue == null ? 'cur' : 'open'
                    return (
                      <button key={s.n} type="button" className={'mm-node ' + state} disabled={state === 'lock'} onClick={() => setView({ k: 'intro', n: s.n })}>
                        <span className="mm-dot">{state === 'lock' ? '🔒' : N(s.n)}</span>
                        <b>{s.title}</b>
                        <small>{s.example}</small>
                        {state !== 'lock' && <i className={'mm-stars' + (n ? '' : ' dim')}>{stars(n)}</i>}
                        {state === 'cur' && <i className="mm-now">أنت هنا</i>}
                        {state !== 'lock' && failsLeft(s.n) <= 0 && <i className="mm-soon">⛔ عُد غدًا</i>}
                        {state === 'lock' && <i className="mm-soon">تفتح بعد ⭐⭐⭐ في السابقة</i>}
                      </button>
                    )
                  })}
                  {(!seq || ready || passed) && <button type="button" className={'mm-node mm-gate' + (passed ? ' done' : ready ? ' cur' : ' lock')} disabled={!ready && !passed} onClick={() => setView({ k: 'gate', lv: lv.n })}>
                    <span className="mm-dot">{passed ? '🏆' : ready ? '🏁' : '🔒'}</span>
                    <b>اختبار العبور</b>
                    <small>مخلوط من كل درجات المستوى</small>
                    {passed ? <i className="mm-stars">ناجح ✓</i> : ready ? <i className="mm-now">جاهز!</i> : <i className="mm-soon">باقي {N(left)} نجمة</i>}
                  </button>}
                </div>
              </section>
            )
          })}
        </main>
      )}
    </div>
  )
}

function Intro({ n, have, left, size, pass, onBack, onGo }: { n: number; have: number; left: number; size: number; pass: number; onBack: () => void; onGo: (tier: number) => void }) {
  const s = stageOf(n), lv = LEVELS[s.level - 1]
  const [tier, setTier] = useState(Math.min(3, have + 1))
  return (
    <div className="mm mm-center" style={{ ['--lc' as string]: lv.color }}>
      <div className="mm-card">
        <span className="mm-tag">{lv.icon} المستوى {N(s.level)} · الدرجة {N(n)}</span>
        <h1>{s.title}</h1>
        <div className="mm-tip">
          <b>💡 {s.tip.title}</b>
          <ol>{s.tip.lines.map((l, i) => <li key={i} style={{ animationDelay: `${0.25 + i * 0.35}s` }}>{l}</li>)}</ol>
        </div>
        <div className="mm-tiers">
          {[1, 2, 3].map((t) => {
            const got = have >= t, lock = t > have + 1
            return (
              <button key={t} type="button" disabled={lock} className={'mm-tier' + (tier === t ? ' on' : '') + (got ? ' got' : '') + (lock ? ' lock' : '')} onClick={() => setTier(t)}>
                <b>{lock ? '🔒' : '⭐'.repeat(t)}</b>
                <span>{TIER_NAME[t - 1]}</span>
                <small>{N(qSecs(n, t))} ث للسؤال</small>
                {got && <i>✓</i>}
              </button>
            )
          })}
        </div>
        <p className="mm-rule">{N(size)} سؤالًا · كل سؤال {N(qSecs(n, tier))} ثوانٍ · النجمة بـ {N(Math.ceil((size * pass) / 100))} إجابة صحيحة</p>
        {left <= 0 ? <p className="mm-limit">⛔ حاولت ٣ مرات اليوم في هذه الدرجة. راجع الطريقة في الأعلى، وعُد غدًا بتركيز 💪</p>
          : left < 3 && <p className="mm-limit soft">بقي لك {left === 1 ? 'محاولة واحدة' : 'محاولتان'} اليوم في هذه الدرجة — ركّز 🎯</p>}
        <div className="mm-row">
          <button type="button" className="mm-btn ghost" onClick={onBack}>الخريطة</button>
          <button type="button" className="mm-btn" disabled={left <= 0} onClick={() => onGo(tier)}>ابدأ {'⭐'.repeat(tier)} ⚡</button>
        </div>
      </div>
    </div>
  )
}

function GateIntro({ lv, passed, left, size, pass, onBack, onGo }: { lv: number; passed: boolean; left: number; size: number; pass: number; onBack: () => void; onGo: () => void }) {
  const L = LEVELS[lv - 1], ss = stagesOf(lv)
  return (
    <div className="mm mm-center" style={{ ['--lc' as string]: L.color }}>
      <div className="mm-card">
        <span className="mm-tag">🏁 اختبار عبور المستوى {N(lv)}</span>
        <h1>{L.icon} {L.title}</h1>
        <div className="mm-tip">
          <b>أسئلة مخلوطة من كل الدرجات</b>
          <ol>{ss.map((s, i) => <li key={s.n} style={{ animationDelay: `${0.2 + i * 0.15}s` }}>{s.title} <small>({N(qSecs(s.n, 0))} ث)</small></li>)}</ol>
        </div>
        <p className={'mm-limit' + (left > 0 ? ' soft' : '')}>{left > 9 ? 'أعد الاختبار كما تشاء.' : left <= 0 ? '⛔ انتهت محاولتاك اليوم. تدرّب وعُد غدًا 💪' : `للاختبار محاولتان في اليوم · بقي لك ${left === 1 ? 'محاولة واحدة' : 'محاولتان'}`}</p>
        <p className="mm-rule">{N(size)} سؤالًا مخلوطًا · انجح بـ {N(Math.ceil((size * pass) / 100))} إجابة صحيحة {lv < LEVELS.length ? `لتنتقل إلى المستوى ${N(lv + 1)}` : 'لتصير بطل الحساب الذهني'}{passed ? ' · اجتزته من قبل 🏆' : ''}</p>
        <div className="mm-row">
          <button type="button" className="mm-btn ghost" onClick={onBack}>الخريطة</button>
          <button type="button" className="mm-btn" disabled={left <= 0} onClick={onGo}>ابدأ الاختبار 🏁</button>
        </div>
      </div>
    </div>
  )
}

/** نهاية الجولة في الإطار الجديد: ما يراجعه وما بعده، بلا علامة. جولتان تكفيان لليوم ولو لم يتقن (القاعدة في skills/daily.ts) */
function NeoEnd({ name, rounds, r, max, trip, n, next, again }: { name: string; rounds: number; r: Res; max: number; trip: ReturnType<typeof mentalTrip>; n: number; next: NextTask; again: () => void }) {
  const miss = r.misses ?? [], [read, setRead] = useState(!miss.length), left = r.left ?? 1, enough = r.passed || rounds >= 2 || max - left >= 2 || left <= 0, lv = stageOf(n).level
  useEffect(() => { if (r.passed) S.up(); const t = setTimeout(() => setRead(true), Math.min(8000, 2000 + miss.length * 600)); return () => clearTimeout(t) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const rest = stagesOf(lv).filter((s) => s.n > n).length
  return <SkillEnd name={name} n={r.total} next={next} title={r.passed ? `أحسنت، أتقنت: ${stageOf(n).title}` : 'اقتربت كثيرًا'} again={r.passed || left <= 0 ? undefined : { label: enough ? 'جولة أخرى' : 'جولة ثانية', go: again, main: !enough, off: !read }}
    say={r.passed ? toGo(trip, rest, ['درجة واحدة', 'درجتان', 'درجات', 'درجة']) : enough ? 'يكفي هذا اليوم. نعود إليها غدًا.' : 'راجع هذه المسائل، ثم حاول مرة أخرى.'}>
    {miss.length > 0 && <section className="nk-box"><p>انظر إليها مرة أخيرة:</p><div className="nk-w">{miss.slice(0, 8).map((x, i) => <span key={i}>{x.t}{x.t.includes('؟') || x.t.length > 30 ? ' ' : ' = '}<b style={{ marginInlineStart: 8 }}>{N(x.ans)}</b></span>)}</div></section>}</SkillEnd>
}
function Play({ neo, m, size, onQuit, onDone }: { neo?: boolean; m: Mode; size: number; onQuit: () => void; onDone: (r: Res) => void }) {
  const gate = isGate(m) ? m.gate : 0
  const n = isGate(m) ? stagesOf(m.gate)[0].n : m.n
  const tier = isGate(m) ? 0 : m.tier
  const [qs] = useState<MQ[]>(() => (gate ? makeGate(gate, size) : makeRound(n, size)))
  const [i, setI] = useState(0)
  const [val, setVal] = useState('')
  const [fb, setFb] = useState<null | { ok: boolean; ans: number; late?: boolean }>(null)
  const [streak, setStreak] = useState(0)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const log = useRef<{ a: number; b: number; op: string; s: number; given: number; ms: number; ok: boolean; t: string }[]>([])
  const t0 = useRef(performance.now())
  const start = useRef(performance.now())
  const ended = useRef(false)
  /** جولة النجوم بتنسجّل أول ما تبلّش؛ إذا جاوب وطلع قبل ما يخلّص تُحتسب محاولة */
  const [sess, setSess] = useState<number | null>(gate ? 0 : null)
  const [left, setLeft] = useState(3)
  const [askQuit, setAskQuit] = useState(false)
  const told = useRef(false)
  useEffect(() => {
    if (gate) return
    let live = true
    call<{ session: number; left: number }>({ action: 'start', stage: n, tier })
      .then((r) => { if (!live) return; setSess(r.session); setLeft(r.left); t0.current = performance.now(); start.current = performance.now() })
      .catch((e) => { if (live) setErr(e instanceof Error ? e.message : String(e)) })
    return () => { live = false }
  }, [gate, n, tier])
  const markAnswered = () => { if (!told.current && sess) { told.current = true; call({ action: 'progress', session: sess }).catch(() => {}) } }
  const quit = () => {
    if (!gate && sess && log.current.length > 0) setAskQuit(true)
    else { if (sess) call({ action: 'quit', session: sess }).catch(() => {}); onQuit() }
  }
  const [, tick] = useState(0)
  useEffect(() => { const id = setInterval(() => tick((x) => x + 1), 200); return () => clearInterval(id) }, [])
  const q = qs[i]
  /** وقت السؤال حسب النجمة المطلوبة (أو وقت اختبار العبور)، ولأسئلة المراجعة حسب درجتها */
  const qLimit = (x: MQ) => qSecs(x.stage, tier) * 1000
  const limit = qLimit(q)
  const el = sess == null ? 0 : performance.now() - t0.current

  const finish = useCallback(async () => {
    ended.current = true
    setBusy(true)
    const totalMs = Math.round(performance.now() - start.current)
    void totalMs
    const misses: Miss[] = log.current.filter((x) => !x.ok).map((x) => ({ t: x.t, ans: compute({ a: x.a, b: x.b, op: x.op as MQ['op'] }), given: x.given }))
    try { onDone({ ...(await call<Res>(gate ? { action: 'gate', level: gate, qs: log.current } : { action: 'finish', stage: n, tier, qs: log.current, session: sess || undefined })), misses }) } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(false) }
  }, [n, tier, gate, onDone, sess])

  /** انتهى وقت السؤال: يُحسب خطأً ويظهر الجواب الصحيح ثم ننتقل */
  const late = useCallback(() => {
    if (fb || ended.current) return
    log.current.push({ a: q.a, b: q.b, op: q.op, s: q.stage, given: -1, ms: Math.round(limit), ok: false, t: show(q, N) })
    markAnswered()
    setFb({ ok: false, ans: compute(q), late: true }); setStreak(0); S.no()
    setTimeout(() => {
      setFb(null); setVal('')
      if (ended.current) return
      if (i + 1 >= qs.length) finish()
      else { setI(i + 1); t0.current = performance.now() }
    }, 1400)
  }, [fb, q, limit, i, qs.length, finish])
  useEffect(() => {
    if (busy || ended.current || sess == null) return
    if (!fb && el >= limit) late()
  })

  const submit = useCallback(() => {
    if (fb || !val) return
    const ans = compute(q), given = Number(val), ok = given === ans
    log.current.push({ a: q.a, b: q.b, op: q.op, s: q.stage, given, ms: Math.round(performance.now() - t0.current), ok, t: show(q, N) })
    markAnswered()
    setFb({ ok, ans }); setStreak((s) => (ok ? s + 1 : 0)); if (ok) S.ok(); else S.no()
    setTimeout(() => {
      setFb(null); setVal('')
      if (ended.current) return
      if (i + 1 >= qs.length) finish()
      else { setI(i + 1); t0.current = performance.now() }
    }, ok ? 380 : 1400)
  }, [fb, val, q, i, qs.length, finish])

  const press = useCallback((k: string) => {
    if (fb || busy || sess == null) return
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
    <div className={neo ? 'mm neo mm-play' : 'mm mm-play'}>
      {neo ? <Head name="الحساب الذهني" at={i} n={qs.length} onBack={quit} /> : <><header className="mm-top">
        <button type="button" className="mm-x" onClick={quit}>✕ إنهاء</button>
        <div className="mm-brand"><b>{gate ? `🏁 اختبار عبور المستوى ${N(gate)}` : `الدرجة ${N(n)} · ${'⭐'.repeat(tier)}`}</b><small>{gate ? LEVELS[gate - 1].title : `${stageOf(n).title} · ${TIER_NAME[tier - 1]}`}</small></div>
        <span className={'mm-chip' + (streak >= 3 ? ' fire' : '')}>{streak >= 3 ? `🔥 ${N(streak)}` : `✔ ${N(okCount)}`}</span>
      </header>
      <div className="mm-segs">{qs.map((_, k) => <i key={k} className={k < log.current.length ? (log.current[k].ok ? 'ok' : 'no') : k === i ? 'cur' : ''} />)}</div></>}
      <main className="mm-stage">
        <div className={'mm-q' + (fb ? (fb.ok ? ' ok' : ' no') : '') + (q.text ? ' word' : '')}>
          <div className="mm-timer"><i className={el / limit > 0.75 ? 'low' : ''} style={{ width: `${fb ? 0 : Math.max(0, 100 - (el / limit) * 100)}%` }} /></div>
          <small className="mm-qsec">{fb ? '' : `${N(Math.max(0, Math.ceil((limit - el) / 1000)))} ث`}</small>
          <div className="mm-expr">{show(q, N)}{!q.text && ' ='}</div>
          <div className="mm-ans">{fb && fb.late ? <><small className="mm-late">⏰ انتهى الوقت</small> <b>{N(fb.ans)}</b></> : fb && !fb.ok ? <><s>{N(val)}</s> <b>{N(fb.ans)}</b></> : val ? N(val) : <span className="mm-cursor">؟</span>}</div>
        </div>
        {err && <div className="mm-err">{err} {sess == null ? <button type="button" className="mm-btn" onClick={onQuit}>رجوع</button> : <button type="button" className="mm-btn" onClick={finish}>أعد الإرسال</button>}</div>}
        {sess == null && !err && <div className="mm-wait">لحظة… 🧠</div>}
        {askQuit && (
          <div className="mm-modal" role="dialog">
            <div className="mm-card">
              <h2>هل أنت متأكد أنك تريد الخروج؟</h2>
              {left <= 9 && <p className="mm-limit">إذا خرجت الآن <b>تُحتسب محاولة</b> في هذه الدرجة. {left - 1 <= 0 ? 'وهذه آخر محاولة لك اليوم.' : `يبقى لك ${left - 1 === 1 ? 'محاولة واحدة' : 'محاولتان'} اليوم.`}</p>}
              <div className="mm-row">
                <button type="button" className="mm-btn" onClick={() => setAskQuit(false)}>أكمل الجولة 💪</button>
                <button type="button" className="mm-btn ghost" onClick={() => { ended.current = true; if (sess) call({ action: 'quit', session: sess }).catch(() => {}); onQuit() }}>اخرج</button>
              </div>
            </div>
          </div>
        )}
        <div className="mm-pad" dir="ltr">
          {['7', '8', '9', '4', '5', '6', '1', '2', '3'].map((k) => <button key={k} type="button" onClick={() => press(k)}>{N(k)}</button>)}
          <button type="button" className="del" onClick={() => press('del')} aria-label="مسح">⌫</button>
          <button type="button" onClick={() => press('0')}>{N(0)}</button>
          <button type="button" className="ok" disabled={!val || !!fb || busy} onClick={() => press('ok')} aria-label="تأكيد">✓</button>
        </div>
        <small className="mm-count">سؤال {N(i + 1)} من {N(qs.length)}{!gate && q.stage !== n ? ' · مراجعة 🔁' : ''}</small>
      </main>
    </div>
  )
}

function Result({ home, m, r, next, onMap, onAgain, onIntro }: { home?: () => void; m: Mode; r: Res; next: { label: string; go: () => void } | null; onMap: () => void; onAgain: () => void; onIntro: () => void }) {
  const [reviewed, setReviewed] = useState(false)
  const misses = r.misses ?? []
  /** بعد الرسوب: زر الإعادة بيستنى لحظات حتى يقرأ غلطاته */
  useEffect(() => { const id = setTimeout(() => setReviewed(true), Math.min(8000, 2000 + (r.misses?.length ?? 0) * 600)); return () => clearTimeout(id) }, [r.misses])
  useEffect(() => { if (r.passed) S.up() }, [r.passed])
  const pct = Math.round((r.correct / r.total) * 100)
  const sec = (r.avgMs / 1000).toFixed(1)
  const gate = isGate(m) ? m.gate : 0
  const tier = isGate(m) ? 0 : m.tier
  const title = gate ? (r.passed ? (gate < LEVELS.length ? `عبرت إلى المستوى ${N(gate + 1)}!` : 'بطل الحساب الذهني!') : 'اقتربت! الاختبار يحتاج إلى تركيز')
    : r.passed ? `أخذت ${'⭐'.repeat(tier)} ${TIER_NAME[tier - 1]}!` : 'اقتربت! جرّب مرة ثانية'
  const advice = gate ? (r.passed ? 'أثبتّ أنك متمكّن من كل المستوى. 🏆' : 'راجع الدرجات التي أخطأت فيها، ثم عُد إلى الاختبار.')
    : r.passed ? (tier < 3 ? `الخطوة التالية: الدرجة نفسها بوقت أقل — ${N(qSecs((m as { n: number }).n, tier + 1))} ثوانٍ للسؤال.` : 'دقة وسرعة معًا. أداء بطل!')
    : 'ركّز على الدقة، وارجع إلى بطاقة الطريقة الذكية إذا احتجت.'
  return (
    <div className="mm mm-center" style={{ ['--lc' as string]: lvColor(gate || stageOf((m as { n: number }).n).level) }}>
      <div className={'mm-card res' + (r.passed ? ' win' : '')}>
        {r.passed && <div className="mm-confetti">{Array.from({ length: 24 }, (_, k) => <i key={k} style={{ left: `${(k * 37) % 100}%`, animationDelay: `${(k % 8) * 0.12}s` }} />)}</div>}
        <div className="mm-big">{r.passed ? (gate ? '🏆' : tier === 3 ? '🏅' : '🌟') : '💪'}</div>
        <h1>{title}</h1>
        {!gate && <div className="mm-starsbig">{[0, 1, 2].map((k) => <span key={k} className={k < Math.max(r.stars, (r.best ?? {})[String((m as { n: number }).n)] ?? 0) ? 'on' : ''} style={{ animationDelay: `${0.3 + k * 0.25}s` }}>★</span>)}</div>}
        <div className="mm-stats">
          <div><b>{N(r.correct)}/{N(r.total)}</b><small>صحيحة</small></div>
          <div><b>{N(pct)}٪</b><small>الدقة</small></div>
          <div><b>{Number(sec).toLocaleString('ar-EG')}</b><small>ثانية للسؤال</small></div>
        </div>
        {home ? <><p className="mm-rule">انتهى واجب الحساب الذهني.</p><button type="button" className="mm-go" onClick={home}>إلى واجباتي</button></> : <p className="mm-rule">{advice}</p>}
        {misses.length > 0 && (
          <div className="mm-miss">
            <b>{r.passed ? 'أخطاؤك — تعلّم منها:' : '👀 راجع أخطاءك قبل أن تعيد:'}</b>
            <ul>{misses.slice(0, 12).map((x, k) => <li key={k}><span>{x.t}{x.t.includes('؟') || x.t.length > 30 ? '' : ' ='}</span> <b>{N(x.ans)}</b>{x.given >= 0 ? <s>{N(x.given)}</s> : <small>⏰</small>}</li>)}</ul>
          </div>
        )}
        {!r.passed && r.left === 0 && <p className="mm-limit">⛔ {gate ? 'انتهت محاولتاك لاختبار العبور اليوم.' : 'انتهت محاولاتك لهذه الدرجة اليوم.'} تدرّب على درجة أخرى، وعُد غدًا 💪</p>}
        {!r.passed && (r.left ?? 1) > 0 && (r.left ?? 1) < 10 && <p className="mm-limit soft">بقي لك {r.left === 1 ? 'محاولة واحدة' : `${N(r.left ?? 0)} محاولات`} اليوم{gate ? ' للاختبار' : ' في هذه الدرجة'}</p>}
        {!home && <div className="mm-row">
          <button type="button" className="mm-btn ghost" onClick={onMap}>الخريطة</button>
          {!r.passed && <button type="button" className="mm-btn ghost" onClick={onIntro}>💡 الطريقة</button>}
          {!(!r.passed && r.left === 0) && <button type="button" className={'mm-btn' + (next ? ' ghost' : '')} disabled={!r.passed && misses.length > 0 && !reviewed} onClick={onAgain}>أعد الجولة</button>}
          {next && <button type="button" className="mm-btn" onClick={next.go}>{next.label}</button>}
        </div>}
      </div>
    </div>
  )
}
