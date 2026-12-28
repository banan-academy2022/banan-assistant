/** 🖼️ «كلماتي بالإنجليزية»: يرى الصورة ويسمع الكلمة ← يختار ← يطابق ← يكتبها ← يضعها في جملة. وما أخطأ فيه يعود إليه في الدرس نفسه، ثم غدًا.
 *  مشترك بين الطالب وتجربة الطاقم. لا علامة ولا وقت. */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { player, toTop } from './readText'
import { TOPICS } from './vocabData'
import { LEVELS, WORDS, covers, kit, lessonName, topicOf } from './vocabKit'
import type { Kit } from './vocabKit'
import './readprog.css'
import './vocab.css'

export interface VLesson { id: string; w: string[] }
export interface VApi { done: (lesson: string, res: { w: string; ok: boolean }[]) => Promise<{ words?: number }>; ok?: () => void; win?: () => void }
type Kind = 'new' | 'hear' | 'read' | 'pairs' | 'spell' | 'gap' | 'sent'
interface Card { k: Kind; w: string; /** إعادة بعد خطأ: لا تُحسب، ولا تزيد على مرتين حتى لا يعلق */ again?: number; o?: string[]; ws?: string[] }
const mix = <T,>(a: T[]) => a.map((x) => ({ x, r: Math.random() })).sort((p, q) => p.r - q.r).map((y) => y.x)
const num = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])
const canSpell = (w: string) => /^[A-Za-z]{2,9}$/.test(w)
const gapRe = (w: string) => new RegExp(`(^|[^A-Za-z])${w}(?![A-Za-z])`, 'i')
const canGap = (w: string) => gapRe(w).test(WORDS.get(w)!.s)
const canSent = (w: string) => { const n = WORDS.get(w)!.s.split(' ').length; return n >= 3 && n <= 8 }
/** أربعة خيارات من الموضوع نفسه، وما تعلّمه منه أولًا */
const opts = (w: string, known: string[] = []) => { const all = topicOf(WORDS.get(w)!.t).w.map((x) => x[0]).filter((x) => x !== w), k = all.filter((x) => known.includes(x)); return mix([w, ...[...mix(k), ...mix(all.filter((x) => !k.includes(x)))].slice(0, 3)]) }
/** ترتيب الدرس: مراجعة ما حان موعده، ثم كلمتان كلمتان، ثم الكل مخلوطًا */
function plan(l: VLesson | null, due: string[]): Card[] {
  const out: Card[] = due.map((w, i): Card => ({ k: i % 3 === 2 ? (canSpell(w) ? 'spell' : canGap(w) ? 'gap' : 'read') : i % 3 ? 'read' : 'hear', w, o: opts(w) }))
  if (!l) return out
  const seen: string[] = []
  l.w.forEach((w, i) => { out.push({ k: 'new', w }); seen.push(w); if (i % 2 || i === l.w.length - 1) mix(seen.slice(-3)).slice(0, 2).forEach((x) => out.push({ k: 'hear', w: x, o: opts(x, seen) })) })
  out.push({ k: 'pairs', w: l.w[0], ws: l.w }, ...mix(l.w).map((w): Card => ({ k: 'read', w, o: opts(w, l.w) })))
  const sp = mix(l.w.filter(canSpell)).slice(0, 3), rest = l.w.filter((w) => !sp.includes(w)), g = mix([...rest, ...sp].filter(canGap)).slice(0, 2), s = mix(l.w.filter((w) => canSent(w) && !g.includes(w))).slice(0, 2)
  return [...out, ...sp.map((w): Card => ({ k: 'spell', w })), ...g.map((w): Card => ({ k: 'gap', w, o: opts(w, l.w) })), ...s.map((w): Card => ({ k: 'sent', w }))]
}
const Ear = ({ on, big }: { on: () => void; big?: boolean }) => <button type="button" className={'rp-ear' + (big ? ' big' : '')} aria-label="اسمع" onClick={on}><svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" /><path d="M16.500 8.500a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12" /></svg></button>
const Slow = ({ on }: { on: () => void }) => <button type="button" className="vc-slow" onClick={on}>اسمعها على مهل</button>
const topicsOf = (ws: string[]) => ws.map((w) => WORDS.get(w)!.t)
function useKit(topics: string[], voice?: string) {
  const P = useMemo(() => player(), []), key = [...new Set(topics)].join(), [K, setK] = useState<Kit | null>(null), [err, setErr] = useState('')
  useEffect(() => { let on = true; kit(key.split(',').filter(Boolean), P).then((k) => { if (on) setK(k) }).catch(() => { if (on) setErr('تعذّر تنزيل الصور والأصوات. تأكد من الإنترنت وحاول مرة أخرى.') }); return () => { on = false; P.stop() } }, [key, P, voice])
  return { K, err, P }
}

export function VocabPlay({ l, due, api, onExit, onAlbum, voice }: { l: VLesson | null; due: string[]; api: VApi; onExit: () => void; onAlbum?: () => void; /** يتغيّر أثناء التجربة، فتُحمَّل أصواته دون أن يعود الدرس إلى أوله */ voice?: string }) {
  const D = useMemo(() => due.filter((w) => WORDS.has(w)), [due]), { K, err } = useKit([...topicsOf(D), ...(l ? topicsOf(l.w) : [])], voice)
  const [Q, setQ] = useState<Card[]>(() => plan(l, D)), [i, setI] = useState(-1), M = useRef(new Map<string, [number, number]>()), [fin, setFin] = useState<'' | 'wait' | 'ok' | 'err'>(''), [total, setTotal] = useState(0), size = useMemo(() => Q.filter((c) => !c.again).length, [Q])
  const send = async () => { setFin('wait'); try { const r = await api.done(l?.id ?? 'review', [...M.current].map(([w, [n, bad]]) => ({ w, ok: bad === 0 || (n >= 3 && bad === 1) }))); setTotal(r.words ?? 0); setFin('ok'); api.win?.() } catch { setFin('err') } }
  const next = () => { toTop(); if (i + 1 < Q.length) setI(i + 1); else send() }
  /** أول جواب على البطاقة هو الذي يُحسب، والخطأ يعود بعد بطاقتين */
  const mark = (w: string, ok: boolean, c: Card) => { if (ok) api.ok?.(); if (!c.again) { const m = M.current.get(w) ?? [0, 0]; M.current.set(w, [m[0] + 1, m[1] + (ok ? 0 : 1)]) }
    if (!ok && !'pairs spell sent'.includes(c.k) && (c.again ?? 0) < 2) setQ((q) => { const at = Math.min(q.length, i + 3); return [...q.slice(0, at), { ...c, again: (c.again ?? 0) + 1, o: c.o && mix(c.o) }, ...q.slice(at)] }) }
  const c = Q[i], at = c ? Q.slice(0, i + 1).filter((x) => !x.again).length : 0
  const wrap = (x: ReactNode) => <div className="rp vc"><header className="rp-top"><button type="button" onClick={onExit}>→ رجوع</button><span className="vc-bar" role="img" aria-label={`${at} من ${size}`}><i style={{ width: `${fin ? 100 : (Math.max(0, at - 1) / Math.max(1, size)) * 100}%` }} /></span><b>{lessonName(l?.id ?? 'review')}</b></header><main>{x}</main></div>
  if (err) return wrap(<div className="rp-c"><p className="rp-err">{err}</p><button type="button" className="rp-go" onClick={onExit}>رجوع</button></div>)
  if (!K) return wrap(<div className="rp-c"><p>لحظة، نجهّز الصور والأصوات…</p></div>)
  if (fin) return wrap(fin === 'wait' ? <div className="rp-c"><p>لحظة…</p></div> : fin === 'err' ? <div className="rp-c"><p className="rp-err">لم يُحفظ درسك. تأكد من الإنترنت.</p><button type="button" className="rp-go" onClick={send}>حاول مرة أخرى</button></div>
    : <div className="rp-c rp-end"><h1>أحسنت!</h1><p>{l ? `تعلّمت اليوم ${l.w.length === 5 ? 'خمس كلمات جديدة' : l.w.length === 4 ? 'أربع كلمات جديدة' : `${num(l.w.length)} كلمات جديدة`}. اضغط أي صورة لتسمعها مرة أخرى.` : 'راجعت كلماتك.'}</p><div className="vc-grid">{(l?.w ?? D).map((w) => <Tile key={w} w={w} K={K} onClick={() => K.say(w)} />)}</div>
      {total > 0 && <p>في ألبومك الآن <b>{num(total)}</b> {total >= 3 && total <= 10 ? 'كلمات' : 'كلمة'}.</p>}<div className="rp-row"><button type="button" className="rp-go" onClick={onExit}>إلى مهامي</button>{onAlbum && <button type="button" className="rp-low" onClick={onAlbum}>ألبوم كلماتي</button>}</div></div>)
  if (i < 0) return wrap(<div className="rp-c"><h1>{lessonName(l?.id ?? 'review')}</h1>{l && <><p className="vc-en" dir="ltr">{topicOf(WORDS.get(l.w[0])!.t).en}</p><div className="vc-peek">{l.w.map((w) => <img key={w} src={K.pic(w)} alt="" />)}</div></>}<p className="rp-tip">{l ? (D.length ? 'نتذكّر كلمات سابقة، ثم نتعلّم كلمات جديدة.' : 'سترى الصورة وتسمع الكلمة، ثم تلعب بها.') : 'نتذكّر كلمات تعلّمتها من قبل.'} ارفع صوت الجهاز.</p><button type="button" className="rp-go" onClick={() => { if (Q[0]) next(); else onExit() }}>ابدأ</button></div>)
  const p = { key: `${i}`, c, K, next, mark }
  return wrap(<>{i === 0 && D.length > 0 && l && <p className="vc-tag">نتذكّر أولًا</p>}{c.k === 'new' ? <New {...p} /> : c.k === 'hear' || c.k === 'read' || c.k === 'gap' ? <Pick {...p} /> : c.k === 'pairs' ? <Pairs {...p} /> : c.k === 'spell' ? <Spell {...p} /> : <Sentence {...p} />}</>)
}
interface CP { c: Card; K: Kit; next: () => void; mark: (w: string, ok: boolean, c: Card) => void }
const Tile = ({ w, K, onClick, on, dim }: { w: string; K: Kit; onClick: () => void; on?: boolean; dim?: boolean }) => <button type="button" className={'vc-tile' + (on ? ' on' : '')} disabled={dim} onClick={onClick}><img src={K.pic(w)} alt="" /><b dir="ltr">{w}</b></button>
const useSay = (f: () => void) => { useEffect(() => { const t = setTimeout(f, 300); return () => clearTimeout(t) }, []) } // eslint-disable-line react-hooks/exhaustive-deps

/** كلمة جديدة: الصورة والصوت والمعنى، ثم الجملة */
function New({ c, K, next }: CP) {
  const x = WORDS.get(c.w)!, [two, setTwo] = useState(false); useSay(() => K.say(c.w))
  return <div className="rp-c"><p className="rp-do">{two ? 'اسمع الجملة، ثم قُلها بصوتك' : 'انظر واسمع، ثم قُل الكلمة بصوتك'}</p>
    <button type="button" className="vc-card" onClick={() => (two ? K.line(c.w) : K.say(c.w))} aria-label={`اسمع ${c.w}`}><img src={K.pic(c.w)} alt="" /><b dir="ltr">{c.w}</b><small>{x.ar}</small></button>
    {two ? <div className="vc-line"><Ear on={() => K.line(c.w)} /><p dir="ltr"><Bold s={x.s} w={c.w} /></p><small>{x.sar}</small></div> : <Ear big on={() => K.say(c.w)} />}
    <Slow on={() => (two ? K.line(c.w, true) : K.say(c.w, true))} />
    <button type="button" className="rp-go" onClick={() => { if (two) next(); else { setTwo(true); K.line(c.w) } }}>{two ? 'التالي' : 'قُلتها، أرني جملة'}</button></div>
}
const Bold = ({ s, w }: { s: string; w: string }) => { const m = s.match(gapRe(w)); if (!m) return <>{s}</>; const a = m.index! + m[1].length; return <>{s.slice(0, a)}<b>{s.slice(a, a + w.length)}</b>{s.slice(a + w.length)}</> }
/** يسمع فيختار الصورة، أو يرى الصورة فيختار الكلمة، أو يكمل الجملة */
function Pick({ c, K, next, mark }: CP) {
  const [a, setA] = useState(''), x = WORDS.get(c.w)!, hear = c.k === 'hear', gap = c.k === 'gap', play = () => (gap ? K.line(c.w) : K.say(c.w)); useSay(() => { if (hear) play() })
  const go = (w: string) => { if (a) return; setA(w); mark(c.w, w === c.w, c); setTimeout(play, w === c.w ? 150 : 350) }
  return <div className="rp-c"><p className="rp-do">{hear ? 'اسمع الكلمة، ثم اختر صورتها' : gap ? 'انظر إلى الصورة، وأكمل الجملة' : 'ما هذه؟ اختر الكلمة'}</p>
    {hear ? <><Ear big on={() => K.say(c.w)} /><Slow on={() => K.say(c.w, true)} /></> : <img className="vc-pic" src={K.pic(c.w)} alt="" />}
    {gap && <p className="vc-gap" dir="ltr">{a ? <Bold s={x.s} w={c.w} /> : x.s.replace(gapRe(c.w), '$1_____')}</p>}
    <div className={'vc-opts' + (hear ? ' pics' : '')} dir="ltr">{c.o!.map((w) => <button key={w} type="button" disabled={!!a} className={!a ? '' : w === c.w ? 'ok' : w === a ? 'no' : 'dim'} onClick={() => go(w)} aria-label={hear ? `الصورة ${num(c.o!.indexOf(w) + 1)}` : undefined}>{hear ? <img src={K.pic(w)} alt="" /> : w}{hear && a && (w === c.w || w === a) && <small>{w}</small>}</button>)}</div>
    {a && <><div className={'rp-say ' + (a === c.w ? 'ok' : 'no')} role="status">{a === c.w ? 'صحيح، ' : 'انظر واسمع: '}<bdi>{c.w}</bdi> {x.ar}</div><button type="button" className="rp-go" onClick={next}>التالي</button></>}</div>
}
/** يطابق كل صورة بكلمتها */
function Pairs({ c, K, next, mark }: CP) {
  const [A, B] = useMemo(() => [mix(c.ws!), mix(c.ws!)], [c]), [p, setP] = useState(''), [ok, setOk] = useState<string[]>([]), [bad, setBad] = useState(''), miss = useRef(new Set<string>()), t = useRef(0)
  useEffect(() => () => clearTimeout(t.current), [])
  const word = (w: string) => { if (!p) { K.say(w); return } if (w === p) { K.say(w); mark(w, !miss.current.has(w), c); setOk([...ok, w]); setP('') } else { miss.current.add(p); setBad(w); clearTimeout(t.current); t.current = window.setTimeout(() => setBad(''), 600) } }
  const all = ok.length === c.ws!.length
  return <div className="rp-c"><p className="rp-do">{all ? 'طابقتها كلها' : p ? 'والآن اضغط كلمتها' : 'اضغط صورة، ثم اضغط كلمتها'}</p>
    <div className="vc-pairs"><div>{A.map((w) => <button key={w} type="button" className={(p === w ? 'on ' : '') + (ok.includes(w) ? 'ok' : '')} disabled={ok.includes(w)} aria-label={`الصورة ${num(A.indexOf(w) + 1)}`} aria-pressed={p === w} onClick={() => setP(w)}><img src={K.pic(w)} alt="" /></button>)}</div><div dir="ltr">{B.map((w) => <button key={w} type="button" className={(bad === w ? 'no ' : '') + (ok.includes(w) ? 'ok' : '')} disabled={ok.includes(w)} onClick={() => word(w)}>{w}</button>)}</div></div>
    {all && <button type="button" className="rp-go" onClick={next}>التالي</button>}</div>
}
/** يكتب الكلمة من حروفها، وأول حرف موجود */
function Spell({ c, K, next, mark }: CP) {
  const w = c.w, T = useMemo(() => { const l = [...w.slice(1)]; let m = mix(l); for (let i = 0; i < 5 && l.length > 1 && m.join('') === l.join(''); i++) m = mix(l); return m }, [w]), [put, setPut] = useState<number[]>([]), [st, setSt] = useState<'' | 'ok' | 'no'>(''), first = useRef(true); useSay(() => K.say(w))
  const now = w[0] + put.map((k) => T[k]).join('')
  const tap = (k: number) => { const l = [...put, k]; setPut(l); if (l.length === T.length) { const ok = w[0] + l.map((q) => T[q]).join('') === w; setSt(ok ? 'ok' : 'no'); if (first.current) { first.current = false; mark(w, ok, c) } K.say(w) } }
  return <div className="rp-c"><p className="rp-do">اكتب الكلمة: اضغط الحروف بالترتيب</p><div className="vc-two"><img className="vc-pic s" src={K.pic(w)} alt="" /><Ear on={() => K.say(w)} /></div>
    <div className={'vc-word ' + st} dir="ltr" role="status" aria-label={now}>{[...w].map((_, k) => <i key={k}>{now[k] ?? ''}</i>)}</div>
    <div className="rp-tiles s" dir="ltr">{T.map((t, k) => <button key={k} type="button" disabled={put.includes(k) || !!st} onClick={() => tap(k)}>{t}</button>)}</div>
    {st === 'no' && <div className="rp-say no" role="status">الصحيح: <bdi>{w}</bdi></div>}
    {st === 'ok' ? <button type="button" className="rp-go" onClick={next}>التالي</button> : st === 'no' ? <button type="button" className="rp-go" onClick={() => { setPut([]); setSt('') }}>اكتبها مرة أخرى</button> : <button type="button" className="rp-low" disabled={!put.length} onClick={() => setPut(put.slice(0, -1))}>امسح آخر حرف</button>}</div>
}
/** يسمع الجملة ويرتّب كلماتها */
function Sentence({ c, K, next, mark }: CP) {
  const x = WORDS.get(c.w)!, W = useMemo(() => x.s.split(' '), [x]), T = useMemo(() => mix(W), [W]), [put, setPut] = useState<number[]>([]), [st, setSt] = useState<'' | 'ok' | 'no'>(''), first = useRef(true); useSay(() => K.line(c.w))
  const tap = (k: number) => { const l = [...put, k]; setPut(l); if (l.length === W.length) { const ok = l.map((q) => T[q]).join(' ') === x.s; setSt(ok ? 'ok' : 'no'); if (first.current) { first.current = false; mark(c.w, ok, c) } K.line(c.w) } }
  return <div className="rp-c"><p className="rp-do">اسمع الجملة، ثم رتّب كلماتها</p><div className="vc-two"><img className="vc-pic s" src={K.pic(c.w)} alt="" /><Ear on={() => K.line(c.w, true)} /></div><p>{x.sar}</p>
    <div className={'rp-slot s ' + st} dir="ltr" aria-live="polite">{put.map((k) => T[k]).join(' ') || '…'}</div><div className="rp-tiles s" dir="ltr">{T.map((t, k) => <button key={k} type="button" disabled={put.includes(k) || !!st} onClick={() => tap(k)}>{t}</button>)}</div>
    {st === 'no' && <div className="rp-say no" role="status"><bdi>{x.s}</bdi></div>}
    {st === 'ok' ? <button type="button" className="rp-go" onClick={next}>التالي</button> : st === 'no' ? <button type="button" className="rp-go" onClick={() => { setPut([]); setSt('') }}>رتّبها مرة أخرى</button> : <button type="button" className="rp-low" disabled={!put.length} onClick={() => setPut(put.slice(0, -1))}>أرجع آخر كلمة</button>}</div>
}

/** أول مرة: ٦ كلمات من كل مستوى، ويقف عند أول مستوى لا يعرف أكثره */
export function VocabPlace({ onDone, onExit }: { onDone: (level: number) => Promise<void>; onExit: () => void }) {
  const [lv, setLv] = useState(0), [fin, setFin] = useState(''), wrap = (x: ReactNode) => <div className="rp vc"><header className="rp-top"><button type="button" onClick={onExit}>→ رجوع</button><b>من أين نبدأ؟</b></header><main>{x}</main></div>
  const end = async (n: number) => { setFin('wait'); try { await onDone(n); setFin('ok') } catch (e) { setFin((e as Error).message || 'تعذّر الحفظ. حاول مرة أخرى.') } }
  if (fin) return wrap(<div className="rp-c rp-end">{fin === 'wait' ? <p>لحظة…</p> : fin === 'ok' ? <><h1>عرفنا من أين نبدأ</h1><p>كلماتك الأولى جاهزة في مهامك.</p></> : <p className="rp-err">{fin}</p>}{fin !== 'wait' && <button type="button" className="rp-go" onClick={onExit}>إلى مهامي</button>}</div>)
  if (!lv) return wrap(<div className="rp-c"><h1>كلماتي بالإنجليزية</h1><p className="rp-tip">تسمع كلمة وتختار صورتها، حتى نعرف من أين نبدأ. ليس امتحانًا، ولا علامة عليه. وإذا لم تعرف فاضغط «لا أعرفها». ارفع صوت الجهاز.</p><button type="button" className="rp-go" onClick={() => setLv(1)}>ابدأ</button></div>)
  return wrap(<PlaceLevel key={lv} lv={lv} onEnd={(ok) => { if (ok && lv < 4) setLv(lv + 1); else end(lv) }} />)
}
function PlaceLevel({ lv, onEnd }: { lv: number; onEnd: (ok: boolean) => void }) {
  const Q = useMemo(() => mix(TOPICS.filter((t) => t.lv === lv && t.id !== 'days' && t.id !== 'colours')).slice(0, 6).map((t) => { const w = mix(t.w)[0][0]; return { w, o: opts(w) } }), [lv]), { K, err } = useKit(topicsOf(Q.map((q) => q.w))), [i, setI] = useState(0), R = useRef(0), q = Q[i]
  useEffect(() => { if (!K) return; const t = setTimeout(() => K.say(q.w), 350); return () => clearTimeout(t) }, [K, q.w])
  const go = (w: string) => { if (w === q.w) R.current++; if (i + 1 - R.current >= 2) onEnd(false); else if (i + 1 < Q.length) setI(i + 1); else onEnd(true) }
  if (err) return <p className="rp-err">{err}</p>
  if (!K) return <div className="rp-c"><p>لحظة، نجهّز الصور والأصوات…</p></div>
  return <div className="rp-c"><p className="rp-do">اسمع الكلمة، ثم اختر صورتها</p><Ear big on={() => K.say(q.w)} /><div className="vc-opts pics" dir="ltr">{q.o.map((w, k) => <button key={w} type="button" aria-label={`الصورة ${num(k + 1)}`} onClick={() => go(w)}><img src={K.pic(w)} alt="" /></button>)}</div><button type="button" className="rp-low" onClick={() => go('')}>لا أعرفها</button></div>
}

/** ألبوم الكلمات: مواضيع بصورها. ما لم يتعلّمه بعد يظهر «؟». وعند الطاقم كل الكلمات مفتوحة */
export function VocabAlbum({ words, onExit, title = 'ألبوم كلماتي', bare }: { words: string[] | null; onExit?: () => void; title?: string; bare?: boolean }) {
  const [t, setT] = useState(''), [C, setC] = useState<Record<string, string>>({}), have = (w: string) => !words || words.includes(w)
  useEffect(() => { covers().then(setC).catch(() => {}) }, [])
  const body = t ? <AlbumTopic key={t} id={t} have={have} /> : <>{!bare && <p className="rp-tip">اضغط موضوعًا، ثم اضغط أي صورة لتسمعها.{words ? ` عندك ${num(words.length)} من ${num(WORDS.size)} كلمة.` : ''}</p>}
    {LEVELS.map((n, i) => <section key={n} className="vc-lv"><h2>{num(i + 1)}. {n}</h2><div className="vc-topics">{TOPICS.filter((x) => x.lv === i + 1).map((x) => { const k = x.w.filter((w) => have(w[0])).length; return <button key={x.id} type="button" className={k ? '' : 'off'} onClick={() => { setT(x.id); if (!bare) toTop() }}>{C[x.id] && <img src={C[x.id]} alt="" />}<b>{x.ar}</b><small>{words ? `${num(k)} من ${num(x.w.length)}` : `${num(x.w.length)} كلمات`}</small></button> })}</div></section>)}</>
  if (bare) return <div className="vc">{t && <button type="button" className="btn btn-ghost btn-sm" onClick={() => setT('')}>→ كل المواضيع</button>}{body}</div>
  return <div className="rp vc"><header className="rp-top"><button type="button" onClick={() => (t ? setT('') : onExit?.())}>→ رجوع</button><span /><b>{t ? topicOf(t).ar : title}</b></header><main>{body}</main></div>
}
function AlbumTopic({ id, have }: { id: string; have: (w: string) => boolean }) {
  const T = topicOf(id), { K, err } = useKit([id]), [w, setW] = useState(''), x = w ? WORDS.get(w)! : null
  if (err) return <p className="rp-err">{err}</p>
  if (!K) return <p>لحظة…</p>
  return <div className="rp-c"><p className="vc-en" dir="ltr">{T.en}</p><div className="vc-grid">{T.w.map(([v]) => have(v) ? <Tile key={v} w={v} K={K} on={w === v} onClick={() => { setW(v); K.say(v) }} /> : <span key={v} className="vc-tile lock" aria-label="كلمة لم تتعلّمها بعد">؟</span>)}</div>
    {x && <div className="vc-line low"><Ear on={() => K.line(w)} /><p dir="ltr"><Bold s={x.s} w={w} /></p><small>{x.ar}: {x.sar}</small></div>}</div>
}
