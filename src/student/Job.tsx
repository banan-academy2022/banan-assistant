/** مهام الدفتر والتسجيل من أهداف الدرس: يحلّ على دفتره ثم يضغط «أنجزته»، أو يسجّل صوته ويرسله. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { hush, sentences, speak, whenVoice } from '../features/paths/speech'
import { SND, sb } from './core'
import { pilotLog } from './Paths'
import { skillsCall, theme } from './Skills'
import { ReadJob } from '../features/paths/SpeedRead'
import type { Read } from '../features/paths/readText'
import { Tx } from '../features/paths/item'
import './paths.css'

interface D { ask5?: [string, string, string][] | null; texts?: string[] | null; k: 'book' | 'rec' | 'story'; en: boolean; skill: string; steps: string[]; text: string | null; ask: string | null; hide?: boolean; back: { note: string; by: 'sup' | 'teacher' } | null; sent: boolean; max: number }
const clock = (x: number) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])

export function Job({ id, onExit }: { id: string; onExit: () => void }) {
  const [d, setD] = useState<D | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(false), [sure, setSure] = useState(false), [plain, setPlain] = useState(false)
  const [phase, setPhase] = useState<'read' | 'rec' | 'review'>('read'), [sec, setSec] = useState(0), [url, setUrl] = useState(''), [voice, setVoice] = useState<boolean | null>(null), [play, setPlay] = useState(false)
  const R = useRef<{ rec?: MediaRecorder; st?: MediaStream; chunks: Blob[]; t0: number; took: number; blob?: Blob }>({ chunks: [], t0: 0, took: 0 })
  useEffect(() => { skillsCall<D>({ action: 'open', job: id }, id).then(setD).catch((e) => setErr(e.message)); const r = R.current; return () => { hush(); if (r.rec) r.rec.onstop = null; r.st?.getTracks().forEach((t) => t.stop()) } }, [id])
  const listen = !!d?.en && d.k === 'rec' && !!d.text
  useEffect(() => { if (listen) return whenVoice(setVoice) }, [listen])
  const stop = useCallback(() => { const r = R.current; r.took = (Date.now() - r.t0) / 1000; if (r.rec?.state === 'recording') r.rec.stop() }, [])
  useEffect(() => { if (phase !== 'rec' || !d) return; const i = setInterval(() => { const x = (Date.now() - R.current.t0) / 1000; setSec(x); if (x >= d.max) stop() }, 200); return () => clearInterval(i) }, [phase, d, stop])
  const hear = () => { if (play) { hush(); setPlay(false); return } setPlay(true); speak(sentences(d!.text!).map((s) => s.words.map((w) => w.w).join(' ')), 0.85, (i) => { if (i < 0) setPlay(false) }, () => { setPlay(false); setVoice(false) }) }
  const start = async () => {
    hush(); setPlay(false); setErr(''); setBusy(true)
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: true }), r = R.current; r.st = st
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac'].find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(m))
      const rec = new MediaRecorder(st, mime ? { mimeType: mime, audioBitsPerSecond: 64000 } : undefined); r.rec = rec; r.chunks = []
      rec.ondataavailable = (e) => { if (e.data.size) r.chunks.push(e.data) }
      rec.onstop = () => { st.getTracks().forEach((t) => t.stop()); r.blob = new Blob(r.chunks, { type: rec.mimeType || 'audio/webm' }); setUrl((u) => { if (u) URL.revokeObjectURL(u); return URL.createObjectURL(r.blob!) }); setPhase('review'); window.scrollTo(0, 0) }
      rec.start(); r.t0 = Date.now(); setSec(0); setPhase('rec')
    } catch (e) {
      R.current.st?.getTracks().forEach((t) => t.stop())
      const n = (e as { name?: string })?.name; pilotLog(`تعذّر التسجيل: ${n ?? ''}`)
      setErr(n === 'NotFoundError' ? 'لا يوجد ميكروفون في هذا الجهاز.' : 'اسمح للموقع باستعمال الميكروفون: اضغط «سماح / Allow» عندما يسألك المتصفح، ثم حاول مرة أخرى.')
    } finally { setBusy(false) }
  }
  const upload = async (b: Blob, took: number, read?: Read) => {
    if (!sb) return
    const mime = b.type || 'audio/webm', secs = Math.max(1, Math.round(took)), { path, token } = await skillsCall<{ path: string; token: string }>({ action: 'url', job: id, mime, secs, cut: !!read }, id)
    const up = await sb.storage.from('recordings').uploadToSignedUrl(path, token, b, { contentType: mime.split(';')[0] })
    if (up.error) throw new Error('تعذّر رفع التسجيل. تأكد من الإنترنت وحاول مرة أخرى.')
    await skillsCall({ action: 'sent', job: id, path, secs, read }, id)
  }
  const send = async () => {
    setBusy(true); setErr('')
    try {
      if (d!.k === 'book') await skillsCall({ action: 'done', job: id }, id)
      else {
        if (!R.current.blob) return; await upload(R.current.blob, R.current.took)
      }
      SND.win(); setDone(true); window.scrollTo(0, 0)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const cls = theme(id), top = <header className="pa-top"><button type="button" onClick={onExit}>→ واجباتي</button>{phase === 'rec' ? <span className="pa-clock" role="timer">{clock(sec)}</span> : d && <b>{d.k === 'book' ? 'على الدفتر' : d.k === 'story' ? 'أكتب بكلماتي' : 'تسجيل صوتي'}</b>}</header>
  if (!d) return <div className={cls}>{top}<main className="pa-play">{err ? <p className="pa-err">{err}</p> : <div className="pa-load" />}</main></div>
  if (done || d.sent) return <div className={cls}><main className="pa-play pa-res"><h1>{d.k === 'book' ? 'أحسنت، سُجّل أنك أنجزته' : d.k === 'story' ? 'وصلت كتابتك إلى معلمتك' : 'وصل تسجيلك إلى معلمتك'}</h1><p className="sk-name">{d.skill}</p><p>{d.k === 'book' ? 'اعرض دفترك على مشرفك.' : d.k === 'story' ? 'ستقرؤها معلمتك.' : 'ستستمع إليه معلمتك.'}</p><div className="pa-row"><button type="button" className="pa-btn" onClick={onExit}>إلى واجباتي</button></div></main></div>
  const back = d.back && <p className="pa-note"><b>{d.back.by === 'sup' ? 'أعادها إليك مشرفك.' : 'أعادتها إليك معلمتك.'}</b> {d.back.note ? `ملاحظتها: ${d.back.note}` : d.back.by === 'sup' ? 'أكمل ما نقص في دفترك.' : 'حاول مرة أخرى.'}</p>
  if (d.k === 'story') return <div className={cls}>{top}<main className="pa-play"><Story id={id} d={d} back={back} onDone={() => { SND.win(); setDone(true); window.scrollTo(0, 0) }} /></main></div>
  // نص للقراءة: يتدرّب عليه ثم السبيد تيست. والتسجيل العادي لما ليس له نص، أو لجهاز لا يعمل عليه المحرّك
  if (d.k === 'rec' && d.text && !plain) return <div className={cls}>{top}<main className="pa-play"><ReadJob text={d.text} en={d.en} title={d.skill} note={back} log={pilotLog} onWin={SND.win} onPlain={() => setPlain(true)} onSend={async (b, secs, r) => { if (!b) return; await upload(b, secs, r); SND.win(); setDone(true); window.scrollTo(0, 0) }} /></main></div>
  const lines = d.text?.split('\n').map((x) => <p key={x}>{x}</p>), text = d.text && (d.hide ? <details className="pa-read"><summary>اضغط هنا ليقرأ لك زميلك</summary>{lines}</details> : <article className="pa-read" dir={d.en ? 'ltr' : 'rtl'} lang={d.en ? 'en' : 'ar'}>{lines}</article>)
  return (
    <div className={cls}>{top}<main className="pa-play">
      <h1>{d.skill}</h1>
      {phase === 'read' && <>
        {back}
        <ol className="sk-do">{d.steps.map((s, i) => <li key={s}><i aria-hidden="true">{clock(i + 1).slice(-1)}</i><span dir="auto"><Tx t={s} /></span></li>)}</ol>
        {d.ask && <article className="pa-read"><h2>المطلوب</h2>{d.ask.split('\n').map((x, i) => <p key={i} dir="auto">{x}</p>)}</article>}</>}
      {phase === 'review' ? <><p className="pa-note">استمع إلى تسجيلك، ثم أرسله.</p><audio controls src={url} style={{ width: '100%' }} /></> : <>
        {listen && phase === 'read' && (voice === false ? <p className="pa-note">لا صوت إنجليزيًا على هذا الجهاز. اقرأ النص وحدك.</p> : <button type="button" className="pa-btn g" disabled={voice === null} onClick={hear}>{play ? 'أوقف الصوت' : 'استمع إلى النص'}</button>)}
        {text}</>}
      {err && <p className="pa-err">{err}</p>}
      <div className={'pa-row' + (phase === 'rec' ? ' pa-stick' : '')}>
        {d.k === 'book' ? (sure ? <><button type="button" className="pa-btn" disabled={busy} onClick={send}>نعم، كتبته في دفتري</button><button type="button" className="pa-btn g" onClick={() => setSure(false)}>ليس بعد</button></> : <button type="button" className="pa-btn" onClick={() => { SND.tap(); setSure(true) }}>أنجزته</button>)
          : phase === 'read' ? <button type="button" className="pa-btn" disabled={busy} onClick={start}>ابدأ التسجيل</button>
            : phase === 'rec' ? <button type="button" className="pa-btn" onClick={stop}>انتهيت</button>
              : <><button type="button" className="pa-btn" disabled={busy} onClick={send}>{busy ? 'يُرسل…' : 'أرسل إلى معلمتي'}</button><button type="button" className="pa-btn g" disabled={busy} onClick={() => { setErr(''); setPhase('read') }}>أعد التسجيل</button></>}
      </div>
    </main></div>
  )
}

/** يكتب القصة جملة بعد جملة: سؤال واحد في كل شاشة، ومعه بداية جاهزة ومثال من قصة أخرى. ثم يقرؤها كاملة ويرسلها */
function Story({ id, d, back, onDone }: { id: string; d: D; back: React.ReactNode; onDone: () => void }) {
  const A = d.ask5!, key = `banan-story-${id}`, [l, setL] = useState<string[]>(() => { try { const x = JSON.parse(localStorage.getItem(key) ?? ''); if (Array.isArray(x) && x.length === A.length) return x.map(String) } catch { /* */ } return d.texts?.length === A.length ? d.texts : A.map(() => '') })
  const [n, setN] = useState(-1), [eg, setEg] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false), box = useRef<HTMLTextAreaElement>(null)
  const put = (t: string) => { const x = l.map((y, i) => (i === n ? t : y)); setL(x); try { localStorage.setItem(key, JSON.stringify(x)) } catch { /* */ } }, go = (k: number) => { SND.tap(); setErr(''); setEg(false); setN(k); window.scrollTo(0, 0) }
  const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length
  // بداية الجملة وحدها ليست جملة
  const full = (t: string, i: number) => words(t) >= 3 && t.trim() !== A[i][1].trim()
  const send = async () => { setBusy(true); setErr(''); try { await skillsCall({ action: 'story', job: id, texts: l }, id); try { localStorage.removeItem(key) } catch { /* */ } onDone() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } }
  if (n < 0) return <><h1>{d.skill}</h1>{back}<ol className="sk-do">{d.steps.map((s, i) => <li key={s}><i aria-hidden="true">{clock(i + 1).slice(-1)}</i><span>{s}</span></li>)}</ol><div className="pa-row"><button type="button" className="pa-btn" onClick={() => go(0)}>{l.some(Boolean) ? 'أكمل قصتي' : 'هيا نبدأ'}</button></div></>
  if (n >= A.length) return <><h1>اقرأ قصتك كاملة</h1><p className="pa-note">اقرأها بصوتك. إذا وجدت خطأ، فاضغط على الجملة لتصلحها.</p><div className="wa-st">{l.map((t, i) => <button key={i} type="button" onClick={() => go(i)}>{t}</button>)}</div>{err && <p className="pa-err">{err}</p>}<div className="pa-row"><button type="button" className="pa-btn" disabled={busy} onClick={send}>{busy ? 'تُرسل…' : 'أرسل إلى معلمتي'}</button></div></>
  const few = !full(l[n], n)
  return <><b className="pa-twin">الجملة {clock(n + 1).slice(-1)} من {clock(A.length).slice(-1)}</b><h1>{A[n][0]}</h1><p className="wa-t">اكتب جملة واحدة، ثلاث كلمات أو أكثر.</p>
    <textarea ref={box} className="sk-text" rows={3} dir="rtl" value={l[n]} maxLength={300} onChange={(e) => put(e.target.value.replace(/\n/g, ' '))} aria-label={A[n][0]} placeholder="اكتب هنا" />
    <div className="pa-row">{!l[n].trim() && <button type="button" className="pa-btn g" onClick={() => { SND.tap(); put(A[n][1] + ' '); box.current?.focus() }}>ابدأ لي</button>}<button type="button" className="pa-btn g" aria-expanded={eg} onClick={() => { SND.tap(); setEg(!eg) }}>{eg ? 'أخفِ المثال' : 'أرني مثالًا'}</button></div>
    {eg && <p className="pa-note">مثال من قصة أخرى: {A[n][2]}</p>}
    <div className="pa-row"><button type="button" className="pa-btn" disabled={few} onClick={() => go(l.every(full) ? A.length : n + 1)}>{few ? 'أكمل الجملة أولًا' : 'التالي'}</button>{n > 0 && <button type="button" className="pa-btn g" onClick={() => go(n - 1)}>السابق</button>}</div></>
}
