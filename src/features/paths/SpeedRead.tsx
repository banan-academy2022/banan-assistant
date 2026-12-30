/** القراءة بالصوت (نص الدرس وبرنامج القراءة): يتدرّب (يسمع النص أو أي كلمة)، ثم اختبار القراءة السريعة (تتلوّن الكلمات ويتوقف بعد ٥ أخطاء)، ثم يرسل إلى معلمته. */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isErr } from './readAlign'
import type { Out } from './readAlign'
import { loadOwn, MIC, ownEar } from './readEar'
import { player, refOf, result, spread, tokens, voices } from './readText'
import type { Read, Voices } from './readText'
import { bare, hush, speak, whenVoice } from './speech'

const TRIES = 3, ar = (x: number | string) => String(x).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]), clock = (x: number) => ar(`${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`)
type Phase = 'learn' | 'load' | 'on' | 'wait' | 'end'
export interface SpeedOpt { /** الأخطاء المسموحة */ lim?: number; /** ثوانٍ لكل كلمة */ pace?: number; /** بلا تدريب قبله: كلمات درس تعلّمها للتو */ quick?: boolean; /** كلمات مفردة */ lone?: boolean; /** برنامج القراءة: «اقرأ لي أولًا»، والكلمة التي لا يعرفها يضغطها فيسمعها، قبل القراءة وأثناءها */ hint?: string; aid?: boolean; /** محاولة واحدة بلا مراجعة: لفحص البداية */ once?: boolean; /** يسمع الكلمة من أصوات البرنامج */ say?: (w: string) => void; /** لا يُرسل شيء، والزر «التالي» */ local?: boolean; log?: (m: string) => void; onWin?: () => void }
export function ReadJob({ text, en, title, note, onPlain, onSend, lim: LIM = 5, pace, quick, lone, aid, hint, once, say, local, log: pilotLog = () => {}, onWin }: SpeedOpt & { text: string; en: boolean; title: string; note: React.ReactNode; /** المحرّك لا يعمل على هذا الجهاز: تسجيل عادي */ onPlain: () => void; onSend: (b: Blob | null, secs: number, r: Read) => Promise<void> }) {
  const T = useMemo(() => tokens(text), [text]), P = useMemo(() => player(), []), max = Math.max(40, Math.round(T.length * (pace ?? (en ? 0.91 : 1))))
  const [ph, setPh] = useState<Phase>('learn'), [v, setV] = useState<Voices | null | undefined>(undefined), [dev, setDev] = useState(false), [slow, setSlow] = useState(false), [play, setPlay] = useState(false), [cur, setCur] = useState(-1), [w, setW] = useState<number | null>(null)
  const [dl, setDl] = useState(0), [out, setOut] = useState<Out[]>([]), [reach, setReach] = useState(0), [sec, setSec] = useState(0), [tries, setTries] = useState(0), [r, setR] = useState<Read | null>(null), [url, setUrl] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [fresh, setNew] = useState(false)
  const ear = useRef<Awaited<ReturnType<typeof ownEar>> | null>(null), help = useRef(new Set<number>()), hush1 = useRef(0), live = useRef(false), got = useRef<{ out: Out[]; reach: number }>({ out: [], reach: 0 }), t0 = useRef(0), tail = useRef(0), at = useRef(0), want = useRef(false), box = useRef<HTMLElement>(null), blob = useRef<Blob | null>(null)
  useEffect(() => { if (say) setV(null); else voices(text, en).then(setV); loadOwn(setDl, en).catch(() => {}); return () => { want.current = false; live.current = false; P.stop(); hush(); clearTimeout(tail.current); clearTimeout(hush1.current); ear.current?.stop() } }, [text, en, P]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (v === null && en && !say) return whenVoice(setDev) }, [v, en, say])
  const halt = useCallback(() => { P.stop(); hush(); setPlay(false); setCur(-1) }, [P])
  const first = (n: number) => T.find((t) => t.line === n)!.i
  const hear = (s: boolean) => { setW(null); setPlay(true); if (v) P.all(v, s ? 0.72 : 1, (l, k) => { if (l < 0) { setPlay(false); setCur(-1) } else setCur(k < 0 ? -1 : first(l) + k) }); else speak([text], s ? 0.62 : 0.9, (i) => { if (i < 0) setPlay(false) }, () => setPlay(false)) }
  const clip = (i: number) => { const t = T[i]; if (say) return say(t.w); const c = v?.lines[t.line].w[t.at]; if (v && c) P.clip(v.wsrc[t.line], c, 0.9); else if (v?.lines[t.line].t[t.at]) P.clip(v.src[t.line], v.lines[t.line].t[t.at]!, 0.85, true); /* لا قطعة مفردة لها */
    else if (en && dev) speak([bare(t.w)], 0.75) }
  /** كلمة بلا صوت: آية كريمة. لا تُقرأ بصوت آلي */
  const holy = (i: number) => !en && !!v && !v.lines[T[i].line].w[T[i].at] && !v.lines[T[i].line].t[T[i].at]
  const word = (i: number) => { halt(); setW(i); clip(i) }
  /** أثناء القراءة: تسكت الأذن حتى تنتهي الكلمة، ووقتها لا يُحسب عليه */
  const ask = (i: number) => {
    if (!live.current || hush1.current) return
    const t = T[i], c = v?.lines[t.line].w[t.at] ?? v?.lines[t.line].t[t.at], ms = c ? Math.round(((c[1] - c[0]) / 0.85 + 0.75) * 1000) : 1600
    help.current.add(i); setW(i); ear.current?.mute(true); clip(i); clearTimeout(tail.current); t0.current += ms
    hush1.current = window.setTimeout(() => { hush1.current = 0; ear.current?.mute(false); setW(null); if (live.current && at.current >= T.length - 2) tail.current = window.setTimeout(() => finish('done'), 5000) }, ms)
  }
  useEffect(() => { if (cur >= 0 || (ph === 'on' && reach > 0)) box.current?.querySelector('.now')?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, [cur, reach, ph])
  const finish = async (why: Read['why']) => {
    if (!live.current) return; live.current = false; clearTimeout(tail.current); clearTimeout(hush1.current); hush1.current = 0; const secs = Math.min(max, (Date.now() - t0.current) / 1000), n = tries + 1; setPh('wait')
    const u = await ear.current?.stop() ?? null, f = ear.current?.final(), a = f ? spread(T, f.out, f.reach) : got.current; ear.current = null
    // قد يصحّح السماع الأخير خطأ ظهر أثناء القراءة
    const x = result(a.out, a.reach, { why, tries: n, secs: Math.max(1, Math.round(secs)) }); if (x.bad.length > LIM) x.why = 'errs'; else if (x.why === 'errs') x.why = 'user'
    if (help.current.size) x.help = [...help.current].sort((p, q) => p - q)
    blob.current = u ? await fetch(u).then((q) => q.blob()).catch(() => null) : null
    setOut(a.out); setReach(a.reach); setR(x); setUrl(u ?? ''); setTries(n); if (once) { await onSend(null, x.secs, x); return } setPh('end'); window.scrollTo(0, 0); if (x.why === 'done') onWin?.()
  }
  const go = async () => {
    halt(); setW(null); setErr(''); setOut([]); setReach(0); setSec(0); setR(null); at.current = 0; help.current.clear(); got.current = { out: [], reach: 0 }; if (url) URL.revokeObjectURL(url); setUrl(''); setPh('load'); want.current = true; const t = Date.now()
    try { await loadOwn(setDl, en) } catch { pilotLog('اختبار القراءة السريعة: لم يعمل المحرّك على هذا الجهاز'); if (want.current) onPlain(); return }
    if (!want.current) return
    if (Date.now() - t > 3000) { setPh('learn'); setNew(true); return } // نزل المحرّك للتو: لا نفاجئه ببدء التسجيل
    halt()
    try {
      const e = await ownEar({ ref: refOf(T), en, lone, full: T.flatMap((t) => t.say.map(() => t.w)), onFail: (m) => { pilotLog(`اختبار القراءة السريعة: ${m}`); if (live.current) finish('user') }, onOut: (o, n) => {
        if (!live.current) return; const a = spread(T, o, n); got.current = a; setOut(a.out); setReach(a.reach)
        if (a.out.filter((x) => isErr(x.st)).length > LIM) return finish('errs')
        if (a.reach === at.current) return; at.current = a.reach; clearTimeout(tail.current)
        if (a.reach >= T.length - 2 && !hush1.current) tail.current = window.setTimeout(() => finish('done'), a.reach >= T.length ? 1800 : 4000) } }) // آخر كلمة قد تُقال بصوت خافت
      if (!want.current) { e.stop(); return }
      ear.current = e; t0.current = Date.now(); live.current = true; setPh('on')
    } catch (e) { const m = (e as Error).message; pilotLog(`اختبار القراءة السريعة: ${m}`); setErr(m === MIC ? 'اسمح للموقع باستعمال الميكروفون: اضغط «سماح / Allow» عندما يسألك المتصفح، ثم حاول مرة أخرى.' : 'لم يبدأ الاختبار. حاول مرة أخرى.'); setPh('learn') }
  }
  useEffect(() => { if (ph !== 'on') return; const i = setInterval(() => { const s = (Date.now() - t0.current) / 1000; setSec(s); if (s >= max) finish('time') }, 250); return () => clearInterval(i) })
  const send = async () => { if ((!blob.current && !local) || !r) return; setBusy(true); setErr(''); try { await onSend(blob.current, r.secs, r) } catch (e) { setErr((e as Error).message); setBusy(false) } }
  const again = () => { P.stop(); setPh('learn'); setR(null); setOut([]); setW(null); window.scrollTo(0, 0) }
  const errs = out.filter((o) => isErr(o.st)).length, bad = r?.bad.map((x) => x.i) ?? [], har = ph === 'end' && quick && lone ? T.filter((t) => t.i < reach && out[t.i]?.har !== undefined).map((t) => t.i) : []
  const good = !!r && (r.why === 'done' || (r.why === 'user' && r.reach >= T.length - (T.length > 12 ? 3 : 1))), left = TRIES - tries, may = !!r && (local || !!blob.current) && r.reach > 0 && (good || left <= 0)
  const body = <article className={'pa-read ln rd ' + ph + (quick && lone ? ' big' : '')} dir={en ? 'ltr' : 'rtl'} lang={en ? 'en' : 'ar'} ref={box}>{[...new Set(T.map((t) => t.line))].map((l) => <p key={l}>{T.filter((t) => t.line === l).map((t) => {
    const s = out[t.i]?.st, on = t.i < reach, c = (ph === 'on' || ph === 'wait') ? (on && s === 'ok' ? ' ok' : on && s && isErr(s) ? ' bad' : '') + (ph === 'on' && t.i === reach ? ' now' : '') + (aid && w === t.i ? ' sel' : '') : ph === 'end' ? (bad.includes(t.i) || har.includes(t.i) ? ' bad' : '') : (cur === t.i ? ' now' : '') + (w === t.i ? ' sel' : '')
    return (((!quick || aid) && (ph === 'learn' || ph === 'load')) || ph === 'end' || (aid && ph === 'on')) && t.say.length ? <Fragment key={t.i}><button type="button" className={'ln-w' + c} onClick={() => (ph === 'on' ? ask(t.i) : word(t.i))}>{t.w}</button>{' '}</Fragment> : <Fragment key={t.i}><span className={'ln-w' + c}>{t.w}</span>{' '}</Fragment> })}</p>)}</article>
  const card = w !== null && <div className="ln-card" role="status"><div dir={en ? 'ltr' : 'rtl'}><b>{bare(T[w].w)}</b></div>{holy(w) ? <small>هذه آية كريمة. اسمعها من معلمتك.</small> : null}<div className="ln-row">{holy(w) ? <span /> : <button type="button" onClick={() => clip(w)}>اسمعها مرة أخرى</button>}<button type="button" onClick={() => { P.stop(); setW(null) }}>إغلاق</button></div></div>
  if (ph === 'on' || ph === 'wait') return <><div className="rd-top" aria-live="polite"><b>{ph === 'wait' ? 'لحظة' : 'اقرأ الآن'}</b><span>{clock(Math.max(0, max - sec))}</span><span>الأخطاء {ar(errs)} من {ar(LIM)}</span></div>{aid && ph === 'on' && <p className="rd-aid">لا تعرف كلمة؟ اضغط عليها لتسمعها، ثم أكمل القراءة.</p>}{body}<div className="pa-row pa-stick"><button type="button" className="pa-btn" disabled={ph === 'wait'} onClick={() => finish('user')}>انتهيت</button></div></>
  if (ph === 'end' && r) return <>
    <h1>{good ? 'أحسنت، أنهيت النص' : r.why === 'errs' ? 'توقّفنا قليلًا' : r.why === 'time' ? 'انتهى الوقت' : 'لم تكمل النص'}</h1>
    <p className="pa-note">{good ? har.length && !bad.length ? `الحروف صحيحة. انتبه إلى حركات الكلمات الملوّنة: اضغطها لتسمعها، ثم ${tries < 2 ? 'أعد القراءة' : 'أكمل'}.` : bad.length || har.length ? `اضغط الكلمات الملوّنة لتسمعها، ثم ${local ? 'أكمل' : 'أرسل قراءتك'}.` : local ? 'قراءتك صحيحة.' : 'أرسل قراءتك إلى معلمتك.' : r.why === 'errs' ? 'كثرت الأخطاء. اضغط الكلمات الملوّنة لتسمعها، ثم حاول مرة أخرى.' : r.why === 'time' ? 'تدرّب على النص مرة أخرى، ثم حاول.' : 'اقرأ النص كله، ثم اضغط «انتهيت».'}{may && !good && !local ? ' ويمكنك أن ترسلها الآن لتساعدك معلمتك.' : ''}</p>
    {url && may && !local && <audio controls src={url} style={{ width: '100%' }} />}
    {body}{err && <p className="pa-err">{err}</p>}
    <div className="ln-foot">{card}<div className="pa-row">{good && may && har.length > 0 && tries < 2 ? <><button type="button" className="pa-btn" onClick={again}>أعد القراءة</button><button type="button" className="pa-btn g" disabled={busy} onClick={send}>{busy ? 'لحظة…' : local ? 'أكمل' : 'أرسل إلى معلمتي'}</button></> : good && may ? <><button type="button" className="pa-btn" disabled={busy} onClick={send}>{busy ? 'لحظة…' : local ? 'التالي' : 'أرسل إلى معلمتي'}</button><button type="button" className="pa-btn g" disabled={busy} onClick={again}>أعد القراءة</button></> : <><button type="button" className="pa-btn" disabled={busy} onClick={again}>تدرّب وحاول مرة أخرى</button>{may && <button type="button" className="pa-btn g" disabled={busy} onClick={send}>{busy ? 'لحظة…' : local ? 'أكمل الدرس' : 'أرسل إلى معلمتي'}</button>}</>}</div></div></>
  const can = !!v || dev
  return <>
    <h1>{title}</h1>{note}
    <p className="pa-note">{hint && can ? hint : aid ? (can ? 'هل تريد أن نقرأ لك أولًا؟ اضغط «اقرأ لي أولًا». وأي كلمة لا تعرفها اضغط عليها لتسمعها، ثم ابدأ القراءة بصوتك.' : 'خذ نفسًا، ثم اضغط «ابدأ القراءة» واقرأ بصوت واضح.') : quick ? 'خذ نفسًا، ثم اضغط «ابدأ» واقرأ بصوت واضح.' : can || say ? 'تدرّب أولًا: اسمع النص، واضغط أي كلمة لا تعرفها لتسمعها.' : 'اقرأ النص وحدك مرة، ثم ابدأ الاختبار.'}</p>
    {can && (!quick || aid) && <div className="ln-ctl">{play ? <button type="button" className="pa-btn" onClick={halt}>أوقف الصوت</button> : <button type="button" className="pa-btn" onClick={() => hear(slow)}>{aid ? 'اقرأ لي أولًا' : 'اسمع النص'}</button>}<button type="button" className="pa-btn g" aria-pressed={slow} onClick={() => { const s = !slow; setSlow(s); if (play) hear(s) }}>{slow ? 'بالسرعة العادية' : 'ببطء'}</button></div>}
    {body}{err && <p className="pa-err">{err}</p>}
    <div className="ln-foot">{card}{fresh && ph === 'learn' && <p className="rd-dl" role="status"><b>جاهز. ابدأ متى شئت.</b></p>}{ph === 'load' ? <p className="rd-dl" role="status"><b>يُجهَّز الميكروفون: {ar(dl)}٪</b><span>هذا في أول مرة فقط.</span></p> : <button type="button" className="pa-btn" onClick={go}>{quick || aid ? 'ابدأ القراءة' : 'أنا جاهز، ابدأ الاختبار'}</button>}</div></>
}
