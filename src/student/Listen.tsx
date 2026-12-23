/** قبل تسجيل الإنجليزي: يستمع إلى النص، ويضغط أي كلمة ليسمعها ويعرف معناها، ثم يقرأ وحده بلا وقت. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { bare, hush, sentences, speak, whenVoice } from '../features/paths/speech'
import type { Gloss } from '../features/paths/speech'
import { pathsCall } from './Paths'

export function Listen({ station, title, text, gloss, marks, note, onReady }: { station: number; title: string; text: string; gloss: Gloss[]; marks: number[]; note?: React.ReactNode; onReady: () => void }) {
  const [step, setStep] = useState<'hear' | 'try'>('hear'), [slow, setSlow] = useState(false), [on, setOn] = useState(-1), [play, setPlay] = useState(false), [heard, setHeard] = useState(false)
  const [w, setW] = useState<{ i: number; w: string } | null>(null), [voice, setVoice] = useState<boolean | null>(null)
  const S = useMemo(() => sentences(text), [text]), taps = useRef(new Set<number>()), box = useRef<HTMLElement>(null)
  const save = () => { const l = [...taps.current]; taps.current.clear(); if (l.length) pathsCall({ action: 'aloud_words', station, words: l }).catch(() => {}) }
  useEffect(() => { const stop = whenVoice(setVoice); return () => { stop(); hush(); save() } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (on >= 0) box.current?.querySelector('.ln-on')?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, [on])
  const halt = () => { hush(); setPlay(false); setOn(-1) }
  const listen = (rate: number) => { setW(null); setPlay(true); speak(S.map((s) => s.words.map((x) => x.w).join(' ')), rate, (i) => { setOn(i); if (i < 0) { setPlay(false); setHeard(true) } }, () => { setPlay(false); setVoice(false) }) }
  const word = (x: { i: number; w: string }) => { halt(); setW(x); taps.current.add(x.i); speak([bare(x.w)], 0.75, undefined, () => setVoice(false)) }
  const g = w && gloss.find((y) => y.at.includes(w.i)), paras = [...new Set(S.map((s) => s.p))]
  return (
    <>
      <h1>{step === 'hear' ? 'استمع إلى النص' : 'اقرأ النص بصوتك الآن'}</h1>
      <p className="pa-note">{step === 'hear' ? 'لا تعرف كلمة؟ اضغط عليها.' : 'هذا تدريب: لا وقت ولا تسجيل. وإن نسيت كلمة فاضغط عليها.'}</p>
      {note}
      {voice === false && <p className="pa-err">لا صوت إنجليزيًا على هذا الجهاز. اقرأ النص، واطلب من معلمتك أن تجرّب جهازًا آخر.</p>}
      {step === 'hear' && voice !== false && <div className="ln-ctl">{play ? <button type="button" className="pa-btn" onClick={halt}>أوقف الصوت</button> : <button type="button" className={'pa-btn' + (heard ? ' g' : '')} disabled={voice === null} onClick={() => listen(slow ? 0.62 : 0.9)}>{heard ? 'استمع مرة أخرى' : 'استمع'}</button>}
        <button type="button" className="pa-btn g" aria-pressed={slow} onClick={() => { const s = !slow; setSlow(s); if (play) listen(s ? 0.62 : 0.9) }}>{slow ? 'بالسرعة العادية' : 'ببطء'}</button></div>}
      <article className="pa-read ln" dir="ltr" lang="en" ref={box}><h2>{title}</h2>{paras.map((p) => <p key={p}>{S.map((s, k) => s.p === p && <span key={k} className={k === on ? 'ln-on' : ''}>{s.words.map((x) => bare(x.w) ? <button key={x.i} type="button" className={'ln-w' + (marks.includes(x.i) ? ' bad' : '') + (w && (g ? g.at.includes(x.i) : w.i === x.i) ? ' sel' : '')} onClick={() => word(x)}>{x.w}</button> : <span key={x.i}> {x.w} </span>)}</span>)}</p>)}</article>
      <div className="ln-foot">
        {w && <div className="ln-card" role="status"><div dir="ltr" lang="en"><b>{g && g.at.length > 1 ? g.en : bare(w.w)}</b></div>{g?.ar && <p>{g.ar}</p>}<div className="ln-row"><button type="button" onClick={() => speak([g && g.at.length > 1 ? g.en : bare(w.w)], 0.7, undefined, () => setVoice(false))}>اسمعها مرة أخرى</button><button type="button" onClick={() => setW(null)}>إغلاق</button></div></div>}
        {step === 'hear' ? <button type="button" className={'pa-btn' + (heard || voice === false ? '' : ' g')} onClick={() => { halt(); setW(null); setStep('try'); window.scrollTo(0, 0) }}>التالي: اقرأ وحدك</button>
          : <div className="pa-row"><button type="button" className="pa-btn" onClick={() => { halt(); onReady(); window.scrollTo(0, 0) }}>أنا جاهز للتسجيل</button><button type="button" className="pa-btn g" onClick={() => { setStep('hear'); window.scrollTo(0, 0) }}>أريد أن أستمع مرة أخرى</button></div>}
      </div>
    </>
  )
}
