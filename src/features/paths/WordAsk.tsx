/** كلمة يضغطها في جملة (tap)، وكلمة يكملها: يكتبها أو يختارها أو يسمعها، ثم يضع آخرها (word). ومعه المثال المحلول وتلميح طريقة الإجابة.
 *  مشترك بين شاشة الطالب وشاشة الطاقم (نفس الملف في المستودعين). */
import { useEffect, useMemo, useState } from 'react'
import { bank, player } from './readText'
import { Tx, Venn } from './item'
import { MathFig } from './MathAsk'
import { hush, speak, whenVoice } from './speech'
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
export const wordReady = (q: PItem, v: unknown) => { if (q.kind === 'tap') return v !== undefined && v !== null; const x = (v ?? {}) as W, m = q.m!.word!; return !!(m.base ?? x.t)?.trim() && (!m.ops.length || x.e !== undefined) }
/** كيف يجيب عن هذا النوع: سطر واحد فوق مكان الجواب */
export function toolHint(q: PItem): string {
  const m = q.m?.word
  if (m) return m.say ? '' : m.bank ? (m.ops.length ? '' : 'اضغط الكلمة فتدخل في الجملة. ثم اضغط «تأكيد».') : 'اضغط الزر الذي تراه صحيحًا، وانظر كيف تصير الكلمة. ثم اضغط «تأكيد».'
  return { choice: 'اضغط على الجواب الصحيح، ثم اضغط «تأكيد».', tf: 'اضغط «صح» أو «خطأ»، ثم اضغط «تأكيد».', tap: 'اضغط على الكلمة نفسها في الجملة، ثم اضغط «تأكيد».', sort: 'اضغط بطاقة من الأسفل، ثم اضغط الخانة التي تناسبها. كرّر حتى تنتهي البطاقات.', order: 'اضغط الذي يأتي أولًا، ثم الذي بعده. إذا أخطأت فاضغط عليه في الأعلى ليرجع.', text: 'اضغط داخل المربع، واكتب جوابك. ثم اضغط «تأكيد».', num: 'اضغط داخل المربع، واكتب العدد. ثم اضغط «تأكيد».', fill: 'اضغط الخانة الفارغة، واكتب العدد. ثم انتقل إلى الخانة التي بعدها.', col: 'ابدأ من الآحاد. اضغط الخانة، واكتب رقمًا واحدًا فيها.', shade: 'اضغط الجزء لتلوّنه، واضغط عليه مرة ثانية لتمحو اللون.', line: 'اضغط على العلامة الصحيحة فوق الخط، ثم اضغط «تأكيد».', place: 'اضغط بطاقة من الأسفل، ثم اضغط مكانها في الشكل.' }[q.kind] ?? ''
}

export function WordView({ q, v, set, off, sol }: { q: PItem; v: unknown; set: (v: unknown) => void; off: boolean; sol?: unknown }) {
  if (q.kind === 'tap') return <div className="wa-s" dir={/[a-z]/i.test(q.m!.tap![0]) ? 'ltr' : 'rtl'}>{q.m!.tap!.map((w, i) => <button key={i} type="button" disabled={off} aria-pressed={v === i} className={off ? (i === sol ? 'ok' : i === v ? 'no' : '') : v === i ? 'on' : ''} onClick={() => set(i)}>{w}</button>)}</div>
  return <WordBox q={q} v={v} set={set} off={off} sol={sol} />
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
