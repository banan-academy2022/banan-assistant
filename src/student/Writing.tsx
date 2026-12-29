/** ✍️ التعبير المتدرّج عند الطالب: المحطات التي فتحتها المعلمة فقط، وفي كل محطة: افهم ← تدرّب ← اكتب. لا علامات. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Feedback, ItemView, Tx, complete } from '../features/paths/item'
import type { PItem, Verdict } from '../features/paths/item'
import { PIECE, Para, WCardView, pieceRole } from '../features/writing/parts'
import type { WCard, WTask } from '../features/writing/parts'
import { N, sb, tone } from './core'
import '../features/paths/kid.css'

interface Row { id: number; title: string; goal: string; status: string; learned: boolean; passed: boolean }
interface St { id: number; title: string; goal: string; cards: WCard[]; write: WTask; carry: { k: string; t: string }[]; topic: string | null; learned: boolean; passed: boolean; status: string; parts: Record<string, string>; note: string | null; marks: string[] | null }
// وقت العمل الفعلي والصفحة ظاهرة، ليعرف النظام كم تأخذ المحطة (لا يراه الطالب)
let spent = 0
if (typeof window !== 'undefined') setInterval(() => { if (!document.hidden && active) spent++ }, 1000)
let active = false
const TIMED = ['learned', 'begin', 'answer', 'save', 'send']
async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (TIMED.includes(String(body.action))) { body = { ...body, secs: spent }; spent = 0 }
  if (!sb) throw new Error('الموقع غير متصل.')
  const { data, error } = await sb.functions.invoke('writing', { body })
  if (error) {
    let msg = 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.'
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error } catch { /* */ }
    throw new Error(msg)
  }
  return data as T
}
const S = { tap: () => tone(660, 0.05, 0, 'sine'), ok: () => { tone(784, 0.1); tone(1175, 0.16, 0.08) }, no: () => tone(262, 0.2), win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, i * 0.12)) }
const words = (t: string) => t.split(/\s+/).filter((w) => /[\u0621-\u064A]/.test(w)).length
const Shell = ({ title, back, onBack, children }: { title: string; back: string; onBack: () => void; children: React.ReactNode }) => (
  <div className="pa pt-dark th-ar"><header className="pa-top"><button type="button" onClick={onBack}>→ {back}</button><b>{title}</b></header><main className="pa-play">{children}</main></div>
)
const Steps = ({ at }: { at: number }) => <ol className="wr-steps">{['افهم', 'تدرّب', 'اكتب'].map((n, i) => <li key={n} className={i < at ? 'd' : i === at ? 'n' : ''}>{n}{i < at ? ' ✓' : ''}</li>)}</ol>

export function Writing({ start, onExit }: { start?: number; onExit: () => void }) {
  const [sid, setSid] = useState(start ?? 0), [rows, setRows] = useState<Row[] | null>(null), [err, setErr] = useState('')
  useEffect(() => { if (!sid) call<{ stations: Row[] }>({ action: 'list' }).then((x) => setRows(x.stations)).catch((e) => setErr(e.message)) }, [sid])
  if (sid) return <Station key={sid} id={sid} back={start ? 'واجباتي' : 'المحطات'} onExit={() => (start ? onExit() : setSid(0))} />
  return (
    <Shell title="التعبير المتدرّج" back="الرئيسية" onBack={onExit}>
      <h1>من الجملة إلى الفقرة</h1>{err && <p className="pa-err">{err}</p>}
      {!rows ? !err && <div className="pa-load" /> : !rows.length ? <p className="pa-note">لم تفتح لك معلمتك محطة بعد.</p> : <div className="wr-list">{rows.map((r) => (
        <button key={r.id} type="button" className={r.status === 'ok' ? 'ok' : ''} onClick={() => { S.tap(); setSid(r.id) }}><i>{r.status === 'ok' ? '✓' : N(r.id)}</i><span><b>{r.title}</b><small>{r.status === 'ok' ? 'أتقنتها' : r.status === 'sent' ? 'كتابتك عند معلمتك' : r.status === 'redo' ? 'أعادتها معلمتك لتحسّنها' : r.passed ? 'بقيت الكتابة' : r.goal}</small></span><span aria-hidden="true">←</span></button>))}</div>}
    </Shell>
  )
}

function Station({ id, back, onExit }: { id: number; back: string; onExit: () => void }) {
  const [d, setD] = useState<St | null>(null), [err, setErr] = useState(''), [v, setV] = useState<'learn' | 'play' | 'write' | 'sent' | 'ok' | null>(null)
  const load = useCallback(() => call<St>({ action: 'get', station: id }).then((x) => { setD(x); setV(x.status === 'sent' ? 'sent' : x.status === 'ok' ? 'ok' : !x.learned ? 'learn' : !x.passed ? 'play' : 'write') }).catch((e) => setErr(e.message)), [id])
  useEffect(() => { load() }, [load])
  useEffect(() => { active = true; spent = 0; return () => { active = false } }, [])
  useEffect(() => { window.scrollTo(0, 0) }, [v])
  if (!d || !v) return <Shell title="التعبير المتدرّج" back={back} onBack={onExit}>{err ? <p className="pa-err">{err}</p> : <div className="pa-load" />}</Shell>
  const box = (at: number, c: React.ReactNode) => <Shell title={d.title} back={back} onBack={onExit}><Steps at={at} />{c}</Shell>
  if (v === 'learn') return box(0, <Learn d={d} onDone={async () => { try { if (!d.learned) await call({ action: 'learned', station: id }); setD({ ...d, learned: true }); setV(d.passed ? 'write' : 'play') } catch (e) { setErr((e as Error).message) } }} err={err} />)
  if (v === 'play') return box(1, <Play id={id} onDone={() => { setD({ ...d, passed: true }); setV('write') }} onLearn={() => setV('learn')} />)
  if (v === 'write') return box(2, <Write d={d} onSent={() => { S.win(); setV('sent') }} onLearn={() => setV('learn')} />)
  const mine = d.write.fields.filter((f) => d.parts[f.k])
  if (v === 'ok') return box(3, <><h1>أتقنت هذه المحطة</h1>{d.note && <p className="pa-note"><b>معلمتك تقول:</b> {d.note}</p>}{mine.map((f) => <article key={f.k} className="pa-read"><p>{f.start ? f.start + ' ' : ''}{d.parts[f.k]}</p></article>)}<div className="pa-row"><button type="button" className="pa-btn" onClick={onExit}>{back === 'واجباتي' ? 'إلى واجباتي' : 'إلى المحطات'}</button></div></>)
  return box(3, <><h1>وصلت كتابتك إلى معلمتك</h1><p>ستقرؤها وتخبرك بما أتقنته وما يحتاج إلى تحسين.</p><div className="pa-row"><button type="button" className="pa-btn" onClick={onExit}>{back === 'واجباتي' ? 'إلى واجباتي' : 'إلى المحطات'}</button></div></>)
}

function Learn({ d, onDone, err }: { d: St; onDone: () => Promise<void>; err: string }) {
  const [i, setI] = useState(0), [busy, setBusy] = useState(false), last = i === d.cards.length - 1
  return <>{err && <p className="pa-err">{err}</p>}<h1>{d.cards[i].title}</h1><WCardView c={d.cards[i]} />
    <div className="pa-row">{i > 0 && <button type="button" className="pa-btn g" onClick={() => setI(i - 1)}>السابق</button>}<button type="button" className="pa-btn" disabled={busy} onClick={async () => { S.tap(); if (!last) { setI(i + 1); window.scrollTo(0, 0) } else { setBusy(true); await onDone(); setBusy(false) } }}>{!last ? 'التالي' : d.passed ? 'إلى الكتابة' : 'إلى التدريب'}</button></div></>
}

function Play({ id, onDone, onLearn }: { id: number; onDone: () => void; onLearn: () => void }) {
  const [its, setIts] = useState<PItem[] | null>(null), [i, setI] = useState(0), [v, setV] = useState<unknown>(), [res, setRes] = useState<Verdict | null>(null)
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), [end, setEnd] = useState<boolean | null>(null)
  const begin = useCallback(() => { setErr(''); setEnd(null); setIts(null); setI(0); setV(undefined); setRes(null); call<{ items: PItem[] }>({ action: 'begin', station: id }).then((x) => setIts(x.items)).catch((e) => setErr(e.message)) }, [id])
  const once = useRef(false)
  useEffect(() => { if (!once.current) { once.current = true; begin() } }, [begin])
  const run = async (f: () => Promise<void>) => { if (busy) return; setBusy(true); setErr(''); try { await f() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } }
  if (end !== null) return end
    ? <><h1>أحسنت، صرت جاهزًا للكتابة</h1><p>الآن طبّق ما تدربت عليه بكلماتك أنت.</p><div className="pa-row"><button type="button" className="pa-btn" onClick={onDone}>إلى الكتابة</button></div></>
    : <><h1>اقتربت، جرّب مرة ثانية</h1><p>راجع البطاقات ثم أعد التدريب، فالكتابة تصير أسهل حين تتضح الفكرة.</p><div className="pa-row"><button type="button" className="pa-btn" onClick={onLearn}>راجع البطاقات</button><button type="button" className="pa-btn g" onClick={begin}>أعد التدريب</button></div></>
  const q = its?.[i]
  if (!q) return err ? <><p className="pa-err">{err}</p><div className="pa-row"><button type="button" className="pa-btn" onClick={begin}>أعد المحاولة</button></div></> : <div className="pa-load" />
  const send = () => run(async () => { const a = await call<Verdict>({ action: 'answer', station: id, item: q.id, value: v }); (a.ok ? S.ok : S.no)(); setRes(a); setTimeout(() => document.querySelector('.pt-fb')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60) })
  const next = () => run(async () => { if (i < its!.length - 1) { setI(i + 1); setV(undefined); setRes(null); window.scrollTo(0, 0) } else { const r = await call<{ now: boolean }>({ action: 'finish', station: id }); if (r.now) S.win(); setEnd(r.now); window.scrollTo(0, 0) } })
  return <><div className="pa-bar" role="img" aria-label={`${N(i + 1)} من ${N(its!.length)}`}>{its!.map((x, k) => <i key={x.id} className={k < i ? 'd' : ''} />)}</div>
    {err && <p className="pa-err">{err}</p>}<h1><Tx t={q.q} /></h1><ItemView key={q.id} q={q} v={v} set={(x) => { S.tap(); setV(x) }} verdict={res} />{res && <Feedback r={res} moved={q.kind === 'sort'} />}
    <div className="pa-row">{res ? <button type="button" className="pa-btn" disabled={busy} onClick={next}>التالي</button> : <button type="button" className="pa-btn" disabled={busy || !complete(q, v)} onClick={send}>تأكيد</button>}</div></>
}

function Write({ d, onSent, onLearn }: { d: St; onSent: () => void; onLearn: () => void }) {
  const W = d.write, redo = d.status === 'redo'
  const [p, setP] = useState<Record<string, string>>(d.parts), [topic, setTopic] = useState(d.topic ?? ''), [chk, setChk] = useState<string[]>([])
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false), [saved, setSaved] = useState(true), [model, setModel] = useState(false)
  // حفظ تلقائي بعد التوقف عن الكتابة، حتى لا يضيع شيء إن خرج الطالب
  const live = useRef({ p, topic, saved: true, stop: false })
  useEffect(() => { live.current.p = p; live.current.topic = topic; live.current.saved = saved }, [p, topic, saved])
  const save = useCallback(async () => { const l = live.current, at = l.p; if (l.saved || l.stop) return; try { await call({ action: 'save', station: d.id, parts: at, topic: l.topic }); if (l.p === at) setSaved(true) } catch { /* نحاول بعد قليل */ } }, [d.id])
  useEffect(() => { if (saved) return; const t = setTimeout(save, 1500); return () => clearTimeout(t) }, [p, topic, saved, save])
  useEffect(() => () => { save() }, [save])
  const put = (k: string, v: string) => { setP((x) => ({ ...x, [k]: v })); setSaved(false) }
  const short = W.fields.filter((f) => words(p[f.k] ?? '') < f.min), noEnd = W.fields.filter((f) => f.min >= 3 && f.k !== 'fix' && !short.includes(f) && !/[.؟!…]["»)]?\s*$/.test(p[f.k] ?? ''))
  const lost = d.carry.some((c) => !c.t), ready = !short.length && (!W.topics || !!topic) && chk.length === W.rubric.length && !lost
  const send = async () => { setBusy(true); setErr(''); live.current.stop = true; try { await call({ action: 'send', station: d.id, parts: p, topic }); onSent() } catch (e) { live.current.stop = false; setErr((e as Error).message) } finally { setBusy(false) } }
  const big = W.fields.find((f) => f.big)
  return <>
    <h1>{redo ? 'حسّن كتابتك' : W.prompt}</h1>
    {redo && <><section className="pa-read"><p><b>{d.marks?.length ? 'بقي أن تصلح:' : 'راجع هذه النقاط:'}</b></p>{W.rubric.filter((r) => !d.marks?.includes(r.k)).map((r) => <p key={r.k}>← {r.t}</p>)}{d.note && <p><b>معلمتك تقول:</b> {d.note}</p>}</section><p className="pa-note">{W.prompt}</p></>}
    {W.topics && <section className="wr-f"><b>الموضوع</b><div className="wr-topics">{W.topics.map((t) => <button key={t} type="button" aria-pressed={topic === t} onClick={() => { S.tap(); setTopic(t); setSaved(false) }}>{t}</button>)}</div></section>}
    {d.carry.length > 0 && <section className="wr-f"><b>ما كتبته من قبل{d.topic ? ` عن: ${d.topic}` : ''}</b>{lost ? <p className="pa-err">أكمل كتابتك في المحطات السابقة أولًا، فهذه المحطة تبني عليها.</p> : <Para parts={d.carry.map((c) => ({ r: pieceRole(c.k), t: c.t }))} />}</section>}
    {W.fields.map((f) => { const n = words(p[f.k] ?? ''), prev = f.k[0] === 'x' ? d.carry.find((c) => c.k === 's' + f.k[1]) : null; return (
      <label key={f.k} className="wr-f"><b>{f.label}</b>{prev?.t && <small>{PIECE[prev.k]}: «{prev.t}»</small>}<small>{f.hint}</small>{f.start && <em>{f.start} …</em>}
        <textarea rows={f.big ? 9 : 2} maxLength={3000} value={p[f.k] ?? ''} onChange={(e) => put(f.k, e.target.value)} spellCheck={false} autoCorrect="off" />
        <small>{n < f.min ? (n ? `عدد الكلمات: ${N(n)}، والمطلوب ${N(f.min)} على الأقل` : `المطلوب ${N(f.min)} كلمات على الأقل`) : noEnd.includes(f) ? 'أنهِ كلامك بعلامة ترقيم' : `عدد الكلمات: ${N(n)}`}</small></label>) })}
    {big && d.carry.length > 0 && !lost && !p[big.k] && <div className="pa-row"><button type="button" className="pa-btn g" onClick={() => put(big.k, d.carry.map((c) => c.t).join(' '))}>ضع أجزائي هنا لأرتّبها</button></div>}
    <section className="wr-f"><b>راجع قبل الإرسال</b><small>اقرأ ما كتبت، وضع صحًّا على ما تأكدت منه.</small><div className="wr-chk">{W.rubric.map((r) => { const on = chk.includes(r.k); return <button key={r.k} type="button" role="checkbox" aria-checked={on} onClick={() => { S.tap(); setChk(on ? chk.filter((x) => x !== r.k) : [...chk, r.k]) }}><i aria-hidden="true">{on ? '✓' : ''}</i>{r.t}</button> })}</div></section>
    {model && <section className="wr-f"><b>مثال</b><Para parts={W.model} /></section>}
    {err && <p className="pa-err">{err}</p>}
    <div className="pa-row"><button type="button" className="pa-btn" disabled={busy || !ready} onClick={send}>{busy ? 'يُرسل…' : 'أرسل إلى معلمتي'}</button><button type="button" className="pa-btn g" onClick={() => setModel(!model)}>{model ? 'أخفِ المثال' : 'أرني مثالًا'}</button><button type="button" className="pa-btn g" onClick={onLearn}>البطاقات</button></div>
    <p className="pa-note">{saved ? 'كتابتك محفوظة، ويمكنك أن تكملها لاحقًا.' : 'يُحفظ…'}</p>
  </>
}
