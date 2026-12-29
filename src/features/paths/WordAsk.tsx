/** كلمة يضغطها في جملة (tap)، وكلمة يكملها: يكتبها أو يختارها أو يسمعها، ثم يضع آخرها (word). ومعه المثال المحلول وتلميح طريقة الإجابة.
 *  مشترك بين شاشة الطالب وشاشة الطاقم (نفس الملف في المستودعين). */
import { useEffect, useMemo, useState } from 'react'
import { bank, player, voices } from './readText'
import { Tx, Venn } from './item'
import { MathFig } from './MathAsk'
import { hush, speak, whenVoice } from './speech'
import { stepsHint } from './StepAsk'
import type { MFig } from './MathAsk'
import type { PItem, Region } from './item'

/** السؤال، خطواته، جوابه، ورسمه إن وُجد: v الحل عليه */
export type HowTo = [string, string[], string, { m?: MFig; kind?: string; v?: unknown; venn?: { names: string[]; at?: Record<string, Region>; sol?: Record<string, Region>; on?: Region[] } }?]
/** اتجاه السطر: إنجليزي إن بدأ بحرف لاتيني. والأعداد والكسور وحدها من اليمين، مثل السؤال */
export const dirOf = (t: string) => /^[^\u0621-\u064A]*[a-z]/i.test(t) ? 'ltr' : 'rtl'
export const HowPic = ({ h, done }: { h: HowTo; done: boolean }) => { const p = h[3]; return p?.venn ? <div className="wa-vn"><Venn names={p.venn.names} at={{ ...p.venn.at, ...(done ? p.venn.sol : {}) }} cls={Object.fromEntries((done ? p.venn.on ?? [] : []).map((r) => [r, 'on']))} /></div> : p?.m ? <MathFig m={p.m} kind={p.kind} v={done ? p.v : undefined} off /> : null }
export interface Help { body: string; ex: string[]; how: HowTo | null }
const N = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])
interface W { t?: string; e?: string }
export const WORD = ['tap', 'word', 'mark', 'chain']
const nums = (v: unknown) => (Array.isArray(v) ? v : []) as (number | null | undefined)[]
export const wordReady = (q: PItem, v: unknown) => { if (q.kind === 'mark') { const m = q.m!.mark!, l = nums(v); return m.set ? l.length === m.n : m.g.every((_, i) => typeof l[i] === 'number') } if (q.kind === 'chain') return q.m!.chain!.s.every((_, i) => typeof nums(v)[i] === 'number'); if (q.kind === 'tap') return v !== undefined && v !== null; const x = (v ?? {}) as W, m = q.m!.word!; return !!(m.base ?? x.t)?.trim() && (!m.ops.length || x.e !== undefined) }
/** كيف يجيب عن هذا النوع: سطر واحد فوق مكان الجواب */
export function toolHint(q: PItem): string {
  const m = q.m?.word, k = q.m?.mark
  if (k) return k.g.length > 1 ? `اضغط على «${k.g[0]}» في النص، ثم على «${k.g[1]}». لكل واحد لون.` : k.set ? `اضغط على كل ما هو مطلوب، وعدده ${N(k.n!)}. اضغط مرة ثانية لتلغي اختيارك.` : k.big ? 'اضغط على السطر المطلوب، ثم اضغط «تأكيد».' : 'اضغط على الكلمة المطلوبة في النص نفسه، ثم اضغط «تأكيد».'
  if (q.kind === 'steps') return stepsHint(q)
  if (q.kind === 'chain') return 'اختر في الخطوة الأولى، فتظهر لك الخطوة التي بعدها.'
  if (q.kind === 'text' && q.kb) return 'اكتب بلوحة الحروف التي في الأسفل. ثم اضغط «تأكيد».'
  if (m) return m.say ? '' : m.bank ? (m.ops.length ? '' : 'اضغط الكلمة فتدخل في الجملة. ثم اضغط «تأكيد».') : 'اضغط الزر الذي تراه صحيحًا، وانظر كيف تصير الكلمة. ثم اضغط «تأكيد».'
  return { choice: 'اضغط على الجواب الصحيح، ثم اضغط «تأكيد».', tf: 'اضغط «صح» أو «خطأ»، ثم اضغط «تأكيد».', tap: 'اضغط على الكلمة نفسها في الجملة، ثم اضغط «تأكيد».', sort: 'اضغط بطاقة من الأسفل، ثم اضغط الخانة التي تناسبها. كرّر حتى تنتهي البطاقات.', order: 'اضغط الذي يأتي أولًا، ثم الذي بعده. إذا أخطأت فاضغط عليه في الأعلى ليرجع.', text: 'اضغط داخل المربع، واكتب جوابك. ثم اضغط «تأكيد».', num: 'اضغط داخل المربع، واكتب العدد. ثم اضغط «تأكيد».', fill: 'اضغط الخانة الفارغة، واكتب العدد. ثم انتقل إلى الخانة التي بعدها.', col: 'ابدأ من الآحاد. اضغط الخانة، واكتب رقمًا واحدًا فيها.', shade: 'اضغط الجزء لتلوّنه، واضغط عليه مرة ثانية لتمحو اللون.', line: 'اضغط على العلامة الصحيحة فوق الخط، ثم اضغط «تأكيد».', place: 'اضغط بطاقة من الأسفل، ثم اضغط مكانها في الشكل.' }[q.kind] ?? ''
}

export function WordView({ q, v, set, off, sol }: { q: PItem; v: unknown; set: (v: unknown) => void; off: boolean; sol?: unknown }) {
  if (q.kind === 'tap') return <div className="wa-s" dir={/[a-z]/i.test(q.m!.tap![0]) ? 'ltr' : 'rtl'}>{q.m!.tap!.map((w, i) => <button key={i} type="button" disabled={off} aria-pressed={v === i} className={off ? (i === sol ? 'ok' : i === v ? 'no' : '') : v === i ? 'on' : ''} onClick={() => set(i)}>{w}</button>)}</div>
  if (q.kind === 'mark') return <Marks q={q} v={v} set={set} off={off} sol={sol} />
  if (q.kind === 'chain') return <Chain q={q} v={v} set={set} off={off} sol={sol} />
  return <WordBox q={q} v={v} set={set} off={off} sol={sol} />
}
type VP = { q: PItem; v: unknown; set: (v: unknown) => void; off: boolean; sol?: unknown }
/** الأجوبة المقبولة كلها. وحين يصيب يعود جوابه نفسه بلا قائمة */
const alts = (sol: unknown, v: unknown): number[][] => Array.isArray(sol) && Array.isArray(sol[0]) ? sol as number[][] : [nums(sol ?? v) as number[]]
/** الجواب مكتوبًا، للطاقم */
export const solWords = (q: PItem, sol: unknown) => { const a = alts(sol, []), m = q.m?.mark, c = q.m?.chain; return m ? [...new Set((m.set || m.g.length > 1 ? a : [a.flat()]).map((x) => x.map((i) => m.t[i]).join(m.g.length > 1 ? ' ← ' : '، ')))].join('، أو ') : c ? c.s.map(([t, O], k) => `${t}: ${O[a[0][k]]}`).join('، ') : '' }
/** يعلّم في النص نفسه: كلمة، أو كلمتين بلونين، أو أجزاء */
function Marks({ q, v, set, off, sol }: VP) {
  const m = q.m!.mark!, l = nums(v), two = m.g.length > 1, [cur, setCur] = useState(0), A = off ? alts(sol, v) : []
  const tap = (i: number) => {
    if (m.set) return set(l.includes(i) ? l.filter((x) => x !== i) : l.length < m.n! ? [...l, i] : [...l.slice(1), i])
    if (!two) return set([i])
    const n = m.g.map((_, k) => (l[k] === i ? null : l[k] ?? null)); if (l[cur] !== i) { n[cur] = i; const e = n.findIndex((x) => x === null); if (e >= 0) setCur(e) } set(n)
  }
  const cls = (i: number) => { const at = m.set ? (l.includes(i) ? 0 : -1) : l.indexOf(i); if (!off) return at < 0 ? '' : `on c${at}`; const g = m.set ? (A.some((a) => a.includes(i)) ? 0 : -1) : m.g.findIndex((_, k) => A.some((a) => a[k] === i)); return g >= 0 ? `ok c${g}` : at >= 0 ? 'no' : '' }
  return <div className="wa-m" dir={dirOf(m.t[0])}>
    {two && <div className="wa-mg" role="group" aria-label="اختر اللون">{m.g.map((g, k) => <button key={g} type="button" disabled={off} aria-pressed={!off && cur === k} className={`c${k}`} onClick={() => setCur(k)}><i aria-hidden="true" />{g}</button>)}</div>}
    <p className={m.big ? 'big' : ''}>{m.t.map((w, i) => <span key={i}><button type="button" disabled={off} aria-pressed={!off && l.includes(i)} className={cls(i)} onClick={() => tap(i)}>{w}</button> </span>)}</p>
    {m.set && !off && <small aria-live="polite">علّمت {N(l.length)} من {N(m.n!)}</small>}
  </div>
}
/** خطوات بالأزرار: كل خطوة تفتح التي بعدها. والمنتهية تُضغط لتغييرها */
function Chain({ q, v, set, off, sol }: VP) {
  const m = q.m!.chain!, l = nums(v), [re, setRe] = useState(-1), first = m.s.findIndex((_, i) => typeof l[i] !== 'number'), cur = re >= 0 ? re : first
  const best = off ? alts(sol, v).slice().sort((a, b) => b.filter((x, i) => x === l[i]).length - a.filter((x, i) => x === l[i]).length)[0] : []
  const put = (k: number, o: number) => { const n = m.s.map((_, i) => (i === k ? o : l[i] ?? null)); setRe(-1); set(n) }
  return <div className="wa-c" dir="rtl">
    <ol>{m.s.map(([t, O], k) => {
      const mine = l[k], done = typeof mine === 'number'
      if (!off && !done && k !== cur) return first >= 0 && k > first && re < 0 ? null : <li key={k} className="w"><b>{t}</b></li>
      if (off) { const ok = mine === best[k]; return <li key={k} className={ok ? 'ok' : 'no'}><b>{t}</b><span>{!ok && done && <del><bdi>{O[mine as number]}</bdi></del>}<em><bdi>{O[best[k]]}</bdi></em></span></li> }
      return k === cur ? <li key={k} className="cur"><b>{t}</b><div>{O.map((o, i) => <button key={o} type="button" aria-pressed={mine === i} onClick={() => put(k, i)}><bdi>{o}</bdi></button>)}</div></li>
        : <li key={k}><b>{t}</b><button type="button" className="got" aria-label={`غيّر ${t}`} onClick={() => setRe(k)}><bdi>{O[mine as number]}</bdi><small>تغيير</small></button></li>
    })}</ol>
    {m.view && (off || first < 0) && <div className="wa-ad"><small>{off ? 'بعد التركيب:' : 'هذا ما ركّبته. اقرأه قبل أن تؤكّد:'}</small>{m.s.map(([t, O], k) => <p key={t} className={/عنوان/.test(t) ? 'h' : ''}><bdi>{O[off ? best[k] : l[k] as number]}</bdi></p>)}</div>}
  </div>
}
/** صوت مسجّل: كلمة أو جملة. يسمعه كما يشاء */
export function Ear({ t }: { t: string }) {
  const P = useMemo(() => player(), []), [f, setF] = useState<(() => void) | null>(null), [err, setErr] = useState(false)
  useEffect(() => { let on = true; setF(null); setErr(false); const ok = (g: () => void) => { if (on) setF(() => g) }
    bank([t], P).then(async (b) => { if (b.has(t)) return ok(() => b.say(t)); const y = await voices(t, false); if (y) ok(() => P.all(y, 0.85, () => {})); else if (on) setErr(true) }).catch(() => on && setErr(true)); return () => { on = false; P.stop() } }, [t, P])
  return <button type="button" className="wa-ear wa-er" disabled={!f} onClick={() => f?.()}><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>{err ? 'الصوت لا يعمل الآن' : f ? 'اسمع' : 'لحظة…'}</button>
}
/** بعد الخطأ: الفقرة التي فيها الجواب من نص الدرس، ومكانه ملوّن. وإن لم يُذكر في الشرح كلام من النص فلا يظهر شيء */
export function Where({ text, hints }: { text?: string; hints: (string | undefined)[] }) {
  if (!text) return null
  const bare = (t: string) => t.replace(/[\u064B-\u0652\u0670]/g, ''), map: number[] = []; let b = ''
  for (let i = 0; i < text.length; i++) if (bare(text[i])) { b += text[i]; map.push(i) }
  const say = hints.flatMap((h) => [...(h ?? '').matchAll(/«([^«»]{4,})»/g)].map((x) => bare(x[1]).replace(/[.…،]+$/, '').trim())).filter((x) => x.includes(' ')).sort((x, y) => y.length - x.length)
  for (const x of say) { const at = b.indexOf(x); if (at < 0) continue
    const s = map[at], e = map[at + x.length - 1] + 1, p = text.lastIndexOf('\n', s) + 1, z = text.indexOf('\n', e), end = z < 0 ? text.length : z
    return <div className="wa-w" dir={dirOf(x)}><small>انظر إلى النص:</small><p>{text.slice(p, s)}<mark>{text.slice(s, e)}</mark>{text.slice(e, end)}</p></div> }
  return null
}
function WordBox({ q, v, set, off, sol }: { q: PItem; v: unknown; set: (v: unknown) => void; off: boolean; sol?: unknown }) {
  const m = q.m!.word!, x = (off && sol ? sol : v ?? {}) as W, t = m.base ?? x.t ?? '', P = useMemo(() => player(), []), [B, setB] = useState<{ say: (t: string) => void } | null>(null), [err, setErr] = useState(false)
  useEffect(() => { if (!m.say) return; let on = true; bank([m.say], P).then((b) => on && setB(b)).catch(() => on && setErr(true)); return () => { on = false; P.stop() } }, [m.say, P])
  const up = (y: W) => set({ ...(v ?? {}) as W, ...(m.base ? { t: m.base } : {}), ...y }), steps = (m.say ? 1 : 0) + (m.base ? 0 : 1) + (m.ops.length ? 1 : 0); let n = 0
  const lead = (s: string) => steps > 1 && !off ? <p className="wa-n"><i>{N(++n)}</i>{s}</p> : null
  return <div className="wa" dir="rtl">
    {m.say && <>{lead('اضغط السمّاعة واسمع. يمكنك أن تعيدها.')}<button type="button" className="wa-ear" disabled={!B} onClick={() => B?.say(m.say!)}><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>{err ? 'الصوت لا يعمل الآن' : B ? 'اسمع' : 'لحظة…'}</button></>}
    {!off && !m.base && (m.bank ? <>{lead('اضغط الكلمة المناسبة.')}<div className="wa-b">{m.bank.map((w) => <button key={w} type="button" aria-pressed={x.t === w} onClick={() => up({ t: w })}>{w}</button>)}</div></>
      : <>{lead('اكتب الكلمة هنا، بلا حركات.')}<input className="sk-num wa-i" value={x.t ?? ''} onChange={(e) => up({ t: e.target.value.slice(0, 24) })} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} aria-label="اكتب الكلمة" placeholder="اكتب الكلمة" /></>)}
    {!off && m.ops.length > 0 && <>{lead('اضغط آخر الكلمة.')}<div className="wa-o">{m.ops.map(([e, l]) => <button key={l} type="button" aria-pressed={x.e === e} onClick={() => up({ e })}><b aria-hidden="true">{e ? (/^[\u064B-\u0652]/.test(e) ? (t.match(/[^\u064B-\u0652]\u0651?$/)?.[0] ?? 'ب') + e : e) : '—'}</b><small>{l}</small></button>)}</div></>}
    <p className={'wa-l' + (off ? ' ok' : '')} dir={dirOf(m.pre + m.post)}>{!off && steps > 1 && <small>هكذا صارت:</small>}<span>{m.pre} <b>{t ? t + (x.e ?? '') : '……'}</b>{/^[.،]/.test(m.post) ? '' : ' '}{m.post}</span></p>
  </div>
}

/** يسمع الكلمة الإنجليزية بصوت الجهاز. إن لم يكن على الجهاز صوت فلا يظهر الزر */
export function Hear({ t }: { t?: string }) {
  const [ok, setOk] = useState(false)
  useEffect(() => { if (!t) return; const off = whenVoice(setOk); return () => { off(); hush() } }, [t])
  return t && ok ? <button type="button" className="wa-ear sm" onClick={() => speak([t], 0.8)}><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>اسمع</button> : null
}

/** معنى السؤال الإنجليزي بالعربية: زر في التدريب، وللثالث ظاهر دائمًا */
export function Arq({ t, open }: { t?: string; open?: boolean }) {
  const [on, setOn] = useState(!!open)
  if (!t) return null
  return on ? <p className="wa-ar" dir="rtl">{t.split('\n').map((x) => <span key={x}><Tx t={x} /></span>)}</p> : <button type="button" className="wa-arb" onClick={() => setOn(true)}>ماذا يعني السؤال بالعربية؟</button>
}
/** مثال محلول قبل أول سؤال على الفكرة: خطوة بعد خطوة، ثم «دوري الآن» */
export function Demo({ how, onGo, tap }: { how: HowTo; onGo: () => void; tap?: () => void }) {
  const [n, setN] = useState(0), all = n >= how[1].length
  return <div className="wa-d"><b className="pa-twin">شاهد كيف نحلّه، خطوة خطوة</b><h1 className="sk-q" dir={dirOf(how[0])}><Tx t={how[0]} /></h1>
    <HowPic h={how} done={all} />
    <ol>{how[1].slice(0, n).map((s, i) => <li key={i}><i>{N(i + 1)}</i><span dir="rtl"><Tx t={s} /></span></li>)}</ol>
    {all && <p className="wa-a">الجواب: <b dir={dirOf(how[2])}><Tx t={how[2]} /></b></p>}
    <div className="pa-row">{all ? <><button type="button" className="pa-btn" onClick={onGo}>فهمت، دوري الآن</button><button type="button" className="pa-btn g" onClick={() => { tap?.(); setN(0) }}>أعد المثال</button></> : <button type="button" className="pa-btn" onClick={() => { tap?.(); setN(n + 1) }}>{n ? 'الخطوة التالية' : 'أرني الخطوة الأولى'}</button>}</div></div>
}
/** الخطوات بجانب السؤال: مفتوحة في أول سؤال على الفكرة وبعد الغلط، ومطويّة بعد ذلك */
export function Steps({ h, open }: { h: Help; open?: boolean }) {
  return <details className="wa-h" open={open}><summary>لا أعرف كيف أبدأ</summary>{h.how ? <><p className="wa-q">مثال:</p><p className="wa-q" dir={dirOf(h.how[0])}><Tx t={h.how[0]} /></p><HowPic h={h.how} done /><ol>{h.how[1].map((s, i) => <li key={i} dir="rtl"><Tx t={s} /></li>)}</ol><p>الجواب: <b dir={dirOf(h.how[2])}><Tx t={h.how[2]} /></b></p></> : <><p><Tx t={h.body} /></p><ul>{h.ex.map((x) => <li key={x}><bdi><Tx t={x} /></bdi></li>)}</ul></>}</details>
}
