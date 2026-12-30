/**
 * إضافات صفحة الطالب: مهام التسجيل الصوتي، ملاحظات المعلمات، الإنجازات.
 * بدون علامات: الطالب يرى إشادة معلمته وملاحظتها فقط.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { N, SND, api, sb } from './core'

export interface RecTask { id: number; title: string; prompt: string | null; kind: string; maxSecs: number; due: string | null; subject: string; sent: boolean; reviewed: boolean }
export interface TNote { kind: 'rec' | 'task'; title: string; subject: string; text: string | null; praise: boolean; at: string }
export interface Badge { icon: string; title: string; on: boolean; hint: string }

const KIND_ICON: Record<string, string> = { recite: '📖', read: '📰', explain: '🧪', other: '🎙️' }
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** شاشة التسجيل: تعليمات المعلمة ← سجّل ← استمع ← أرسل */
export function Recorder({ t, onExit }: { t: RecTask; onExit: (sent: boolean) => void }) {
  const [phase, setPhase] = useState<'intro' | 'rec' | 'review' | 'sent'>('intro')
  const [sec, setSec] = useState(0)
  const [url, setUrl] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const rec = useRef<MediaRecorder | null>(null), chunks = useRef<Blob[]>([]), blob = useRef<Blob | null>(null), t0 = useRef(0), stream = useRef<MediaStream | null>(null), took = useRef(0)
  const stop = useCallback(() => { took.current = (Date.now() - t0.current) / 1000; setSec(took.current); if (rec.current?.state === 'recording') rec.current.stop() }, [])
  useEffect(() => {
    if (phase !== 'rec') return
    const i = setInterval(() => { const s = (Date.now() - t0.current) / 1000; setSec(s); if (s >= t.maxSecs) stop() }, 200)
    return () => clearInterval(i)
  }, [phase, t.maxSecs, stop])
  useEffect(() => () => { stream.current?.getTracks().forEach((x) => x.stop()) }, [])
  const start = async () => {
    setErr('')
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true }); stream.current = s
      // ضغط الصوت: ٣٢ ك.ب/ث تكفي للكلام وتجعل الدقيقة نحو ٢٥٠ ك.ب
      const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac'].find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported?.(m))
      const r = new MediaRecorder(s, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined); rec.current = r; chunks.current = []
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
      r.onstop = () => { const b = new Blob(chunks.current, { type: r.mimeType || 'audio/webm' }); blob.current = b; setUrl((u) => { if (u) URL.revokeObjectURL(u); return URL.createObjectURL(b) }); s.getTracks().forEach((x) => x.stop()); setPhase('review') }
      r.start(); t0.current = Date.now(); setSec(0); setPhase('rec'); SND.tap()
    } catch (e) {
      const n = (e as { name?: string })?.name
      setErr(n === 'NotFoundError' ? 'لا يوجد ميكروفون في هذا الجهاز. صِل سمّاعة فيها ميكروفون ثمّ حاول.' : 'اسمح للموقع باستعمال الميكروفون: اضغط «سماح / Allow» عندما يسألك المتصفّح، ثمّ حاول مرّة أخرى.')
    }
  }
  const send = async () => {
    if (!blob.current || !sb) return
    setBusy(true); setErr('')
    try {
      const mime = blob.current.type || 'audio/webm'
      const { path, token } = await api<{ path: string; token: string }>({ action: 'rec_url', task: t.id, mime })
      const up = await sb.storage.from('recordings').uploadToSignedUrl(path, token, blob.current, { contentType: mime.split(';')[0] })
      if (up.error) throw new Error('تعذّر رفع التسجيل. تأكّد من الإنترنت وحاول مرّة أخرى.')
      await api({ action: 'rec_done', task: t.id, path, secs: Math.max(1, Math.round(took.current)) })
      SND.win(); setPhase('sent')
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  if (phase === 'sent') return (
    <div className="sp-app sp-result"><main className="sp-main"><div className="sp-card center">
      <div className="sp-big">📨</div><h1>وصل تسجيلك إلى معلمتك</h1><p>ستستمع إليه وتكتب لك ملاحظتها.</p>
      <button type="button" className="sp-btn" onClick={() => onExit(true)}>حسنًا</button>
    </div></main></div>
  )
  const left = Math.max(0, t.maxSecs - sec)
  return (
    <div className="sp-app">
      <header className="sp-top">
        <button type="button" className="sp-out" onClick={() => onExit(false)}>رجوع</button>
        <div><b>{KIND_ICON[t.kind] ?? '🎙️'} {t.title}</b><small>{t.subject}</small></div>
        {phase === 'rec' && <span className={`rx-timer${left < 10 ? ' low' : ''}`}>● {mmss(left)}</span>}
      </header>
      <main className="sp-main">
        {t.prompt && <div className="rx-prompt">{t.prompt}</div>}
        {phase === 'intro' && <p className="sp-hint">🎧 اجلس في مكان هادئ، وقرّب الجهاز منك. لديك حتى {mmss(t.maxSecs)} دقيقة.{t.sent ? ' تسجيلك الجديد سيحلّ مكان السابق.' : ''}</p>}
        {err && <div className="sp-err">{err}</div>}
        {phase === 'intro' && <button type="button" className="rx-big" onClick={start}>🎙️ ابدأ التسجيل</button>}
        {phase === 'rec' && <button type="button" className="rx-big stop" onClick={stop}>⏹ انتهيت</button>}
        {phase === 'review' && url && (
          <div className="rx-review">
            <p className="sp-hint">استمع إلى تسجيلك قبل أن ترسله:</p>
            <audio controls src={url} />
            <div className="sp-nav">
              <button type="button" className="sp-btn ghost" disabled={busy} onClick={() => setPhase('intro')}>🔁 أعد التسجيل</button>
              <button type="button" className="sp-btn gold" disabled={busy} onClick={send}>{busy ? 'يُرسل…' : '📨 أرسل إلى معلمتي'}</button>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

export function RecRow({ t, onOpen }: { t: RecTask; onOpen: () => void }) {
  return (
    <button type="button" className={`sp-task rx-row${t.sent ? ' sent' : ''}`} disabled={t.reviewed} onClick={() => { SND.tap(); onOpen() }}>
      <span className="sp-ic">{KIND_ICON[t.kind] ?? '🎙️'}</span>
      <span className="sp-tx"><b>{t.title}</b><small>{t.subject} · تسجيل صوتي{t.due ? ` · حتى ${new Date(t.due + 'T00:00:00').toLocaleDateString('ar-EG', { weekday: 'long' })}` : ''}</small></span>
      <span className="sp-go">{t.reviewed ? '✓ استمعت' : t.sent ? '✓ أُرسل' : 'سجّل'}</span>
    </button>
  )
}

export function NotesList({ list }: { list: TNote[] }) {
  if (!list.length) return null
  return (
    <section>
      <h2>💬 من معلماتي</h2>
      {list.slice(0, 6).map((n, i) => (
        <div key={i} className={`sp-note${n.praise ? ' praise' : ''}`}>
          <b>{n.praise ? '🌟 ' : ''}{n.subject}{n.subject && n.title ? ' · ' : ''}{n.title}</b>
          {n.text ? <p>{n.text}</p> : n.praise ? <p>أحسنت! معلمتك أُعجبت بعملك.</p> : null}
        </div>
      ))}
    </section>
  )
}

export function Badges({ list }: { list: Badge[] }) {
  if (!list.length) return null
  const got = list.filter((b) => b.on).length
  return (
    <section>
      <h2>🏆 إنجازاتي <small className="sp-count">{N(got)} من {N(list.length)}</small></h2>
      <div className="sp-badges">
        {list.map((b) => (
          <div key={b.title} className={`sp-badge${b.on ? ' on' : ''}`} title={b.hint}>
            <span>{b.on ? b.icon : '🔒'}</span><b>{b.title}</b>{!b.on && <small>{b.hint}</small>}
          </div>
        ))}
      </div>
    </section>
  )
}
