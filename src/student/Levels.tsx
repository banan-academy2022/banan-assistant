/**
 * 🏆 مستويات لغتي (الخامس والسادس): أربعة مستويات، في كلّ مستوى خمسة أقسام، ولا انتقال إلّا بإتقانها كلّها.
 */
import { useEffect, useRef, useState } from 'react'
import { LEVELS, LEVELS_PLANNED, LSEC_INFO, L_PASS_SETS, L_PRACT_PASS, lFind, lPassage } from '../features/lit/levels'
import type { LLevel, LSection } from '../features/lit/levels'
import { judgeItem } from '../features/lit/journey'
import type { JItemId } from '../features/lit/journey'
import type { WStep } from '../features/lit/bank'
import { N } from './core'
import { shuffle } from './Spelling'
import { Clock, Model, QBar, REV, S, TM, call, dur, resetT0, useCountdown } from './Lit'
import { JQ } from './Journey'
import { AloudRec } from './Lit'

interface LSt { b?: Record<string, number>; t?: boolean; lk?: Record<string, string> }
export interface LState { lv: number; sec: Record<string, LSt>; ups?: { n: number; at: string }[] }
interface Wr { prompt_id: string; status: string; pass?: boolean }
interface Res { aloud?: boolean; kind: string; sec: string; n: number; passed: boolean; up: boolean; secDone: boolean; task: boolean; lv: number; hidden?: boolean; correct: number; total: number; pct: number | null; res: { id: string; ok: boolean }[] }
type Mode = 'practice' | 'test' | 'review'
type V = { k: 'map' } | { k: 'aloud'; n: number; s: string; p: string } | { k: 'sec'; n: number; s: string } | { k: 'play'; mode: Mode; n: number; s: string; set?: number; items: JItemId[] } | { k: 'res'; r: Res; items: JItemId[]; given: Record<string, unknown>; set?: number }

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hebron' }).format(new Date())
const P = (x: number) => `${N(x)}٪`
const secOf = (n: number, s: string) => LEVELS[n - 1]?.sections.find((x) => x.s === s)
const wcount = (t: string) => t.split(/\s+/).filter(Boolean).length

interface Al { passage_id: string; status: string; wcpm: number | null; acc: number | null }
/** حالة قسم في مستوى: التدريبات، الاختبار، القراءة الجهريّة (فهم المقروء)، ومهامّ الكتابة */
function secState(L: LState, n: number, sec: LSection, ws: Wr[], al: Al[]) {
  const st = L.sec?.[`${sec.s}${n}`] ?? {}
  const good = Object.values(st.b ?? {}).filter((x) => x >= L_PRACT_PASS).length
  const need = Math.min(L_PASS_SETS, sec.sets.length)
  const tasks = (sec.tasks ?? []).map((t) => { const mine = ws.filter((w) => w.prompt_id === t.id); return { t, pass: mine.some((w) => w.pass), pend: mine[0]?.status === 'new', tried: mine.length > 0 } })
  const a = sec.aloud, mineA = a ? al.filter((x) => x.passage_id === a.p) : []
  const aOk = !a || mineA.some((x) => (x.status === 'passed' || (x.status === 'reviewed' && Number(x.acc ?? 0) >= a.acc)) && Number(x.wcpm ?? 0) >= a.w)
  const aPend = !!a && !aOk && mineA[0]?.status === 'new'
  const wDone = tasks.every((x) => x.pass)
  const done = (!!st.t && wDone && aOk) || L.lv > n
  const nextT = tasks.find((x) => !x.pass)
  const label = done ? '🏅 أتقنته' : st.t ? (!aOk ? (aPend ? '⏳ قراءتك عند المعلّمة' : '🎙️ بقيت القراءة الجهريّة') : nextT ? (nextT.pend ? '⏳ الكتابة عند المعلّمة' : nextT.tried ? '✏️ أعد كتابة المهمّة' : '✍️ بقيت مهمّة الكتابة') : '') : good >= need ? '🎯 اختبار الإتقان مفتوح' : `تدريب ${N(good)} من ${N(need)}`
  return { st, good, need, done, testOpen: good >= need && !st.t, tasks, aOk, aPend, label }
}

export function Levels({ steps = null, jr, writings, aloud = [], aiAloud = false, unlocks = [], blocked, reload, onBack, onWrite, onMore, start }: { steps?: string[] | null; jr: { L?: LState; bank?: Record<string, { b: number; due: string }> }; writings: Wr[]; aloud?: Al[]; aiAloud?: boolean; unlocks?: string[]; blocked: boolean; reload: () => Promise<void> | void; onBack: () => void; onWrite: (t: WStep) => void; onMore?: () => void; start?: { n: number; s: string } }) {
  const [v, setV] = useState<V>(start ? { k: 'sec', ...start } : { k: 'map' })
  const L: LState = jr.L ?? { lv: 1, sec: {} }
  const go = (x: V) => { S.key(); resetT0(); window.scrollTo({ top: 0 }); setV(x) }
  const due = Object.entries(jr.bank ?? {}).filter(([id, c]) => id.startsWith('l') && c.due <= today()).map(([id]) => lFind(id)).filter(Boolean) as JItemId[]

  if (v.k === 'aloud') { const pas = lPassage(v.p)!; return <AloudRec p={{ id: pas.id, title: pas.title, text: pas.text } as never} ai={aiAloud} onBack={async () => { await reload(); go({ k: 'sec', n: v.n, s: v.s }) }} /> }
  if (v.k === 'play') return <Play {...v} onQuit={() => go(v.mode === 'review' ? { k: 'map' } : { k: 'sec', n: v.n, s: v.s })} onDone={async (r, items, given) => { await reload(); setV({ k: 'res', r, items, given, set: v.set }) }} />
  if (v.k === 'res') return <Result r={v.r} items={v.items} given={v.given} onMap={() => go({ k: 'map' })} onSec={() => go({ k: 'sec', n: v.r.n, s: v.r.sec })}
    onWrite={() => { const sec = secOf(v.r.n, v.r.sec); const t = sec ? secState(L, v.r.n, sec, writings, aloud).tasks.find((x) => !x.pass)?.t : null; if (t) onWrite(t) }} />
  if (v.k === 'sec') {
    const lv = LEVELS[v.n - 1], sec = secOf(v.n, v.s)!
    return <Section lv={lv} sec={sec} unlocks={unlocks} ss={secState(L, v.n, sec, writings, aloud)} cur={steps ? v.n >= L.lv : v.n === L.lv} blocked={blocked} onBack={() => go({ k: 'map' })} onWrite={(t) => onWrite(t)} onAloud={(p) => go({ k: 'aloud', n: v.n, s: v.s, p })}
      onPlay={(mode, set) => go({ k: 'play', mode, n: v.n, s: v.s, set, items: mode === 'test' ? sec.test : sec.s === 'c' ? sec.sets[set!] : shuffle(sec.sets[set!]) })} />
  }

  const doneLv = Math.min(L.lv - 1, LEVELS.length + LEVELS_PLANNED.length)
  return (
    <div className="lt lv">
      <header className="sl-top">
        <button type="button" className="sl-x" onClick={onBack}>→ رجوع</button>
        <div className="sl-brand"><b>🏆 مستويات لغتي</b><small>{steps ? 'ما فتحته لك معلّمتك' : 'أربعة مستويات… تنتقل حين تتقن أقسام المستوى كلّها'}</small></div>
      </header>
      {blocked && <div className="lt-lock">🔒 <b>التدريب مغلق الآن</b> أو انتهى وقتك لليوم.</div>}
      {steps && !steps.length && <div className="lt-lock">🌱 <b>لم تُفتح لك خطوة بعد.</b></div>}
      {!steps && <div className="lv-path">{[...LEVELS, ...LEVELS_PLANNED].map((l) => <i key={l.n} className={l.n <= doneLv ? 'on' : l.n === L.lv ? 'cur' : ''}><b>{N(l.n)}</b></i>)}</div>}
      {due.length > 0 && (
        <button type="button" className="jr-review" disabled={blocked} onClick={() => go({ k: 'play', mode: 'review', n: 0, s: '', items: shuffle(due).slice(0, 10) })}>
          <span>🔁</span><div><b>أخطائي للمراجعة</b><small>{due.length === 1 ? 'سؤال واحد عاد' : due.length === 2 ? 'سؤالان عادا' : `${N(due.length)} ${due.length < 11 ? 'أسئلة عادت' : 'سؤالًا عادت'}`} إليك اليوم لتثبّتها</small></div><i>←</i>
        </button>
      )}
      {LEVELS.map((lv) => {
        const secs = lv.sections.filter((x) => !steps || steps.includes(`${x.s}${lv.n}`))
        if (!secs.length) return null
        const sts = secs.map((sec) => secState(L, lv.n, sec, writings, aloud))
        const state = steps ? (sts.every((x) => x.done) ? 'done' : 'cur') : lv.n < L.lv ? 'done' : lv.n === L.lv ? 'cur' : 'lock'
        return (
          <section key={lv.n} className={'lv-card ' + state}>
            <div className="lv-head"><span className="lv-n">{state === 'done' ? '✓' : N(lv.n)}</span><div><b>{lv.name}</b><small>{lv.desc} · النصوص {lv.words}</small></div>
              <span className="lv-prog">{N(sts.filter((x) => x.done).length)}/{N(secs.length)}</span></div>
            <div className="lv-secs">{secs.map((sec, k) => (
              <button type="button" key={sec.s} className={'lv-sec s-' + sec.s + (sts[k].done ? ' ok' : '')} disabled={state === 'lock' || blocked} onClick={() => go({ k: 'sec', n: lv.n, s: sec.s })}>
                <span className="ic">{sts[k].done ? '🏅' : sec.icon}</span><b>{sec.title}</b><small>{sts[k].label}</small>
              </button>
            ))}</div>
          </section>
        )
      })}
      {!steps && LEVELS_PLANNED.map((l) => (
        <section key={l.n} className="lv-card lock"><div className="lv-head"><span className="lv-n">🔒</span><div><b>{l.name}</b><small>{l.desc}</small></div></div></section>
      ))}
      {onMore && <button type="button" className="lv-more" onClick={onMore}>🧩 تدريبات إضافيّة (سرعة القراءة، الإملاء، نصوص أخرى…)</button>}
    </div>
  )
}

/* ===== قسم داخل مستوى: الاستراتيجيّة، نموذج محلول، التدريبات، الاختبار، مهمّة الكتابة ===== */
function Section({ lv, sec, ss, unlocks, cur, blocked, onBack, onPlay, onWrite, onAloud }: { lv: LLevel; sec: LSection; unlocks: string[]; ss: ReturnType<typeof secState>; cur: boolean; blocked: boolean; onBack: () => void; onPlay: (m: Mode, set?: number) => void; onWrite: (t: WStep) => void; onAloud: (p: string) => void }) {
  const [k, setK] = useState(0)
  const m = sec.model
  const parts = m.ev && m.text.includes(m.ev) && k >= m.think.length ? m.text.split(m.ev) : null
  return (
    <div className="lt jr lv">
      <header className="sl-top">
        <button type="button" className="sl-x" onClick={onBack}>→ المستويات</button>
        <div className="sl-brand"><b>{sec.icon} {sec.title} · المستوى {N(lv.n)}</b><small>{sec.goal}</small></div>
      </header>
      <section className="jr-card"><h3>🪜 الاستراتيجيّة: هكذا أفكّر</h3><ol className="jr-strat">{sec.strat.map((s, i) => <li key={i}><i>{N(i + 1)}</i><span>{s}</span></li>)}</ol></section>
      <section className="jr-card jr-model">
        <h3>🧠 شاهد كيف أحلّ</h3>
        <div className="jr-text">{parts ? <>{parts[0]}<mark>{m.ev}</mark>{parts.slice(1).join(m.ev)}</> : m.text}</div>
        <p className="jr-q">❓ {m.q}</p>
        <ol className="jr-think">{m.think.slice(0, k).map((t, i) => <li key={i}>{t}</li>)}</ol>
        {k < m.think.length ? <button type="button" className="sl-go sm ghost" onClick={() => { S.key(); setK(k + 1) }}>{k === 0 ? 'كيف أفكّر؟ 🤔' : 'الخطوة التالية ←'}</button> : <div className="jr-ans">✔️ الجواب: <b>{m.a}</b></div>}
      </section>
      {sec.lessons && <section className="jr-card"><h3>📌 القواعد باختصار</h3><div className="lv-rules">{sec.lessons.map((l, i) => (
        <div key={i} className="lv-rule"><b>{N(i + 1)}. {l.title}</b><p>{l.rule}</p><ul>{l.ex.map((e, k) => <li key={k}>{e}</li>)}</ul></div>
      ))}</div></section>}
      {sec.tasks?.[0] && <section className="jr-card"><h3>📄 نموذج كتابة ملوّن</h3><Model s={sec.tasks[0]} /></section>}
      <section className="jr-card">
        <h3>✍️ {sec.s === 'c' ? 'نصوص التدريب' : 'التدريبات'}</h3>
        <p className="jr-rule" style={{ marginTop: 0 }}>انجح فيها كلّها ({N(ss.need)}) بنسبة {P(L_PRACT_PASS)} فأكثر ليُفتح اختبار الإتقان. إن رسبت في تدريب يُفتح لك غدًا أو بإذن معلّمتك.</p>
        <div className="lv-sets">{sec.sets.map((set, i) => {
          const best = ss.st.b?.[i] ?? 0, pas = sec.s === 'c' ? lPassage((set[0] as { p: string }).p) : null
          const locked = ss.st.lk?.[i] === today() && !unlocks.includes(`${sec.s}${lv.n}:${i}`)
          return (
            <button type="button" key={i} className={'lv-set' + (best >= L_PRACT_PASS ? ' ok' : '') + (locked ? ' lk' : '')} disabled={blocked || locked} onClick={() => onPlay('practice', i)}>
              <span className="ic">{locked ? '🔒' : best >= L_PRACT_PASS ? '✅' : sec.s === 'c' ? '📄' : '🎯'}</span>
              <div><b>{sec.setNames[i]}</b><small>{locked ? 'رسبت فيه اليوم: يُفتح غدًا أو بإذن معلّمتك' : `${pas ? `${pas.kind} · ${N(wcount(pas.text))} كلمة · ` : ''}${N(set.length)} أسئلة`}</small></div>
              <i className="st">{best ? P(best) : 'ابدأ'}</i>
            </button>
          )
        })}</div>
      </section>
      <section className="jr-card jr-go">
        <h3>🏅 اختبار الإتقان{sec.s === 'c' ? `: نصّ جديد «${sec.testName}»` : ''}</h3>
        {ss.st.t || !cur ? <p className="jr-rule">اجتزت اختبار الإتقان ✔️</p> : <>
          <button type="button" className={'sl-go' + (ss.testOpen ? ' gold' : ' ghost')} disabled={!ss.testOpen || blocked} onClick={() => onPlay('test')}>🏅 ادخل الاختبار ({N(sec.test.length)} أسئلة)</button>
          <p className="jr-rule">{ss.testOpen ? `تنجح إذا أجبت ٩٠٪ من الأسئلة صحيحة. إن لم تنجح تعود إلى التدريبات من جديد.${(TM.lt?.[sec.s] ?? ({ c: 20, v: 10, g: 10, f: 10, e: 10, w: 15 } as Record<string, number>)[sec.s]) > 0 ? ` ⏱️ وقت الاختبار ${N(TM.lt?.[sec.s] ?? ({ c: 20, v: 10, g: 10, f: 10, e: 10, w: 15 } as Record<string, number>)[sec.s])} دقيقة، ويُسلَّم تلقائيًّا عند انتهائه.` : ''}` : `يُفتح بعد نجاحك في ${N(ss.need)} تدريبات (${N(ss.good)} حتّى الآن).`}</p>
        </>}
      </section>
      {sec.aloud && (
        <section className="jr-card jr-stages">
          <h3>🎙️ القراءة الجهريّة: «{sec.testName}»</h3>
          <p className="jr-rule" style={{ marginTop: 0 }}>بعد أن تجتاز اختبار الفهم، اقرأ نصّ الاختبار بصوت واضح: الدقّة {N(sec.aloud.acc)}٪ فأكثر، وسرعتك {N(sec.aloud.w)} كلمة صحيحة في الدقيقة على الأقلّ.</p>
          {ss.aOk && (ss.st.t || !cur) ? <p className="jr-rule">🏅 أتقنت القراءة الجهريّة</p>
            : <button type="button" className="sl-go" disabled={blocked || !(ss.st.t || !cur) || ss.aPend} onClick={() => onAloud(sec.aloud!.p)}>{ss.aPend ? '⏳ قراءتك عند معلّمتك' : !(ss.st.t || !cur) ? '🔒 تُفتح بعد اختبار الفهم' : '🎙️ اقرأ النصّ بصوتك'}</button>}
        </section>
      )}
      {(sec.tasks ?? []).length > 0 && (
        <section className="jr-card jr-stages">
          <h3>📝 مهامّ الكتابة ({N(sec.tasks!.length)})</h3>
          <p className="jr-rule" style={{ marginTop: 0 }}>تُفتح بعد اختبار الإتقان، وتصحّحها معلّمتك؛ تحتاج {N(7)} من {N(10)} فأكثر في كلّ مهمّة، وإن كانت أقلّ تعيد الكتابة بعد ملاحظاتها.</p>
          {ss.tasks.map((x, i) => (
            <div key={x.t.id} className={'lv-task' + (x.pass ? ' ok' : x.pend ? ' wait' : '')}>
              <div><b>{x.t.icon} المهمّة {N(i + 1)}: {x.t.task.title}</b><small>{x.t.task.task}</small></div>
              {x.pass ? <em>🏅 أتقنتها</em> : <button type="button" className="sl-go sm" disabled={blocked || x.pend || !(ss.st.t || !cur) || (i > 0 && !ss.tasks[i - 1].pass)} onClick={() => onWrite(x.t)}>{x.pend ? '⏳ عند المعلّمة' : !(ss.st.t || !cur) ? '🔒' : i > 0 && !ss.tasks[i - 1].pass ? '🔒 بعد المهمّة السابقة' : x.tried ? '✏️ أعد الكتابة' : '✍️ اكتب'}</button>}
            </div>
          ))}
        </section>
      )}
    </div>
  )
}

/* ===== ▶️ اللعب ===== */
function Play({ mode, n, s, set, items, onQuit, onDone }: { mode: Mode; n: number; s: string; set?: number; items: JItemId[]; onQuit: () => void; onDone: (r: Res, items: JItemId[], given: Record<string, unknown>) => void }) {
  const [i, setI] = useState(0)
  const [given, setGiven] = useState<Record<string, unknown>>({})
  const [shown, setShown] = useState<null | { ok: boolean; right: string }>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState(true)
  const onTime = useRef(() => {})
  const it = items[i]
  // ⏱️ التدريب بلا عدّاد. الاختبار له وقت كلّيّ للقسم، وكلمات الإملاء في الاختبار لها ثوانٍ محدودة
  const LT_DEF: Record<string, number> = { c: 20, v: 10, g: 10, f: 10, e: 10, w: 15, ew: 20 }
  const lt = (k: string) => TM.lt?.[k] ?? LT_DEF[k]
  const isTest = mode === 'test'
  const word = isTest && (it.t === 'say' || it.t === 'dict') && lt('ew') > 0 ? lt('ew') : undefined
  const qLeft = useCountdown(word, i, () => onTime.current(), !shown && !busy && !!word)
  const totalSec = isTest && lt(s) > 0 ? lt(s) * 60 : undefined
  const allLeft = useCountdown(totalSec, 'test', () => onAll.current(), !busy)
  const onAll = useRef(() => {})
  // لا نكشف الصواب أثناء التدريب أو الاختبار: الطالب يعرف نتيجته في النهاية فقط، حتّى لا يحفظ الإجابات ويعيدها
  const test = mode === 'test', instant = REV.instant && mode === 'review'
  const pid = it.t === 'pq' || it.t === 'open' ? it.p ?? null : null, pas = pid ? lPassage(pid) : null
  useEffect(() => { if (i > 0 && pid && (items[i - 1] as { p?: string }).p !== pid) setOpen(true) }, [i, pid, items])
  const check = (val: unknown) => {
    if (shown) return
    const j = judgeItem(it, val); setGiven((g) => ({ ...g, [it.id]: val })); setShown(j)
    if (!instant) S.key(); else if (j.ok) S.ok(); else S.no()
  }
  onTime.current = () => check(it.t === 'odd' ? -1 : '')
  const submit = async () => {
    setBusy(true)
    try {
      const r = await call<Res>({ action: 'level', kind: mode, sec: s, level: n, set, dur: dur(), ans: items.map((y) => ({ id: y.id, given: given[y.id] ?? '' })) })
      if (r.up || r.passed) S.up()
      onDone(r, items, given)
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(false) }
  }
  const next = () => { if (i + 1 < items.length) { setI(i + 1); setShown(null) } else submit() }
  // انتهى وقت الاختبار: يُسلَّم بما أُجيب عنه، والباقي يُحسب خطأ
  onAll.current = () => { if (!busy) submit() }
  const sec = s ? LSEC_INFO[s as keyof typeof LSEC_INFO] : null
  const title = mode === 'review' ? '🔁 مراجعة أخطائي' : `${sec?.icon} ${test ? 'اختبار الإتقان' : 'تدريب'} · ${sec?.title} · المستوى ${N(n)}`
  return (
    <div className={'lt lt-play jr lv' + (pas ? ' has-pas' : '')}>
      <header className="sl-top">
        <button type="button" className="sl-x" onClick={onQuit}>✕</button>
        <div className="sl-prog"><i style={{ width: `${((i + (shown ? 1 : 0)) / items.length) * 100}%` }} /></div>
        {totalSec ? <Clock left={allLeft} total={totalSec} /> : null}
        <span className="sl-chip">{N(i + 1)}/{N(items.length)}</span>
      </header>
      <p className="jr-mode">{title}</p>
      <div className="lv-play">
        {pas && (
          <aside className={'lv-pas' + (open ? '' : ' shut')}>
            <button type="button" className="lv-pas-h" onClick={() => setOpen(!open)}><b>📄 {pas.title}</b><small>{open ? 'إخفاء النصّ ▲' : 'إظهار النصّ ▼'}</small></button>
            {open && <div className="jr-text lv-pas-t">{pas.text}</div>}
          </aside>
        )}
        <div className="sl-q" key={it.id}>
          {!shown && word && <QBar left={qLeft} total={word} />}
          <JQ it={it} disabled={!!shown} instant={instant} onAnswer={check} />
          {shown && (
            <div className={'sl-fb ' + (!instant ? 'neu' : shown.ok ? 'ok' : 'no')}>
              <b>{!instant ? '✓ سُجّلت إجابتك' : shown.ok ? 'ممتاز! 🌟' : given[it.id] === '' || given[it.id] === -1 ? '⏰ انتهى وقت السؤال' : 'انتبه 💡'}</b>
              {instant && !shown.ok && <span>الصواب: <strong>{shown.right}</strong>{pas && <em className="jr-hint">ارجع إلى النصّ وابحث عن الدليل.</em>}</span>}
              <button type="button" className="sl-go sm" disabled={busy} onClick={next}>{busy ? '…' : i + 1 < items.length ? 'التالي ←' : 'النتيجة'}</button>
            </div>
          )}
          {err && <div className="sl-err">{err} <button type="button" onClick={submit}>أعد الإرسال</button></div>}
        </div>
      </div>
    </div>
  )
}

/* ===== 🏁 النتيجة ===== */
function Result({ r, items, given, onMap, onSec, onWrite }: { r: Res; items: JItemId[]; given: Record<string, unknown>; onMap: () => void; onSec: () => void; onWrite: () => void }) {
  const wrong = r.hidden ? [] : items.filter((it) => r.res.find((x) => x.id === it.id && !x.ok))
  let big = '💪', head = '', sub = ''
  if (r.up) { big = '🏆'; head = `أتقنت المستوى ${N(r.n)} كاملًا!`; sub = r.lv > LEVELS.length ? 'أنهيت المستويات المتاحة حاليًّا، وستُفتح المستويات التالية قريبًا.' : `انتقلت إلى المستوى ${N(r.lv)}. أحسنت!` }
  else if (r.kind === 'test') { big = r.passed ? '🎉' : '📚'; head = r.passed ? 'اجتزت اختبار الإتقان!' : 'لم تصل إلى الإتقان بعد'; /* الاختبار لا يكشف الإجابات أبدًا */ sub = r.passed ? (r.aloud ? 'بقيت خطوة أخيرة: اقرأ نصّ الاختبار بصوتك من صفحة القسم، بدقّة وسرعة كافيتين، ليكتمل القسم.' : r.task ? 'بقيت مهامّ الكتابة، وحين تصحّحها معلّمتك بعلامة ٧ من ١٠ فأكثر يكتمل هذا القسم.' : 'أتقنت هذا القسم. أكمل بقيّة أقسام المستوى لتنتقل.') : `تحتاج ٩٠٪ على الأقلّ. عُد إلى التدريبات وانجح فيها كلّها من جديد، ثمّ أعد الاختبار.` }
  else if (r.kind === 'practice') { big = r.passed ? '🎯' : '💪'; head = r.passed ? 'أحسنت! نجحت في هذا التدريب' : 'تدرّب مرّة أخرى'; sub = r.passed ? 'انجح في كلّ تدريبات القسم ليُفتح اختبار الإتقان.' : `هدفك ${P(L_PRACT_PASS)} على الأقلّ. هذا التدريب يُفتح لك غدًا (أو بإذن معلّمتك)، وتستطيع الآن أن تجرّب تدريبًا آخر.` }
  else { big = r.passed ? '🌟' : '🔁'; head = r.passed ? 'ثبّتّ أخطاءك السابقة' : 'سنعود إليها غدًا'; sub = 'الصحيحة تعود بعد مدّة أطول حتّى تثبت، والخاطئة تعود غدًا.' }
  return (
    <div className="lt jr lv">
      <div className={'sl-card jr-res' + (r.up || (r.kind === 'test' && r.passed) ? ' party' : '')}>
        {(r.up || (r.kind === 'test' && r.passed)) && <div className="jr-conf" aria-hidden>{Array.from({ length: 18 }, (_, k) => <i key={k} style={{ ['--k' as string]: k }} />)}</div>}
        <div className="sl-big">{big}</div>
        <h2>{head}</h2>
        {!r.hidden && r.pct != null && <p className="sl-score">{N(r.correct)} من {N(r.total)} <span className="jr-pct">{P(r.pct)}</span></p>}
        <p className="sl-tip">{sub}</p>
        {wrong.length > 0 && r.kind === 'practice' && (
          r.passed && REV.instant
            ? <details className="jr-wrong"><summary>راجع أخطاءك ({N(wrong.length)})</summary>
                {wrong.map((it) => <div key={it.id}><small>{'q' in it ? it.q : ''}</small><b>✔️ {judgeItem(it, given[it.id]).right}</b></div>)}
              </details>
            : <div className="jr-wrong lv-miss"><b>أخطأت في {wrong.length === 1 ? 'سؤال واحد' : wrong.length === 2 ? 'سؤالين' : `${N(wrong.length)} أسئلة`}:</b>
                {wrong.map((it) => <div key={it.id}><small>{'q' in it ? it.q : ''}</small></div>)}
                <em>لن نعطيك الإجابات الآن 🙂 ارجع إلى {items[0]?.t === 'pq' ? 'النصّ واقرأه من جديد، وابحث عن الدليل' : 'الاستراتيجيّة'}، ثمّ أعد المحاولة. تظهر الإجابات بعد أن تنجح.</em>
              </div>
        )}
        <div className="sl-btns">
          {r.kind === 'test' && r.passed && r.task && !r.up && <button type="button" className="sl-go gold" onClick={onWrite}>✍️ اكتب المهمّة الآن</button>}
          {r.kind !== 'review' && !r.up && <button type="button" className="sl-go" onClick={onSec}>رجوع إلى القسم</button>}
          <button type="button" className="sl-go ghost" onClick={onMap}>المستويات</button>
        </div>
      </div>
    </div>
  )
}
