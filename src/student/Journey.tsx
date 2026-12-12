/**
 * 🧭 رحلة المهارات — فهم المقروء خطوة بخطوة: تحديد مستوى ← درس (استراتيجيّة + نموذج محلول) ← تدريب ← اختبار إتقان ← الدرجة التالية.
 * الطالب يبدأ من درجته الحقيقيّة، ولا ينتقل إلّا بالإتقان (٨٥٪ في التدريب ثمّ ٩ من ١٠ في الاختبار)، وأخطاؤه تعود إليه للمراجعة.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { JSKILLS, JPRACT, JTEST, JPRACT_PASS, jFind, judgeJ } from '../features/lit/journey'
import type { JItemId, JLevel } from '../features/lit/journey'
import { NZ } from '../features/lit/journey'
import { STEPS } from '../features/lit/bank'
import type { XItemId } from '../features/lit/bank'
import { N } from './core'
import { Question, shuffle } from './Spelling'
import { colloquial } from '../features/lit/bank'
import { Model, QBar, REV, S, TM, XQ, call, dur, resetT0, useCountdown } from './Lit'

export interface JSkillState { lv: number; placed: boolean; best: Record<string, number>; tp?: Record<string, boolean>; ups?: { n: number; at: string }[] }
export interface JState { c?: JSkillState; w?: JSkillState; bank?: Record<string, { b: number; due: string }>; days?: Record<string, number> }
interface JWr { prompt_id: string; status: string; pass?: boolean }
interface JRes { tp?: boolean; lv: number; placed: boolean; up: boolean; passed: boolean; kind: string; n: number; hidden?: boolean; correct: number; total: number; pct: number | null; res: { id: string; ok: boolean }[] }
type Mode = 'place' | 'practice' | 'test' | 'review'
type V = { k: 'map' } | { k: 'lesson'; n: number } | { k: 'play'; mode: Mode; n: number; items: JItemId[] } | { k: 'res'; r: JRes; items: JItemId[]; given: Record<string, unknown> }

let SK = JSKILLS[0]
let SKID: 'c' | 'w' = 'c'
const HEAD = { c: { t: '📖 فهم المقروء خطوة بخطوة', s: 'أفهم ما أقرأ… درجة درجة', done: 'أنت قارئ ماهر. تابع بنصوص التحدّي لتبقى في القمّة.' }, w: { t: '✍️ التعبير خطوة بخطوة', s: 'من الجملة التامّة إلى المقالة المقنعة', done: 'صرت كاتبًا! تابع في ورشة الكتابة الحرّة.' } }
/** حالة مهمّة الكتابة لدرجة من درجات التعبير */
export function taskState(n: number, ws: JWr[], st: JSkillState) {
  const id = SK.tasks?.[n]; if (!id) return null
  const mine = ws.filter((w) => w.prompt_id === id), last = mine[0]
  const pass = mine.some((w) => w.pass), pending = last?.status === 'new'
  const open = !!st.tp?.[n] || n < st.lv
  return { id, pass, pending, open, rewrite: !!last && !pass && !pending, label: pass ? '🏅 أتقنت الكتابة' : pending ? '⏳ كتابتك عند معلّمتك للتصحيح' : last ? '✏️ أعد الكتابة بعد ملاحظات معلّمتك' : open ? '✍️ اكتب مهمّة الدرجة' : '🔒 تُفتح بعد اختبار الإتقان' }
}
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hebron' }).format(new Date())
const pctTxt = (p: number) => `${N(p)}٪`
const streakOf = (days: Record<string, number> = {}) => {
  let n = 0; const d = new Date(today() + 'T12:00:00Z')
  if (!days[today()]) d.setUTCDate(d.getUTCDate() - 1)
  while (days[d.toISOString().slice(0, 10)]) { n++; d.setUTCDate(d.getUTCDate() - 1) }
  return n
}

export function Journey({ skill = 'c', jr, writings = [], start, blocked, reload, onBack, onChallenge, onWrite }: { skill?: 'c' | 'w'; jr: JState; writings?: JWr[]; start?: number; blocked: boolean; reload: () => Promise<void> | void; onBack: () => void; onChallenge?: () => void; onWrite?: (n: number) => void }) {
  SK = JSKILLS.find((x) => x.id === skill)!; SKID = skill
  const [v, setV] = useState<V>(start ? { k: 'lesson', n: start } : { k: 'map' })
  const st: JSkillState = jr[skill] ?? { lv: 1, placed: false, best: {} }
  const go = (x: V) => { S.key(); resetT0(); window.scrollTo({ top: 0 }); setV(x) }
  const due = Object.entries(jr.bank ?? {}).filter(([id, c]) => id.startsWith(`j${skill}`) && c.due <= today()).map(([id]) => jFind(id)).filter(Boolean) as JItemId[]
  const done = async (r: JRes, items: JItemId[], given: Record<string, unknown>) => { await reload(); setV({ k: 'res', r, items, given }) }

  if (v.k === 'play') return <Play mode={v.mode} n={v.n} items={v.items} onQuit={() => go(v.mode === 'place' || v.mode === 'review' ? { k: 'map' } : { k: 'lesson', n: v.n })} onDone={done} />
  if (v.k === 'res') return <Result r={v.r} items={v.items} given={v.given} onWrite={onWrite} onMap={() => go({ k: 'map' })} onLesson={(n) => go({ k: 'lesson', n })} onTest={(n) => go({ k: 'play', mode: 'test', n, items: shuffle(SK.levels[n - 1].items).slice(0, JTEST) })} />
  if (v.k === 'lesson') return <Lesson L={SK.levels[v.n - 1]} st={st} writings={writings} onWrite={onWrite} blocked={blocked} onBack={() => go({ k: 'map' })}
    onPlay={(mode) => go({ k: 'play', mode, n: v.n, items: shuffle(SK.levels[v.n - 1].items).slice(0, mode === 'test' ? JTEST : JPRACT) })} />

  // 🗺️ الخريطة
  const placeItems = SK.levels.flatMap((l) => l.items.slice(0, 2))
  const finished = st.placed && st.lv > SK.levels.length
  const streak = streakOf(jr.days)
  return (
    <div className="lt jr">
      <header className="sl-top">
        <button type="button" className="sl-x" onClick={onBack}>→ رجوع</button>
        <div className="sl-brand"><b>{HEAD[skill].t}</b><small>{HEAD[skill].s}</small></div>
        {streak > 0 && <span className="sl-chip">🔥 {streak === 2 ? 'يومان' : `${N(streak)} ${streak > 2 && streak < 11 ? 'أيّام' : 'يوم'}`}</span>}
      </header>
      {blocked && <div className="lt-lock">🔒 <b>التدريب مغلق الآن</b> أو انتهى وقتك لليوم.</div>}
      {!st.placed ? (
        <div className="jr-intro">
          <div className="jr-intro-ic">🧭</div>
          <h2>لنعرف من أين تبدأ</h2>
          <p>أسئلة قصيرة تتدرّج من السهل إلى الصعب. أجب بهدوء ولا تستعجل: لا علامة هنا، نريد فقط أن نضعك على الدرجة المناسبة لك.</p>
          <ul className="jr-steps">{SK.levels.map((l) => <li key={l.n}><i>{l.icon}</i>{l.title}</li>)}</ul>
          <button type="button" className="sl-go" disabled={blocked} onClick={() => go({ k: 'play', mode: 'place', n: 0, items: placeItems })}>ابدأ اختبار تحديد المستوى</button>
        </div>
      ) : (
        <>
          <div className="jr-top">
            <div className="jr-ring" style={{ ['--p' as string]: `${(Math.min(st.lv - 1, SK.levels.length) / SK.levels.length) * 100}%` }}><b>{N(Math.min(st.lv - 1, SK.levels.length))}</b><small>من {N(SK.levels.length)}</small></div>
            <div className="jr-top-tx">
              {finished ? <><b>🏆 أتممت كلّ الدرجات!</b><small>{HEAD[skill].done}</small></>
                : <><b>درجتك الآن: {SK.levels[st.lv - 1].icon} {SK.levels[st.lv - 1].title}</b><small>{SK.levels[st.lv - 1].goal}</small></>}
              <div className="jr-top-btns">
                {!finished && <button type="button" className="sl-go sm" disabled={blocked} onClick={() => go({ k: 'lesson', n: st.lv })}>تابع درجتي ←</button>}
                {finished && onChallenge && <button type="button" className="sl-go sm" onClick={onChallenge}>{skill === 'w' ? 'ورشة الكتابة الحرّة ←' : 'نصوص التحدّي ←'}</button>}
              </div>
            </div>
          </div>
          {due.length > 0 && (
            <button type="button" className="jr-review" disabled={blocked} onClick={() => go({ k: 'play', mode: 'review', n: 0, items: shuffle(due).slice(0, 8) })}>
              <span>🔁</span><div><b>أخطائي للمراجعة</b><small>{due.length === 1 ? 'سؤال واحد عاد' : due.length === 2 ? 'سؤالان عادا' : `${N(due.length)} ${due.length < 11 ? 'أسئلة عادت' : 'سؤالًا عادت'}`} إليك اليوم لتثبّتها</small></div><i>←</i>
            </button>
          )}
          <ol className="jr-ladder">
            {[...SK.levels].reverse().map((l) => {
              const s = l.n < st.lv ? 'done' : l.n === st.lv ? 'cur' : 'lock'
              return (
                <li key={l.n} className={s}>
                  <button type="button" disabled={s === 'lock' || blocked} onClick={() => go({ k: 'lesson', n: l.n })}>
                    <span className="jr-node">{s === 'done' ? '✓' : s === 'lock' ? '🔒' : l.icon}</span>
                    <span className="jr-lt"><b>الدرجة {N(l.n)}: {l.title}</b><small>{s === 'cur' ? (st.tp?.[l.n] ? taskState(l.n, writings, st)?.label : st.best[l.n] ? `أفضل تدريب: ${pctTxt(st.best[l.n])}` : 'أنت هنا ✨') : s === 'done' ? 'أتقنتها 🏅' : l.goal}</small></span>
                  </button>
                </li>
              )
            })}
          </ol>
        </>
      )}
    </div>
  )
}

/* ===== 📘 الدرس: الاستراتيجيّة + نموذج محلول بتفكير بصوت عالٍ ===== */
function Lesson({ L, st, writings, blocked, onBack, onPlay, onWrite }: { L: JLevel; st: JSkillState; writings: JWr[]; blocked: boolean; onBack: () => void; onPlay: (m: Mode) => void; onWrite?: (n: number) => void }) {
  const [k, setK] = useState(0)
  const best = st.best[L.n] ?? 0, cur = L.n === st.lv
  const tk = taskState(L.n, writings, st), tp = !!st.tp?.[L.n]
  const testOpen = cur && best >= JPRACT_PASS && !tp
  const step = SKID === 'w' ? STEPS[L.n - 1] : null
  const m = L.model
  const text = m.ev && m.text.includes(m.ev) && k >= m.think.length ? m.text.split(m.ev) : null
  return (
    <div className="lt jr">
      <header className="sl-top">
        <button type="button" className="sl-x" onClick={onBack}>→ الخريطة</button>
        <div className="sl-brand"><b>{L.icon} الدرجة {N(L.n)}: {L.title}</b><small>{L.goal}</small></div>
      </header>
      <section className="jr-card">
        <h3>🪜 الاستراتيجيّة: هكذا أفكّر</h3>
        <ol className="jr-strat">{L.strat.map((s, i) => <li key={i}><i>{N(i + 1)}</i><span>{s}</span></li>)}</ol>
      </section>
      <section className="jr-card jr-model">
        <h3>🧠 شاهد كيف أحلّ</h3>
        <div className="jr-text">{text ? <>{text[0]}<mark>{m.ev}</mark>{text.slice(1).join(m.ev)}</> : m.text}</div>
        <p className="jr-q">❓ {m.q}</p>
        <ol className="jr-think">{m.think.slice(0, k).map((t, i) => <li key={i}>{t}</li>)}</ol>
        {k < m.think.length
          ? <button type="button" className="sl-go sm ghost" onClick={() => { S.key(); setK(k + 1) }}>{k === 0 ? 'كيف أفكّر؟ 🤔' : 'الخطوة التالية ←'}</button>
          : <div className="jr-ans">✔️ الجواب: <b>{m.a}</b></div>}
      </section>
      {step && <section className="jr-card"><h3>📄 نموذج كامل ملوّن</h3><Model s={step} /></section>}
      {tk && (
        <section className="jr-card jr-stages">
          <h3>🎯 طريقك لإتقان الدرجة</h3>
          <ol>
            <li className={best >= JPRACT_PASS || tp || !cur ? 'on' : ''}><i>١</i>تدريب {pctTxt(JPRACT_PASS)} فأكثر</li>
            <li className={tp || !cur ? 'on' : ''}><i>٢</i>اختبار الإتقان {N(9)} من {N(10)}</li>
            <li className={tk.pass ? 'on' : tk.pending ? 'wait' : ''}><i>٣</i>مهمّة كتابة تصحّحها معلّمتك ({N(7)} من {N(10)} فأكثر)</li>
          </ol>
          {tk.open && onWrite && !tk.pass && <button type="button" className="sl-go" disabled={blocked || tk.pending} onClick={() => onWrite(L.n)}>{tk.label}</button>}
          {(!tk.open || tk.pass) && <p className="jr-rule">{tk.label}</p>}
        </section>
      )}
      <section className="jr-card jr-go">
        <div className="jr-go-row">
          <button type="button" className="sl-go" disabled={blocked} onClick={() => onPlay('practice')}>✍️ تدرّب ({N(JPRACT)} أسئلة)</button>
          {cur && <button type="button" className={'sl-go' + (testOpen ? ' gold' : ' ghost')} disabled={!testOpen || blocked} onClick={() => onPlay('test')}>🏅 اختبار الإتقان ({N(JTEST)})</button>}
        </div>
        <p className="jr-rule">{!cur ? 'أتقنت هذه الدرجة 🏅 تدرّب عليها متى شئت للمراجعة.'
          : tp ? 'اجتزت اختبار الإتقان ✔️ بقيت مهمّة الكتابة.'
          : testOpen ? `أحسنت! وصلت ${pctTxt(best)} في التدريب. الاختبار ${N(JTEST)} أسئلة، وتنتقل إذا أجبت ${N(9)} منها صحيحة.`
          : `يُفتح اختبار الإتقان حين تصل إلى ${pctTxt(JPRACT_PASS)} في التدريب${best ? ` (أفضل نتيجة لك: ${pctTxt(best)})` : ''}.`}</p>
      </section>
    </div>
  )
}

/* ===== ▶️ اللعب: تحديد مستوى / تدريب / اختبار / مراجعة ===== */
function Play({ mode, n, items, onQuit, onDone }: { mode: Mode; n: number; items: JItemId[]; onQuit: () => void; onDone: (r: JRes, items: JItemId[], given: Record<string, unknown>) => void }) {
  const [i, setI] = useState(0)
  const [given, setGiven] = useState<Record<string, unknown>>({})
  const [shown, setShown] = useState<null | { ok: boolean; right: string }>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [asked, setAsked] = useState<JItemId[]>(items)
  const onTime = useRef(() => {})
  const qLeft = useCountdown(TM.q?.read, i, () => onTime.current(), !shown && !busy)
  const place = mode === 'place', test = mode === 'test'
  const instant = REV.instant && !place && !test // في الاختبار وتحديد المستوى لا نكشف الصواب أثناء الحلّ
  const it = asked[i]
  const lvl = jFind(it.id) ? Number(/^j[a-z](\d+)/.exec(it.id)?.[1]) : 0
  const check = (val: unknown) => {
    if (shown) return
    const j = judgeJ(it.id, val)!; setGiven((g) => ({ ...g, [it.id]: val })); setShown(j)
    if (!instant) S.key(); else if (j.ok) S.ok(); else S.no()
  }
  onTime.current = () => check(it.t === 'odd' ? -1 : '')
  const submit = async (list: JItemId[], g: Record<string, unknown>) => {
    setBusy(true)
    try {
      const r = await call<JRes>({ action: 'journey', skill: SKID, kind: mode, level: n, dur: dur(), ans: list.map((y) => ({ id: y.id, given: g[y.id] ?? '' })) })
      if (r.up || r.passed) S.up()
      onDone(r, list, g)
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(false) }
  }
  const next = () => {
    const g = given
    // تحديد المستوى: نتوقّف عند أوّل درجة لم يُجب عن سؤاليها صحيحًا
    if (place && i % 2 === 1) {
      const a = asked[i - 1], b = asked[i]
      if (!(judgeJ(a.id, g[a.id])?.ok && judgeJ(b.id, g[b.id])?.ok)) { submit(asked.slice(0, i + 1), g); return }
    }
    if (i + 1 < asked.length) { setI(i + 1); setShown(null); return }
    submit(asked, g)
  }
  useEffect(() => { setAsked(items) }, [items])
  const title = place ? `🧭 تحديد المستوى · الدرجة ${N(lvl)}` : mode === 'review' ? '🔁 مراجعة أخطائي' : test ? `🏅 اختبار الإتقان · الدرجة ${N(n)}` : `✍️ تدريب · الدرجة ${N(n)}`
  const total = place ? asked.length : asked.length
  return (
    <div className="lt lt-play jr">
      <header className="sl-top">
        <button type="button" className="sl-x" onClick={onQuit}>✕</button>
        <div className="sl-prog"><i style={{ width: `${((i + (shown ? 1 : 0)) / total) * 100}%` }} /></div>
        <span className="sl-chip">{place ? title : `${N(i + 1)}/${N(total)}`}</span>
      </header>
      {!place && <p className="jr-mode">{title}</p>}
      <div className="sl-q" key={it.id}>
        {!shown && <QBar left={qLeft} total={TM.q?.read} />}
        <JQ it={it} disabled={!!shown} instant={instant} onAnswer={check} />
        {shown && (
          <div className={'sl-fb ' + (!instant ? 'neu' : shown.ok ? 'ok' : 'no')}>
            <b>{!instant ? '✓ سُجّلت إجابتك' : shown.ok ? 'ممتاز! 🌟' : given[it.id] === '' || given[it.id] === -1 ? '⏰ انتهى وقت السؤال' : 'انتبه 💡'}</b>
            {instant && !shown.ok && <span>الصواب: <strong>{shown.right}</strong>{it.t === 'read' && <em className="jr-hint">ارجع إلى النصّ وابحث عن الدليل.</em>}</span>}
            <button type="button" className="sl-go sm" disabled={busy} onClick={next}>{busy ? '…' : i + 1 < asked.length ? 'التالي ←' : 'النتيجة'}</button>
          </div>
        )}
        {err && <div className="sl-err">{err} <button type="button" onClick={() => submit(asked.slice(0, i + 1), given)}>أعد الإرسال</button></div>}
      </div>
    </div>
  )
}

/** سؤال: اختيار، ترتيب/دليل/فراغ (XQ)، إملاء (اسمع واختر/اكتب)، سؤال مفتوح، أو إعادة صياغة بالفصحى */
export function JQ({ it, disabled, instant, onAnswer }: { it: JItemId; disabled: boolean; instant: boolean; onAnswer: (v: unknown) => void }) {
  const [pick, setPick] = useState<string | null>(null)
  const [txt, setTxt] = useState('')
  const opts = useMemo(() => ('o' in it ? shuffle(it.o) : []), [it.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (it.t === 'odd' || it.t === 'order' || it.t === 'gap') return <XQ it={it as unknown as XItemId} disabled={disabled} onAnswer={onAnswer} />
  if (it.t === 'say') return <Question it={{ t: 'choose', say: it.say, o: it.o, ...(it.q ? { q: it.q } : {}) } as never} disabled={disabled} neutral={!instant} onAnswer={onAnswer} />
  if (it.t === 'dict') return <Question it={{ t: 'write', say: it.say, a: it.a } as never} disabled={disabled} neutral={!instant} onAnswer={onAnswer} />
  if (it.t === 'ext') {
    const words = it.s.split(/\s+/).map((w) => w.replace(/[.,،؛:!?؟«»"'()]/g, '')).filter(Boolean)
    return (
      <>
        <p className="jr-q">🔍 {it.q}</p>
        <div className="jr-ext">{words.map((w, k) => (
          <button type="button" key={k} disabled={disabled}
            className={pick === `${k}` ? (!instant ? 'sel' : NZ(w) && it.a.some((x) => NZ(x) === NZ(w)) ? 'ok' : 'no') : disabled && instant && it.a.some((x) => NZ(x) === NZ(w)) ? 'ok' : ''}
            onClick={() => { S.key(); setPick(`${k}`); onAnswer(w) }}>{w}</button>
        ))}</div>
      </>
    )
  }
  if (it.t === 'open' || it.t === 'rw') {
    const n = txt.trim() ? txt.trim().split(/\s+/).length : 0, min = it.t === 'open' ? it.min : 2
    const col = colloquial(txt)
    return (
      <>
        <p className="jr-q">{it.t === 'open' ? '✍️' : '🗣️'} {it.q}</p>
        <textarea className="jr-open" dir="rtl" rows={it.t === 'open' ? 3 : 2} spellCheck={false} disabled={disabled} value={txt} placeholder={it.t === 'open' ? 'اكتب إجابتك بجملة كاملة بالفصحى…' : 'اكتب الجملة بالفصحى…'} onChange={(e) => setTxt(e.target.value)} />
        {!disabled && col.length > 0 && <div className="lt-colloq"><b>🗣️ اكتب هذه الكلمات بالفصحى:</b>{col.map((c) => <span key={c.w}><s>{c.w}</s> ← {c.fix}</span>)}</div>}
        {!disabled && <button type="button" className="sl-go sm" disabled={n < min || col.length > 0} onClick={() => { S.key(); onAnswer(txt.trim()) }}>{n < min ? `اكتب ${N(min)} كلمات على الأقلّ` : 'أرسل الإجابة'}</button>}
      </>
    )
  }
  return (
    <>
      {it.t === 'read' && <div className="jr-text">{it.s}</div>}
      <p className="jr-q">❓ {it.q}</p>
      <div className="lt-opts col">{opts.map((o) => (
        <button type="button" key={o} disabled={disabled}
          className={!instant ? (pick === o ? 'sel' : '') : pick === o ? (o === it.o[0] ? 'ok' : 'no') : disabled && o === it.o[0] ? 'ok' : ''}
          onClick={() => { S.key(); setPick(o); onAnswer(o) }}>{o}</button>
      ))}</div>
    </>
  )
}

/* ===== 🏁 النتيجة ===== */
function Result({ r, items, given, onMap, onLesson, onTest, onWrite }: { r: JRes; items: JItemId[]; given: Record<string, unknown>; onWrite?: (n: number) => void; onMap: () => void; onLesson: (n: number) => void; onTest: (n: number) => void }) {
  const wrong = r.hidden ? [] : items.filter((it) => r.res.find((x) => x.id === it.id && !x.ok))
  const L = SK.levels[Math.min(r.lv, SK.levels.length) - 1]
  let big = '💪', head = '', sub = ''
  if (r.kind === 'place') { big = '🧭'; head = r.lv > SK.levels.length ? 'رائع! أتقنت كلّ الدرجات' : `ستبدأ من الدرجة ${N(r.lv)}: ${L.title}`; sub = `هذه درجتك الحقيقيّة. سنبني منها خطوة خطوة حتّى تصبح ${SKID === 'w' ? 'كاتبًا' : 'قارئًا'} ماهرًا.` }
  else if (r.kind === 'test') { big = r.passed ? '🎉' : '📚'; head = r.passed ? (r.lv > SK.levels.length ? 'أتممت كلّ الدرجات! 🏆' : `ارتقيت إلى الدرجة ${N(r.lv)}!`) : 'لم تصل إلى الإتقان بعد'; sub = r.passed ? 'أتقنت هذه المهارة بجدارة.' : `تحتاج ${N(9)} من ${N(10)}. ارجع إلى الدرس، وتدرّب حتّى تصل ${pctTxt(JPRACT_PASS)} ثمّ أعد الاختبار.` }
  else if (r.kind === 'practice') { big = r.passed ? '🎯' : '💪'; head = r.passed ? 'أحسنت! أنت جاهز لاختبار الإتقان' : 'تدرّب مرّة أخرى'; sub = r.passed ? `وصلت إلى ${pctTxt(JPRACT_PASS)} فأكثر.` : `هدفك ${pctTxt(JPRACT_PASS)} لتفتح اختبار الإتقان. راجع الاستراتيجيّة وحاول من جديد.` }
  else { big = r.passed ? '🌟' : '🔁'; head = r.passed ? 'ثبّتّ أخطاءك السابقة' : 'سنعود إليها غدًا'; sub = 'الأسئلة الصحيحة تعود بعد مدّة أطول حتّى تثبت، والخاطئة تعود غدًا.' }
  if (r.kind === 'test' && r.passed && r.tp) { big = '🎉'; head = 'اجتزت اختبار الإتقان!'; sub = `بقيت الخطوة الأخيرة: اكتب مهمّة الدرجة، وحين تصحّحها معلّمتك بعلامة ${N(7)} من ${N(10)} فأكثر تنتقل إلى الدرجة التالية.` }
  return (
    <div className="lt jr">
      <div className={'sl-card jr-res' + (r.up ? ' party' : '')}>
        {r.up && <div className="jr-conf" aria-hidden>{Array.from({ length: 18 }, (_, k) => <i key={k} style={{ ['--k' as string]: k }} />)}</div>}
        <div className="sl-big">{big}</div>
        <h2>{head}</h2>
        {!r.hidden && r.pct != null && r.kind !== 'place' && <p className="sl-score">{N(r.correct)} من {N(r.total)} <span className="jr-pct">{pctTxt(r.pct)}</span></p>}
        <p className="sl-tip">{sub}</p>
        {wrong.length > 0 && r.kind !== 'place' && REV.instant && (
          <details className="jr-wrong"><summary>راجع أخطاءك ({N(wrong.length)})</summary>
            {wrong.map((it) => <div key={it.id}><small>{'q' in it ? it.q : ''}</small><b>✔️ {judgeJ(it.id, given[it.id])?.right}</b></div>)}
          </details>
        )}
        <div className="sl-btns">
          {r.kind === 'practice' && r.passed && r.n === r.lv && <button type="button" className="sl-go gold" onClick={() => onTest(r.n)}>🏅 ادخل اختبار الإتقان</button>}
          {r.kind === 'practice' && !r.passed && <button type="button" className="sl-go" onClick={() => onLesson(r.n)}>راجع الدرس وتدرّب</button>}
          {r.tp && onWrite && <button type="button" className="sl-go gold" onClick={() => onWrite(r.n)}>✍️ اكتب مهمّة الدرجة الآن</button>}
          {(r.kind === 'place' || (r.kind === 'test' && !r.tp)) && r.lv <= SK.levels.length && <button type="button" className="sl-go" onClick={() => onLesson(r.lv)}>ابدأ الدرجة {N(r.lv)} ←</button>}
          <button type="button" className="sl-go ghost" onClick={onMap}>الخريطة</button>
        </div>
      </div>
    </div>
  )
}
