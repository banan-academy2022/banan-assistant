/** 🎧 قصة اليوم: يسمعها مع النص والمعنى ← يسمعها بلا كتابة ← يجيب عن ثلاثة أسئلة. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { toTop } from './readText'
import { SND } from './talkEar'
import { hush, say } from './talkVoice'

export interface Story { t: string; /** الجملة، ومعناها: بالعربية أولًا، ثم بإنجليزية أسهل في الأسبوع الثالث */ l: [string, string][]; /** الصحيح هو الأول */ q: { q: string; o: string[] }[] }
export interface StoryLog { q: string; t: string; help: boolean; full: boolean; more: boolean; url: string; ok: boolean }

export function TalkStory({ s, slow, onDone }: { s: Story; slow: boolean; onDone: (l: StoryLog[]) => void }) {
  const [ph, setPh] = useState<'read' | 'ear' | 'ask'>('read'), [at, setAt] = useState(-1), [heard, setHeard] = useState(false), [open, setOpen] = useState(-1), [n, setN] = useState(0), [bad, setBad] = useState<string[]>([]), [ok, setOk] = useState(false)
  const run = useRef(0), log = useRef<StoryLog[]>([]), rate = slow ? 0.85 : 1, easy = !/[\u0600-\u06ff]/.test(s.l[0][1])
  useEffect(() => () => { run.current++; hush() }, [])
  useEffect(() => { toTop() }, [ph, n])
  useEffect(() => { if (at >= 0) document.querySelector('.tk-story .on')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, [at])
  const stop = () => { run.current++; hush(); setAt(-1) }
  const all = async () => { const k = ++run.current; setOpen(-1); for (let i = 0; i < s.l.length; i++) { setAt(i); await say(s.l[i][0], rate); if (k !== run.current) return; await new Promise((r) => setTimeout(r, 450)); if (k !== run.current) return } setAt(-1); setHeard(true) }
  const line = (i: number) => { stop(); setOpen(i); const k = run.current; setAt(i); void say(s.l[i][0], rate).then(() => { if (k === run.current) setAt(-1) }) }
  const q = s.q[n], opts = useMemo(() => q && [...q.o].sort(() => Math.random() - 0.5), [q])
  const play = <button type="button" className={at >= 0 ? 'gd-low' : heard ? 'gd-low' : 'gd-go'} onClick={() => (at >= 0 ? stop() : void all())}>{at >= 0 ? 'أوقف الصوت' : heard ? 'اسمعها مرة أخرى' : 'اسمع القصة'}</button>
  if (ph === 'read') return <>
    <h1 dir="ltr" lang="en" className="tk-ttl">{s.t}</h1><p>اسمع القصة كلها. وإذا لم تفهم جملة فاضغط عليها، {easy ? 'فتسمعها وترى شرحها بإنجليزية أسهل.' : 'فتسمعها وترى معناها.'}</p>
    <div className="tk-story" dir="ltr">{s.l.map(([t, h], i) => <button key={i} type="button" lang="en" className={at === i ? 'on' : ''} aria-expanded={open === i} onClick={() => line(i)}>{t}{open === i && <small dir="auto" lang={easy ? 'en' : 'ar'}>{h}</small>}</button>)}</div>
    <div className="tk-foot tk-2">{play}{heard && <button type="button" className="gd-go" onClick={() => { stop(); setHeard(false); setPh('ear') }}>التالي</button>}</div></>
  if (ph === 'ear') return <>
    <h1>الآن بأذنك فقط</h1><p>اسمع القصة نفسها بلا كتابة. بعدها ثلاثة أسئلة عنها.</p>
    <div className="tk-ear" role="img" aria-label="تقدّم القصة">{s.l.map((_, i) => <i key={i} className={at === i ? 'on' : (at > i || (heard && at < 0)) ? 'd' : ''} />)}</div>
    <div className="tk-foot tk-2">{play}{heard && <button type="button" className="gd-go" onClick={() => { stop(); setPh('ask'); void say(s.q[0].q, rate) }}>إلى الأسئلة</button>}</div></>
  const pick = (o: string) => { if (ok || bad.includes(o)) return; if (o === q.o[0]) { SND.win(); setOk(true); log.current.push({ q: q.q, t: bad[0] ?? o, help: bad.length > 0, full: true, more: true, url: '', ok: !bad.length }) } else { SND.tap(); setBad((b) => [...b, o]) } }
  const next = () => { hush(); if (n + 1 < s.q.length) { setN(n + 1); setBad([]); setOk(false); void say(s.q[n + 1].q, rate) } else onDone(log.current) }
  return <>
    <div className="dy-seg" role="img" aria-label={`${n + 1} من ${s.q.length}`}>{s.q.map((_, i) => <i key={i} className={i < n ? 'on' : i === n ? 'at' : ''} />)}</div>
    <section className="tk-card"><p className="tk-en" dir="ltr" lang="en">{q.q}</p></section>
    <div className="tk-opts" dir="ltr">{opts.map((o) => <button key={o} type="button" lang="en" className={ok && o === q.o[0] ? 'ok' : bad.includes(o) ? 'no' : ''} disabled={ok || bad.includes(o)} onClick={() => pick(o)}>{o}</button>)}</div>
    <div className="tk-foot">{ok ? <button type="button" className="gd-go" onClick={next}>التالي</button> : <>{bad.length > 0 && <p className="tk-soft">ليس هذا. ارجع إلى القصة بأذنك، ثم اختر.</p>}<div className="dy-row"><button type="button" className="gd-low" onClick={() => void say(q.q, rate)}>أعد السؤال</button><button type="button" className="gd-low" onClick={() => (at >= 0 ? stop() : void all())}>{at >= 0 ? 'أوقف القصة' : 'اسمع القصة'}</button></div></>}</div></>
}
