/** درس من برنامج القراءة: يتعلّم ← يسمع ويختار ← يركّب ← يكتب ← يقرأ بصوته. شاشة واحدة لكل مطلوب، وما يخطئ فيه يعود إليه حتى يصيب. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { bank, player, voices, toTop } from './readText'
import type { Read, Voices } from './readText'
import { HK, hearOne, openHaraka } from './harakaEar'
import type { Said } from './harakaEar'
import { ReadJob } from './SpeedRead'
import './readprog.css'

export interface RLesson { id: string; stage: number; kind: 'sound' | 'syl' | 'word' | 'sent' | 'para'; title: string; tip?: string; noread?: boolean; letters?: { l: string; w: string; e: string }[]; units?: string[]; mix?: string[][]; parts?: Record<string, string[]>; sents?: string[]; text?: string; qs?: [string, string, string, string][]; say?: string }
export interface Done { pct: number; weak: string[]; read: 'ok' | 'weak' | 'none'; sent: boolean }
export interface PlayApi { /** يحفظ النتيجة ويقول هل أتقن */ done: (d: Done) => Promise<boolean>; /** يرسل التسجيل إلى المعلمة */ send: (b: Blob, secs: number, r?: Read) => Promise<void>; log?: (m: string) => void; ok?: () => void; no?: () => void; win?: () => void }
type Step = 'learn' | 'pick' | 'start' | 'build' | 'trace' | 'voice' | 'dict' | 'read' | 'text' | 'qs' | 'say' | 'end'
const mixUp = <T,>(a: T[]) => a.map((x) => ({ x, r: Math.random() })).sort((p, q) => p.r - q.r).map((y) => y.x)
export const STAGES: Record<'ar' | 'en', string[]> = {
  ar: ['أصوات الحروف', 'المدود والمقاطع', 'كلماتي الأولى', 'الشدّة واللام والتاء', 'الجمل', 'فقرات قصيرة', 'الطلاقة', 'القراءة الإبداعية'],
  en: ['أصوات الحروف', 'دمج الأصوات', 'حرفان وصوت واحد', 'الأصوات الطويلة', 'الجمل', 'فقرات قصيرة', 'الطلاقة', 'القراءة الإبداعية'],
}
const bit = (t: string) => t.replace('*', ''), num = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])
/** قطع الكلمة: الحرف مع حركته في العربية، وأصوات الكلمة في الإنجليزية */
const cutUp = (w: string, l: RLesson, en: boolean) => en ? l.parts?.[w] ?? [...w] : w.match(/[\u0621-\u064A][\u064B-\u0652]*/g) ?? [w]
const plain = (w: string) => w.replace(/\u0652$/, '')

const HINT = 'كلمة لا تعرفها؟ اضغط عليها لتسمعها.'
/** إطار صفحة الطالب الجديد: رأسه، ونهاية الدرس. at: أرقام كلمات النص التي طلبها أو أخطأ فيها */
export interface Frame { head: (at: number | undefined, n: number | undefined, back: () => void) => ReactNode; end?: (x: { ok: boolean; weak: string[]; at: number[]; steps: number }) => ReactNode; /** زر نهاية اختبار البداية */ start?: string }
export function ReadPlay({ l, gate, api, note, onExit, frame }: { l: RLesson; gate: boolean; api: PlayApi; note?: string | null; onExit: () => void; frame?: Frame }) {
  const en = l.id[0] === 'e', P = useMemo(() => player(), [])
  const [B, setB] = useState<Awaited<ReturnType<typeof bank>> | null>(null), [err, setErr] = useState('')
  const all = useMemo(() => [...(l.units ?? []), ...(l.mix ?? []).flat(), ...(l.letters ?? []).map((x) => x.w), ...(en ? (l.units ?? []).flatMap((w) => cutUp(w, l, true)).map((x) => `/${x}/`) : (l.units ?? []).flatMap((w) => cutUp(w, l, false))), ...(l.letters ?? []).map((x) => `/${x.l}/`)], [l, en])
  useEffect(() => { let on = true; bank(all, P).then((b) => { if (on) setB(b) }).catch(() => { if (on) setErr('تعذّر تنزيل الأصوات. تأكد من الإنترنت وحاول مرة أخرى.') }); return () => { on = false; P.stop() } }, [all, P])
  const units = useMemo(() => (l.units ?? []).filter((u) => !B || B.has(u) || B.has(`/${u}/`)), [l, B])
  const steps = useMemo<Step[]>(() => l.kind === 'sound' ? ['learn', 'pick', 'start', ...(en ? [] : ['voice' as const]), 'trace'] : l.kind === 'syl' ? ['learn', 'pick', ...(l.id === 'a1.8' ? [] : ['build' as const])] : l.kind === 'word' ? ['learn', 'pick', 'build', ...((en || l.stage >= 3) && !l.noread ? ['read' as const] : []), ...(en || l.stage >= 3 ? ['dict' as const] : [])] : l.kind === 'sent' ? ['learn', 'build', 'read'] : ['text', 'qs', ...(l.say ? ['say' as const] : [])], [l, en])
  const [at, setAt] = useState(0), S = useRef({ right: 0, total: 0, weak: new Set<string>(), at: [] as number[], read: 'none' as Done['read'], sent: false }), [res, setRes] = useState<boolean | null>(null), [busy, setBusy] = useState(false)
  const score = (ok: boolean, w: string) => { S.current.total++; if (ok) S.current.right++; else S.current.weak.add(w) }
  const finish = async () => { const s = S.current; setBusy(true); setErr(''); try { const ok = await api.done({ pct: s.total ? Math.round((s.right / s.total) * 100) : 100, weak: [...s.weak].map(plain), read: s.read, sent: s.sent }); setRes(ok); if (ok) api.win?.() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } }
  const next = () => { P.stop(); toTop(); if (at + 1 < steps.length) setAt(at + 1); else { setAt(steps.length); finish() } }
  const say = (t: string) => B?.say(B.has(t) ? t : `/${t}/`)
  const step = steps[at]
  const top = <header className="rp-top"><button type="button" onClick={onExit}>→ رجوع</button><span className="rp-dots" aria-label={`الخطوة ${at + 1} من ${steps.length}`}>{steps.map((s, i) => <i key={s} className={i < at ? 'on' : i === at ? 'now' : ''} />)}</span><b dir="auto">{l.title}</b></header>
  const wrap = (x: ReactNode) => <div className={frame ? 'rp neo' : 'rp'}>{frame ? frame.head(at, steps.length, onExit) : top}<main>{x}</main></div>
  if (at >= steps.length && res !== null && frame?.end) return <>{frame.end({ ok: res, weak: [...S.current.weak], at: S.current.at, steps: steps.length })}</>
  if (at >= steps.length) return wrap(res === null ? <div className="rp-c">{busy ? <p>لحظة…</p> : <><p className="rp-err">{err}</p><button type="button" className="rp-go" onClick={finish}>حاول مرة أخرى</button></>}</div> : <div className="rp-c rp-end"><h1>{res ? 'أحسنت!' : 'اقتربت كثيرًا'}</h1><p>{res ? <>أتقنت «<bdi>{l.title}</bdi>». سينفتح الدرس الذي بعده.</> : 'سنعيد هذا الدرس مرة أخرى حتى تتقنه.'}</p>
    {S.current.weak.size > 0 && <><p>كلمات أحتاج أن أسمعها أكثر:</p><div className="rp-chips" dir={en ? 'ltr' : 'rtl'}>{[...S.current.weak].slice(0, 8).map((w) => <button key={w} type="button" onClick={() => say(w)}>{w}</button>)}</div></>}<button type="button" className="rp-go" onClick={onExit}>إلى مهامي</button></div>)
  if (err) return wrap(<div className="rp-c"><p className="rp-err">{err}</p><button type="button" className="rp-go" onClick={onExit}>رجوع</button></div>)
  if (!B) return wrap(<div className="rp-c"><p>لحظة، نجهّز الأصوات…</p></div>)
  const send = async (b: Blob | null, secs: number, r: Read) => { S.current.read = r.why === 'done' || (r.why === 'user' && r.bad.length <= 2) ? 'ok' : 'weak'; S.current.at.push(...(r.help ?? []), ...r.bad.map((x) => x.i)); r.bad.forEach((x) => { const w = (l.text ?? l.sents?.join('\n') ?? '').split(/\s+/).filter(Boolean)[x.i]; if (w && l.kind === 'word') S.current.weak.add(w) }); if (gate && b) { await api.send(b, secs, r); S.current.sent = true } next() }
  const speed = { en, log: api.log, onWin: api.ok, onPlain: () => { S.current.read = 'none'; next() }, onSend: send, local: !gate, title: '' }
  return wrap(<>
    {note && at === 0 && <p className="rp-note"><b>ملاحظة معلمتك:</b> {note}</p>}
    {step === 'learn' && l.kind === 'sound' && <Letters l={l} en={en} say={say} onDone={next} />}
    {step === 'learn' && (l.kind === 'syl' || l.kind === 'word') && <Cards l={l} units={units} en={en} say={say} has={B.has} onDone={next} />}
    {step === 'learn' && l.kind === 'sent' && <Sents l={l} en={en} onDone={next} log={api.log} />}
    {step === 'pick' && <Pick key="p" title={l.kind === 'sound' && en ? 'اسمع الصوت، واختر حرفه' : 'اسمع، ثم اختر ما سمعته'} items={picks(l, units)} en={en} say={say} score={score} api={api} onDone={next} />}
    {step === 'start' && <Pick key="s" title="بأي حرف تبدأ الكلمة؟" items={(l.letters ?? []).map((x) => ({ t: x.w, a: x.l, o: mixUp(l.letters!.map((y) => y.l)), e: x.e }))} en={en} say={say} score={score} api={api} onDone={next} />}
    {step === 'build' && l.kind !== 'sent' && <Build items={mixUp(units.filter((u) => cutUp(u, l, en).length > 1)).slice(0, 6).map((w) => ({ w, p: cutUp(w, l, en).map(bit) }))} extra={units.flatMap((u) => cutUp(u, l, en).map(bit))} en={en} say={say} score={score} api={api} onDone={next} />}
    {step === 'build' && l.kind === 'sent' && <Order sents={mixUp(l.sents!).slice(0, 4)} en={en} score={score} api={api} onDone={next} />}
    {step === 'trace' && <Trace letters={l.letters!.map((x) => x.l)} en={en} say={say} onDone={next} />}
    {step === 'voice' && <Haraka units={units} say={say} log={api.log} api={api} onDone={next} />}
    {step === 'dict' && <Dict words={mixUp(units).slice(0, 4)} en={en} say={say} onDone={next} />}
    {step === 'read' && l.kind === 'word' && <ReadJob key="r" {...speed} title="اقرأ الكلمات بصوتك" text={units.join('\n')} quick lone lim={2} pace={4} say={say} note={null} />}
    {step === 'read' && l.kind === 'sent' && <ReadJob key="r" {...speed} title="اقرأ الجمل بصوتك" text={l.sents!.join('\n')} quick aid lim={3} pace={1.8} note={null} />}
    {step === 'text' && <ReadJob key="t" {...speed} title={frame ? 'اقرأ بصوتك' : l.title} hint={frame && HINT} text={l.text!} aid lim={l.stage === 6 ? 3 : 5} pace={l.stage === 6 ? 1.6 : 1.2} note={null} />}
    {step === 'qs' && <Pick key="q" title="" items={l.qs!.map(([q, a, b, c]) => ({ t: q, a, o: mixUp([a, b, c]), q }))} en={en} say={() => {}} score={score} api={api} onDone={next} text={l.text} />}
    {step === 'say' && <Say l={l} en={en} gate={gate} onDone={next} />}
  </>)
}
/** ١٠ أسئلة: من المجموعات المتشابهة أولًا، ثم من وحدات الدرس */
function picks(l: RLesson, units: string[]) {
  const m = (l.mix ?? []).map((g) => g).filter((g) => g.length > 1), q = [...mixUp(m).map((g) => ({ t: mixUp(g)[0], o: mixUp(g) })), ...mixUp([...units, ...units]).map((t) => ({ t, o: mixUp([t, ...mixUp(units.filter((x) => x !== t)).slice(0, 3)]) }))]
  // لا يتكرر السؤال نفسه مرتين متتاليتين
  return q.slice(0, l.kind === 'sound' ? 12 : 10).map((x) => ({ ...x, a: x.t })).filter((x, i, a) => !i || a[i - 1].t !== x.t)
}
const Ear = ({ on, big }: { on: () => void; big?: boolean }) => <button type="button" className={'rp-ear' + (big ? ' big' : '')} onClick={on} aria-label="اسمع"><svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg></button>

function Letters({ l, en, say, onDone }: { l: RLesson; en: boolean; say: (t: string) => void; onDone: () => void }) {
  const L = l.letters!, [i, setI] = useState(0), [hit, setHit] = useState<string[]>([]), x = L[i], need = en ? [x.l] : ['َ', 'ُ', 'ِ'].map((h) => x.l + h), ok = need.every((n) => hit.includes(n)) && hit.includes(x.w)
  const tap = (t: string) => { say(t); if (!hit.includes(t)) setHit([...hit, t]) }
  return <div className="rp-c"><p className="rp-do">{en ? 'اضغط الحرف واسمع صوته، ثم اضغط الصورة. وقُل معه.' : 'اضغط كل صوت واسمعه، ثم اضغط الصورة. وقُل معه.'}</p>
    <div className="rp-big" dir={en ? 'ltr' : 'rtl'}>{en ? <button type="button" className={hit.includes(x.l) ? 'on' : ''} onClick={() => tap(x.l)}>{x.l.toUpperCase()} {x.l}</button> : need.map((n) => <button key={n} type="button" className={hit.includes(n) ? 'on' : ''} onClick={() => tap(n)}>{n}</button>)}</div>
    <button type="button" className={'rp-pic' + (hit.includes(x.w) ? ' on' : '')} dir={en ? 'ltr' : 'rtl'} onClick={() => tap(x.w)}><span aria-hidden="true">{x.e}</span><b>{x.w}</b></button>
    <button type="button" className="rp-go" disabled={!ok} onClick={() => { if (i + 1 < L.length) { setI(i + 1); setHit([]) } else onDone() }}>التالي</button><small>{num(i + 1)} من {num(L.length)}</small></div>
}
function Cards({ l, units, en, say, has, onDone }: { l: RLesson; units: string[]; en: boolean; say: (t: string) => void; has: (t: string) => boolean; onDone: () => void }) {
  const [i, setI] = useState(-1), [n, setN] = useState(0), w = units[i], P = w ? cutUp(w, l, en) : [], snd = en ? l.stage === 2 || !!l.parts?.[w] : false
  // الحرف المتحرّك له صوت مستقل، والساكن والمدّ يُسمعان داخل الكلمة
  const can = (p: string) => (en ? snd && has(`/${p}/`) : has(p))
  if (i < 0) return <div className="rp-c"><h1 dir="auto">{l.title}</h1><p className="rp-tip">{l.tip}</p><button type="button" className="rp-go" onClick={() => setI(0)}>ابدأ</button></div>
  return <div className="rp-c"><p className="rp-do">اضغط الكلمة واسمعها، ثم قُلها بصوتك.</p>
    <button type="button" className={'rp-word' + (n ? ' on' : '')} dir={en ? 'ltr' : 'rtl'} onClick={() => { say(w); setN(n + 1) }}>{w}</button><Ear on={() => { say(w); setN(n + 1) }} />
    {P.length > 1 && <div className="rp-parts" dir={en ? 'ltr' : 'rtl'}>{P.map((p, k) => can(p) ? <button key={k} type="button" onClick={() => say(en ? `/${p}/` : p)}>{bit(p)}</button> : <span key={k}>{bit(p)}</span>)}</div>}
    <button type="button" className="rp-go" disabled={!n} onClick={() => { if (i + 1 < units.length) { setI(i + 1); setN(0) } else onDone() }}>التالي</button><small>{num(i + 1)} من {num(units.length)}</small></div>
}
interface PI { t: string; a: string; o: string[]; e?: string; q?: string }
function Pick({ title, items, en, say, score, api, onDone, text }: { title: string; items: PI[]; en: boolean; say: (t: string) => void; score: (ok: boolean, w: string) => void; api: PlayApi; onDone: () => void; text?: string }) {
  const [Q, setQ] = useState(() => items.map((x) => ({ ...x, first: true }))), [i, setI] = useState(0), [got, setGot] = useState<string | null>(null), x = Q[i], ok = got === x.a, t = useRef(0)
  useEffect(() => { if (!x.q) t.current = window.setTimeout(() => say(x.t), 250); return () => clearTimeout(t.current) }, [i]) // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (o: string) => { if (got) return; setGot(o); const good = o === x.a; if (x.first) score(good, x.q ? '' : x.t); if (good) api.ok?.(); else { api.no?.(); if (!x.q) { t.current = window.setTimeout(() => say(x.t), 500); setQ([...Q, { ...x, o: mixUp(x.o), first: false }]) } } }
  const go = () => { clearTimeout(t.current); setGot(null); if (i + 1 < Q.length) { setI(i + 1); toTop() } else onDone() }
  return <div className="rp-c">{x.q ? <><h2 dir="auto">{x.q}</h2>{text && <details className="rp-back"><summary>ارجع إلى النص</summary><div dir={en ? 'ltr' : 'rtl'}>{text.split('\n').map((p) => <p key={p}>{p}</p>)}</div></details>}</> : <><p className="rp-do">{title}</p>{x.e && <span className="rp-emo" aria-hidden="true">{x.e}</span>}<Ear big on={() => say(x.t)} /></>}
    <div className={'rp-opts' + (x.q ? ' long' : '')} dir={en ? 'ltr' : 'rtl'}>{x.o.map((o) => <button key={o} type="button" disabled={!!got} className={got ? (o === x.a ? 'ok' : o === got ? 'no' : '') : ''} onClick={() => pick(o)}>{o}</button>)}</div>
    {got && <div className={'rp-say ' + (ok ? 'ok' : 'no')} role="status">{ok ? 'صحيح' : x.q ? <>الجواب: <bdi>{x.a}</bdi></> : x.e ? <>تبدأ بـ <bdi>{x.a}</bdi></> : <>هذه <bdi>{x.a}</bdi>، وأنت اخترت <button type="button" onClick={() => say(got)}><bdi>{got}</bdi></button></>}</div>}
    {got ? <button type="button" className="rp-go" onClick={go}>التالي</button> : <small>{num(i + 1)} من {num(Q.length)}</small>}</div>
}
function Build({ items, extra, en, say, score, api, onDone }: { items: { w: string; p: string[] }[]; extra: string[]; en: boolean; say: (t: string) => void; score: (ok: boolean, w: string) => void; api: PlayApi; onDone: () => void }) {
  const [i, setI] = useState(0), [put, setPut] = useState<number[]>([]), [st, setSt] = useState<'' | 'ok' | 'no'>(''), [n, setN] = useState(0), x = items[i], t = useRef(0)
  const tiles = useMemo(() => x ? mixUp([...x.p, ...mixUp(extra.filter((e) => !x.p.includes(e))).slice(0, x.p.length < 4 ? 2 : 1)]) : [], [i]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!x) { onDone(); return } t.current = window.setTimeout(() => say(x.w), 250); return () => clearTimeout(t.current) }, [i]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!x) return null
  const got = put.map((k) => tiles[k]).join(''), check = (l: number[]) => { if (l.length < x.p.length) return; const ok = l.map((k) => tiles[k]).join('') === x.p.join(''); if (!n) score(ok, x.w); setN(n + 1); setSt(ok ? 'ok' : 'no'); if (ok) { api.ok?.(); say(x.w) } else { api.no?.(); say(x.w) } }
  return <div className="rp-c"><p className="rp-do">اسمع الكلمة، ثم ركّبها</p><Ear big on={() => say(x.w)} />
    <div className={'rp-slot ' + st} dir={en ? 'ltr' : 'rtl'} aria-live="polite">{got || '…'}</div>
    <div className="rp-tiles" dir={en ? 'ltr' : 'rtl'}>{tiles.map((p, k) => <button key={k} type="button" disabled={put.includes(k) || !!st} onClick={() => { const l = [...put, k]; setPut(l); check(l) }}>{p}</button>)}</div>
    {st === 'no' && <div className="rp-say no" role="status">الكلمة هكذا: <bdi>{x.w}</bdi></div>}
    {st === 'ok' ? <button type="button" className="rp-go" onClick={() => { setPut([]); setSt(''); setN(0); setI(i + 1) }}>التالي</button> : st === 'no' ? <button type="button" className="rp-go" onClick={() => { setPut([]); setSt('') }}>ركّبها مرة أخرى</button> : <button type="button" className="rp-low" disabled={!put.length} onClick={() => setPut(put.slice(0, -1))}>امسح آخر حرف</button>}<small>{num(i + 1)} من {num(items.length)}</small></div>
}
/** يقول الحرف بحركته، والجهاز يسمع الحركة. لا تُحسب في النتيجة لأن الجهاز قد يخطئ، ولا يتوقف عندها أحد */
function Haraka({ units, say, log, api, onDone }: { units: string[]; say: (t: string) => void; log?: (m: string) => void; api: PlayApi; onDone: () => void }) {
  const Q = useMemo(() => { const u = mixUp(units.filter((x) => HK.some((h) => x.includes(h)))), by = HK.map((h) => u.filter((x) => x.includes(h))); return mixUp(by.flatMap((l) => l.slice(0, 2))) }, [units])
  const [i, setI] = useState(0), [st, setSt] = useState<'' | 'wait' | 'on'>(''), [r, setR] = useState<Said | null>(null), [n, setN] = useState(0), [lv, setLv] = useState(0), [err, setErr] = useState(''), live = useRef(true), me = useRef<HTMLAudioElement | null>(null), w = Q[i], k = HK.findIndex((h) => w?.includes(h))
  useEffect(() => { live.current = true; openHaraka().catch(() => { log?.('الحركات: لم تنزل على هذا الجهاز'); if (live.current) onDone() }); return () => { live.current = false; me.current?.pause() } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (r?.url) URL.revokeObjectURL(r.url) }, [r])
  if (!w) return null
  const go = async () => { me.current?.pause(); setErr(''); setR(null); setSt('wait'); try { const x = await hearOne(k, (v) => { if (live.current) { setSt('on'); setLv(v) } }, () => live.current); if (!live.current) return; setSt(''); setR(x); setN(n + 1); if (x.got === -1) api.ok?.() } catch (e) { if (live.current) { setSt(''); setErr((e as Error).message); setN(9) } } }
  const next = () => { me.current?.pause(); if (i + 1 < Q.length) { setI(i + 1); setR(null); setN(0); setErr('') } else onDone() }, mine = () => { if (r?.url) { me.current?.pause(); me.current = new Audio(r.url); me.current.play().catch(() => {}) } }
  const heard = r && r.got !== null && r.got >= 0 ? w.replace(HK[k], HK[r.got]) : ''
  return <div className="rp-c"><p className="rp-do">قُل هذا الصوت، وانتبه إلى حركته</p>
    <button type="button" className="rp-word" dir="rtl" disabled={st !== ''} onClick={() => say(w)}>{w}</button>
    {st ? <div className="rp-mic on" role="status" style={{ '--v': lv } as CSSProperties}><i />{st === 'on' ? 'قُلها الآن' : 'لحظة…'}</div> : r?.got === -1 ? <div className="rp-say ok" role="status">أحسنت، الحركة صحيحة</div>
      : heard ? <div className="rp-say no" role="status">سمعتُ <button type="button" onClick={() => say(heard)}><bdi>{heard}</bdi></button> والمطلوب <button type="button" onClick={() => say(w)}><bdi>{w}</bdi></button></div> : r ? <div className="rp-say no" role="status">لم أسمعك جيدًا. قرّب الجهاز وارفع صوتك.</div> : null}
    {err && <p className="rp-err">{err}</p>}
    {!st && r?.url && <button type="button" className="rp-low" onClick={mine}>اسمع صوتك</button>}
    {!st && <div className="rp-row">{r?.got === -1 ? <button type="button" className="rp-go" onClick={next}>التالي</button> : <><button type="button" className="rp-go" onClick={go}>{n ? 'قُلها مرة أخرى' : 'ابدأ وقُلها'}</button>{n >= 2 && <button type="button" className="rp-low" onClick={next}>التالي</button>}</>}</div>}
    <small>{num(i + 1)} من {num(Q.length)}</small></div>
}
/** الجملة: يسمعها كاملة، ثم يرتّب كلماتها */
function Order({ sents, en, score, api, onDone }: { sents: string[]; en: boolean; score: (ok: boolean, w: string) => void; api: PlayApi; onDone: () => void }) {
  const [i, setI] = useState(0), [put, setPut] = useState<number[]>([]), [st, setSt] = useState<'' | 'ok' | 'no'>(''), [n, setN] = useState(0), s = sents[i], W = useMemo(() => s.split(' '), [s]), tiles = useMemo(() => mixUp(W), [W])
  const check = (l: number[]) => { if (l.length < W.length) return; const ok = l.map((k) => tiles[k]).join(' ') === s; if (!n) score(ok, ''); setN(n + 1); setSt(ok ? 'ok' : 'no'); if (ok) api.ok?.(); else api.no?.() }
  return <div className="rp-c"><p className="rp-do">اسمع الجملة، ثم رتّب كلماتها</p><Line key={s} text={s} en={en} hide={st !== 'ok'} />
    <div className={'rp-slot s ' + st} dir={en ? 'ltr' : 'rtl'} aria-live="polite">{put.map((k) => tiles[k]).join(' ') || '…'}</div>
    <div className="rp-tiles s" dir={en ? 'ltr' : 'rtl'}>{tiles.map((p, k) => <button key={k} type="button" disabled={put.includes(k) || !!st} onClick={() => { const l = [...put, k]; setPut(l); check(l) }}>{p}</button>)}</div>
    {st === 'no' && <div className="rp-say no" role="status"><bdi>{s}</bdi></div>}
    {st === 'ok' ? <button type="button" className="rp-go" onClick={() => { if (i + 1 < sents.length) { setPut([]); setSt(''); setN(0); setI(i + 1) } else onDone() }}>التالي</button> : st === 'no' ? <button type="button" className="rp-go" onClick={() => { setPut([]); setSt('') }}>رتّبها مرة أخرى</button> : <button type="button" className="rp-low" disabled={!put.length} onClick={() => setPut(put.slice(0, -1))}>أرجع آخر كلمة</button>}<small>{num(i + 1)} من {num(sents.length)}</small></div>
}
/** سطر يُسمع كاملًا، وتُسمع كل كلمة فيه وحدها */
function Line({ text, en, hide }: { text: string; en: boolean; hide?: boolean }) {
  const P = useMemo(() => player(), []), [v, setV] = useState<Voices | null>(null), [cur, setCur] = useState(-1)
  useEffect(() => { let on = true; voices(text, en).then((x) => { if (on) setV(x) }); return () => { on = false; P.stop() } }, [text, en, P])
  const all = () => { if (v) P.all(v, 0.9, (l, k) => setCur(l < 0 ? -1 : k)) }
  return <><Ear big on={all} />{!hide && <p className="rp-line" dir={en ? 'ltr' : 'rtl'}>{text.split(' ').map((w, k) => <button key={k} type="button" className={k === cur ? 'now' : ''} onClick={() => { const c = v?.lines[0].w[k], t = v?.lines[0].t[k]; setCur(-1); if (c) P.clip(v!.wsrc[0], c, 0.9); else if (t) P.clip(v!.src[0], t, 0.85, true) }}>{w}</button>)}</p>}</>
}
function Sents({ l, en, onDone }: { l: RLesson; en: boolean; onDone: () => void; log?: (m: string) => void }) {
  const [i, setI] = useState(-1), S = l.sents!
  if (i < 0) return <div className="rp-c"><h1 dir="auto">{l.title}</h1>{l.tip && <p className="rp-tip">{l.tip}</p>}<button type="button" className="rp-go" onClick={() => setI(0)}>ابدأ</button></div>
  return <div className="rp-c"><p className="rp-do">اسمع الجملة، ثم اقرأها بصوتك. واضغط أي كلمة لتسمعها.</p><Line key={i} text={S[i]} en={en} /><button type="button" className="rp-go" onClick={() => (i + 1 < S.length ? setI(i + 1) : onDone())}>قرأتها، التالي</button><small>{num(i + 1)} من {num(S.length)}</small></div>
}
/** يرسم الحرف بإصبعه فوق حرف باهت. يُقبل إذا غطّى أكثره ولم يخرج عنه كثيرًا */
function Trace({ letters, en, say, onDone }: { letters: string[]; en: boolean; say: (t: string) => void; onDone: () => void }) {
  const Z = 320, [i, setI] = useState(0), [msg, setMsg] = useState<'' | 'ok' | 'more' | 'out'>(''), [tries, setTries] = useState(0), cv = useRef<HTMLCanvasElement>(null), M = useRef<{ core: Uint8Array; wide: Uint8Array } | null>(null), D = useRef<{ on: boolean; ink: Uint8Array; x: number; y: number }>({ on: false, ink: new Uint8Array(6400), x: 0, y: 0 }), l = letters[i]
  const font = en ? '700 230px "Comic Sans MS","Chalkboard SE",Arial,sans-serif' : '600 190px "IBM Plex Sans Arabic",sans-serif'
  const base = () => { const c = cv.current!.getContext('2d')!; c.clearRect(0, 0, Z, Z); c.font = font; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; const m = c.measureText(l), y = Z / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; c.fillStyle = '#d5ddd5'; c.fillText(l, Z / 2, y); return y }
  useEffect(() => { let on = true; (document.fonts?.load(font, l) ?? Promise.resolve()).catch(() => {}).then(() => { if (!on || !cv.current) return; const y = base(), mk = (w: number) => { const k = document.createElement('canvas'); k.width = k.height = Z; const c = k.getContext('2d', { willReadFrequently: true })!; c.font = font; c.textAlign = 'center'; c.lineJoin = 'round'; c.fillText(l, Z / 2, y); if (w) { c.lineWidth = w; c.strokeText(l, Z / 2, y) } const d = c.getImageData(0, 0, Z, Z).data, o = new Uint8Array(6400); for (let a = 0; a < 80; a++) for (let b = 0; b < 80; b++) o[a * 80 + b] = d[((a * 4 + 2) * Z + b * 4 + 2) * 4 + 3] > 100 ? 1 : 0; return o }; M.current = { core: mk(0), wide: mk(46) }; D.current.ink.fill(0) }); say(en ? l : l + 'َ'); return () => { on = false } }, [i]) // eslint-disable-line react-hooks/exhaustive-deps
  const wipe = () => { base(); D.current.ink.fill(0); setMsg('') }
  const pt = (e: React.PointerEvent) => { const r = cv.current!.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * Z, ((e.clientY - r.top) / r.height) * Z] }
  const dab = (x: number, y: number) => { const R = 14; for (let a = Math.max(0, Math.floor((y - R) / 4)); a <= Math.min(79, (y + R) / 4); a++) for (let b = Math.max(0, Math.floor((x - R) / 4)); b <= Math.min(79, (x + R) / 4); b++) if ((b * 4 + 2 - x) ** 2 + (a * 4 + 2 - y) ** 2 <= R * R) D.current.ink[a * 80 + b] = 1 }
  const move = (e: React.PointerEvent) => { const d = D.current; if (!d.on) return; const [x, y] = pt(e), c = cv.current!.getContext('2d')!; c.strokeStyle = '#4b7550'; c.lineWidth = 24; c.lineCap = 'round'; c.beginPath(); c.moveTo(d.x, d.y); c.lineTo(x, y); c.stroke(); const n = Math.ceil(Math.hypot(x - d.x, y - d.y) / 6) || 1; for (let k = 0; k <= n; k++) dab(d.x + ((x - d.x) * k) / n, d.y + ((y - d.y) * k) / n); d.x = x; d.y = y }
  const check = () => { const m = M.current!, k = D.current.ink; let core = 0, hit = 0, ink = 0, out = 0; for (let q = 0; q < 6400; q++) { if (m.core[q]) { core++; if (k[q]) hit++ } if (k[q]) { ink++; if (!m.wide[q]) out++ } } const ok = hit / core > 0.8 && out / Math.max(1, ink) < 0.18; setTries(tries + 1); setMsg(ok ? 'ok' : hit / core <= 0.8 ? 'more' : 'out') }
  const go = () => { if (i + 1 < letters.length) { setI(i + 1); setMsg(''); setTries(0) } else onDone() }
  return <div className="rp-c"><p className="rp-do">ارسم الحرف بإصبعك فوق الرمادي</p>
    <canvas ref={cv} width={Z} height={Z} className="rp-cv" onPointerDown={(e) => { if (msg === 'ok') return; e.currentTarget.setPointerCapture(e.pointerId); const [x, y] = pt(e); D.current.on = true; D.current.x = x; D.current.y = y; move(e) }} onPointerMove={move} onPointerUp={() => { D.current.on = false }} onPointerCancel={() => { D.current.on = false }} aria-label={`لوح لرسم ${l}`} />
    {msg && <div className={'rp-say ' + (msg === 'ok' ? 'ok' : 'no')} role="status">{msg === 'ok' ? 'رسمته جيدًا' : msg === 'more' ? 'بقي جزء من الحرف. أكمله.' : 'خرجت عن الحرف. امسح وحاول ببطء.'}</div>}
    <div className="rp-row"><button type="button" className="rp-low" onClick={wipe}>امسح</button>{msg === 'ok' || tries >= 3 ? <button type="button" className="rp-go" onClick={go}>التالي</button> : <button type="button" className="rp-go" onClick={check}>انتهيت</button>}</div><small>{num(i + 1)} من {num(letters.length)}</small></div>
}
/** إملاء على الدفتر: يسمع ويكتب، ثم يرى الكلمة ويصحّح نفسه */
function Dict({ words, en, say, onDone }: { words: string[]; en: boolean; say: (t: string) => void; onDone: () => void }) {
  const [i, setI] = useState(0), [show, setShow] = useState(false), w = words[i], t = useRef(0)
  useEffect(() => { t.current = window.setTimeout(() => say(w), 250); return () => clearTimeout(t.current) }, [i]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="rp-c"><p className="rp-do">اسمع الكلمة، واكتبها في دفترك</p><Ear big on={() => say(w)} /><div className="rp-slot" dir={en ? 'ltr' : 'rtl'}>{show ? w : '؟'}</div>
    {show ? <><p>قارن ما كتبته. إن أخطأت فاكتبها مرة أخرى.</p><button type="button" className="rp-go" onClick={() => { if (i + 1 < words.length) { setShow(false); setI(i + 1) } else onDone() }}>صحّحتها، التالي</button></> : <button type="button" className="rp-go" onClick={() => setShow(true)}>كتبتها، أرني الكلمة</button>}<small>{num(i + 1)} من {num(words.length)}</small></div>
}
/** يحكي بصوته ثم يسمع نفسه. لا يُحكم عليه ولا يُرسل */
function Say({ l, en, onDone }: { l: RLesson; en: boolean; gate: boolean; onDone: () => void }) {
  const [on, setOn] = useState(false), [url, setUrl] = useState(''), [err, setErr] = useState(''), R = useRef<MediaRecorder | null>(null), stop = () => { if (R.current?.state === 'recording') R.current.stop() }
  useEffect(() => () => { if (R.current) R.current.onstop = null; stop(); R.current?.stream.getTracks().forEach((t) => t.stop()) }, [])
  const go = async () => { setErr(''); try { const st = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(st), ch: Blob[] = []; R.current = r; r.ondataavailable = (e) => { if (e.data.size) ch.push(e.data) }; r.onstop = () => { st.getTracks().forEach((t) => t.stop()); setOn(false); setUrl(URL.createObjectURL(new Blob(ch, { type: r.mimeType }))) }; r.start(); setOn(true); setTimeout(() => { if (R.current === r) stop() }, 90000) } catch { setErr('اسمح للموقع باستعمال الميكروفون، ثم حاول مرة أخرى.') } }
  return <div className="rp-c"><h1>دورك أنت</h1><p className="rp-tip" dir={en ? 'ltr' : 'rtl'}>{l.say}</p><p>فكّر قليلًا، ثم تكلّم نصف دقيقة أو أكثر. هذا لك وحدك: اسمع صوتك، وأعد إن أردت.</p>{err && <p className="rp-err">{err}</p>}
    {url && !on && <audio controls src={url} />}{on ? <button type="button" className="rp-go" onClick={stop}>انتهيت</button> : <div className="rp-row"><button type="button" className={url ? 'rp-low' : 'rp-go'} onClick={go}>{url ? 'أعد' : 'ابدأ الكلام'}</button>{(url || err) && <button type="button" className="rp-go" onClick={onDone}>التالي</button>}</div>}</div>
}
/** فحص البداية: من درجة تناسب صفه، ويصعد ما دام يصيب، ويقف عند أول درجة لم يتقنها */
export interface Probe { stage: number; items: { t: string; o: string[] }[]; read: string | null; lim: number }
/** في اختبار البداية: الكلمة التي طلب سماعها لم يقرأها وحده، فتُحسب مع الأخطاء */
const wrong = (r: Read) => new Set([...r.bad.map((x) => x.i), ...(r.help ?? [])]).size
export function ReadPlace({ en, grade, get, onDone, onExit, api }: { en: boolean; grade: number; get: (stage: number) => Promise<Probe>; onDone: (stage: number, log: { stage: number; pct: number; errs: number | null }[]) => Promise<void>; onExit: () => void; api: PlayApi }) {
  const P = useMemo(() => player(), []), [go, setGo] = useState(false), [d, setD] = useState<Probe | null>(null), [B, setB] = useState<Awaited<ReturnType<typeof bank>> | null>(null), [part, setPart] = useState<'pick' | 'read'>('pick'), [err, setErr] = useState(''), [fin, setFin] = useState(false)
  const R = useRef({ right: 0, total: 0, log: [] as { stage: number; pct: number; errs: number | null }[], up: false })
  const end = async (stage: number) => { setD(null); setFin(true); try { await onDone(stage, R.current.log) } catch (e) { setErr((e as Error).message) } }
  const load = async (s: number) => { setD(null); setErr(''); try { const p = await get(s); R.current.right = R.current.total = 0; setB(await bank(p.items.flatMap((x) => [x.t, ...x.o]).flatMap((t) => [t, `/${t}/`]), P)); setPart(p.items.length ? 'pick' : 'read'); setD(p); toTop() } catch (e) { setErr((e as Error).message || 'تعذّر التحميل. حاول مرة أخرى.') } }
  const judge = (errs: number | null) => { const r = R.current, pct = r.total ? Math.round((r.right / r.total) * 100) : 100, s = d!.stage, ok = pct >= 75 && (errs === null || errs <= d!.lim); r.log.push({ stage: s, pct, errs }); if (ok) { r.up = true; if (s >= 7) end(8); else load(s + 1) } else if (!r.up && s > 1) load(s - 1 || 1); else end(ok ? s + 1 : s) }
  // نزل درجة وأصاب فيها: بدايته الدرجة التي بعدها
  const settle = (errs: number | null) => { const r = R.current, low = r.log.at(-1); if (!r.up && low && d!.stage < low.stage) { const pct = r.total ? Math.round((r.right / r.total) * 100) : 100, ok = pct >= 75 && (errs === null || errs <= d!.lim); r.log.push({ stage: d!.stage, pct, errs }); if (ok) end(d!.stage + 1); else if (d!.stage > 1) load(d!.stage - 1); else end(1) } else judge(errs) }
  const wrap = (x: ReactNode) => <div className="rp"><header className="rp-top"><button type="button" onClick={onExit}>→ رجوع</button><b>من أين نبدأ؟</b></header><main>{x}</main></div>
  if (fin) return wrap(<div className="rp-c rp-end">{err ? <><p className="rp-err">{err}</p></> : <><h1>عرفنا من أين نبدأ</h1><p>درسك الأول جاهز في مهامك.</p></>}<button type="button" className="rp-go" onClick={onExit}>إلى مهامي</button></div>)
  if (!go) return wrap(<div className="rp-c"><h1>{en ? 'القراءة بالإنجليزية' : 'القراءة'}</h1><p className="rp-tip">نسمعك وأنت تقرأ قليلًا حتى نعرف من أين نبدأ. ليس امتحانًا، ولا علامة عليه. وإذا صعب عليك شيء فلا بأس.</p><button type="button" className="rp-go" onClick={() => { setGo(true); load(grade <= 1 ? 1 : grade <= 3 ? 2 : grade === 4 ? 3 : 4) }}>ابدأ</button></div>)
  if (err) return wrap(<div className="rp-c"><p className="rp-err">{err}</p><button type="button" className="rp-go" onClick={onExit}>رجوع</button></div>)
  if (!d || !B) return wrap(<div className="rp-c"><p>لحظة…</p></div>)
  const nextPart = () => (d.read ? setPart('read') : settle(null))
  return wrap(part === 'pick' ? <Pick key={`p${d.stage}${R.current.log.length}`} title="اسمع، ثم اختر ما سمعته" items={d.items.map((x) => ({ ...x, a: x.t }))} en={en} say={(t) => B.say(B.has(t) ? t : `/${t}/`)} score={(ok) => { R.current.total++; if (ok) R.current.right++ }} api={api} onDone={nextPart} />
    : <ReadJob key={`r${d.stage}`} text={d.read!} en={en} title="اقرأ بصوتك" note={null} quick once lone={d.stage <= 4} aid={d.stage > 4} lim={d.lim} pace={d.stage <= 4 ? 4 : 1.8} local log={api.log} onPlain={() => settle(null)} onSend={async (_, __, r) => settle(r.why === 'done' || r.why === 'user' ? wrong(r) + (r.reach < d.read!.split(/\s+/).length - 1 ? 99 : 0) : 99)} />)
}
export interface TextProbe { stage: number; read: string; qs: [string, string, string, string][]; lim: number }
/** اختبار البداية بالنصوص: يقرأ نصًّا بصوته ثم يجيب عنه، والنص الثاني أطول لمن نجح في الأول. لا حروف ولا كلمات مفردة */
export function ReadPlaceTexts({ en, get, onDone, onExit, api, frame }: { frame?: Frame; en: boolean; get: (n: number) => Promise<TextProbe>; onDone: (level: number, log: { stage: number; pct: number; errs: number | null }[]) => Promise<void>; onExit: () => void; api: PlayApi }) {
  const [n, setN] = useState(-1), [d, setD] = useState<TextProbe | null>(null), [qs, setQs] = useState(false), [err, setErr] = useState(''), [fin, setFin] = useState(false), R = useRef({ right: 0, errs: null as number | null, log: [] as { stage: number; pct: number; errs: number | null }[] })
  const load = async (i: number) => { setN(i); setD(null); setQs(false); setErr(''); try { R.current.right = 0; R.current.errs = null; setD(await get(i)); toTop() } catch (e) { setErr((e as Error).message || 'تعذّر التحميل. حاول مرة أخرى.') } }
  const judge = async () => { const r = R.current, pct = d!.qs.length ? Math.round((r.right / d!.qs.length) * 100) : 100, ok = pct >= 65 && (r.errs === null || r.errs <= d!.lim); r.log.push({ stage: d!.stage, pct, errs: r.errs }); if (ok && n < 1) { load(n + 1); return } setFin(true); setD(null); try { await onDone(n + (ok ? 1 : 0), r.log) } catch (e) { setErr((e as Error).message) } }
  const after = (errs: number | null) => { R.current.errs = errs; if (d!.qs.length) { setQs(true); toTop() } else judge() }
  const wrap = (x: ReactNode) => <div className={frame ? 'rp neo' : 'rp'}>{frame ? frame.head(undefined, undefined, onExit) : <header className="rp-top"><button type="button" onClick={onExit}>→ رجوع</button><b>من أين نبدأ؟</b></header>}<main>{x}</main></div>
  if (err) return wrap(<div className="rp-c"><p className="rp-err">{err}</p><button type="button" className="rp-go" onClick={onExit}>رجوع</button></div>)
  if (fin) return wrap(<div className="rp-c rp-end"><h1>عرفنا من أين نبدأ</h1><p>{frame?.start ? 'درسك الأول جاهز.' : 'درسك الأول جاهز في مهامك.'}</p><button type="button" className="rp-go" onClick={onExit}>{frame?.start ?? 'إلى مهامي'}</button></div>)
  if (n < 0) return wrap(<div className="rp-c"><h1>{en ? 'القراءة بالإنجليزية' : 'القراءة'}</h1><p className="rp-tip">تقرأ نصًّا قصيرًا بصوتك، ثم تجيب عن أسئلة عنه، حتى نعرف من أين نبدأ. ليس امتحانًا، ولا علامة عليه.</p><button type="button" className="rp-go" onClick={() => load(0)}>ابدأ</button></div>)
  if (!d) return wrap(<div className="rp-c"><p>لحظة…</p></div>)
  return wrap(qs ? <Pick key={`q${n}`} title="" items={d.qs.map(([q, a, b, c]) => ({ t: q, a, o: mixUp([a, b, c]), q }))} en={en} say={() => {}} score={(ok) => { if (ok) R.current.right++ }} api={api} onDone={judge} text={d.read} />
    : <ReadJob key={`t${n}`} text={d.read} en={en} title="اقرأ بصوتك" note={null} quick aid once hint={frame && HINT} lim={d.lim} pace={1.8} local log={api.log} onPlain={() => after(null)} onSend={async (_, __, r) => after(r.why === 'done' || r.why === 'user' ? wrong(r) + (r.reach < d.read.split(/\s+/).length - 1 ? 99 : 0) : 99)} />)
}
