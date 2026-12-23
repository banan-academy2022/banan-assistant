/** 🗣️ محادثة الإنجليزية: اسمع وأعد ← ردّ بسرعة ← محادثة. الجهاز يسأل ويفهم ويردّ، ولا علامة ولا حكم على اللفظ. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { hush, speak } from '../features/paths/speech'
import { SND, sb } from './core'
import { closeEar, loadEar, take, wakeAudio } from './ear'
import type { Heard, Take } from './ear'
import { has, judge, said } from './talkJudge'

interface Q { q: string; k?: string; h: string; m?: string; f?: { k: string; q: string; h: string }[] }
interface Step { id: number; title: string; goal: string; parts: string[]; done: boolean; need: boolean; content: { hear: [string, string][]; quick: Q[]; chat: Q[] } }
type Part = 'hear' | 'quick' | 'chat'
interface Log { q: string; t: string; help: boolean; full: boolean; more: boolean; url: string; m?: string }
interface UI { phase: 'say' | 'listen' | 'think' | 'pause'; at: number; who?: string; text?: string; show?: boolean; hint?: string; you?: string; note?: string }
const PART: Record<Part, { t: string; s: string }> = {
  hear: { t: 'اسمع وأعد', s: 'تسمع جملة، ثم تقولها بصوتك.' },
  quick: { t: 'ردّ بسرعة', s: 'تسمع سؤالًا ولا تراه، ثم تجيب. حاول أن تجيب بجملة، وأن تزيد معلومة.' },
  chat: { t: 'محادثة', s: 'محادثة كاملة. أجب، والجهاز يكمل معك حسب جوابك.' },
}
const YES = ['Great!', "That's interesting.", 'Nice answer!', 'Good for you!', 'I like that.', 'Well done!']
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
async function rpc<T>(fn: string, args: object): Promise<T> {
  const { data, error } = await sb!.rpc(fn, args)
  if (error) throw new Error(/fetch|network/i.test(error.message) ? 'لا يوجد إنترنت. تأكد من الاتصال، ثم حاول مرة أخرى.' : error.message)
  return data as T
}
class Gone extends Error {}

export function Talk({ step, onExit }: { step: number; onExit: () => void }) {
  const [d, setD] = useState<Step | null>(null), [err, setErr] = useState(''), [ear, setEar] = useState<boolean | null>(null), [pc, setPc] = useState(0)
  const [part, setPart] = useState<Part | null>(null), [ui, setUi] = useState<UI | null>(null), [log, setLog] = useState<Log[] | null>(null), [end, setEnd] = useState(false), [busy, setBusy] = useState(false), [mic, setMic] = useState(false)
  const life = useRef({ n: 0, cur: null as Take | null, cmd: '' as '' | 'again', go: null as null | (() => void), help: false, t0: 0, idle: 0 }), bar = useRef<HTMLElement>(null)
  const boot = useCallback(() => { setErr(''); rpc<Step>('talk_get', { p_step: step }).then(setD).catch((e) => setErr(e.message)) }, [step])
  useEffect(() => { boot(); loadEar(setPc).then(setEar); const l = life.current; return () => { l.n++; l.cur?.drop(); hush(); closeEar() } }, [boot])
  useEffect(() => { window.scrollTo(0, 0) }, [part, log, end])
  if (err && !d) return <Shell onExit={onExit}><p className="dy-err">{err}</p><button type="button" className="gd-go" onClick={boot}>حاول مرة أخرى</button></Shell>
  if (!d || ear === null) return <Shell onExit={onExit}><h1>{pc && pc < 99 ? 'ينزل برنامج المحادثة' : 'لحظات ونبدأ'}</h1><p>{pc && pc < 99 ? 'ينزل مرة واحدة فقط على هذا الجهاز. أبقِ الصفحة مفتوحة.' : 'يجهز الجهاز ليسمعك.'}</p><div className="tk-load"><i style={{ width: `${pc}%` }} /></div></Shell>
  const C = d.content, parts = (['hear', 'quick', 'chat'] as Part[]).filter((p) => C[p].length)
  const left = parts.filter((p) => d.done || !d.parts.includes(p)), now = part ?? left[0] ?? parts[0]

  const play = async () => {
    const l = life.current, me = ++l.n, alive = () => { if (l.n !== me) throw new Gone() }
    setPart(now); SND.tap(); wakeAudio(); setErr(''); setMic(false); setLog(null); l.t0 = Date.now(); l.idle = 0
    const say = async (t: string) => { alive(); await new Promise<void>((r) => { const x = setTimeout(r, 3500 + t.length * 130); const ok = () => { clearTimeout(x); r() }; speak([t], d.need ? 0.78 : 0.88, (i) => { if (i < 0) ok() }, ok) }); alive() }
    const set = (p: Partial<UI>) => setUi((u) => ({ phase: 'say', at: 0, ...u, ...p }))
    const listen = async (o?: Parameters<typeof take>[1]): Promise<Heard> => {
      alive(); await sleep(120); l.cmd = ''; set({ phase: 'listen' })
      l.cur = take((x) => { if (bar.current) bar.current.style.transform = `scaleX(${x})` }, o)
      let r: Heard; try { r = await l.cur.done } catch { alive(); setMic(true); throw new Gone() }
      alive(); set({ phase: 'think' }); return r
    }
    // لم يتكلم: ننتظر ضغطته بدل أن نكمل وحدنا
    const pause = async (note: string) => { set({ phase: 'pause', note }); await new Promise<void>((r) => { l.go = r }); alive() }
    const out: Log[] = []
    const ask = async (q: Q, at: number, follow = false): Promise<string> => {
      const all: string[] = [], g = { full: false, topic: false, more: false }; let url = '', silent = 0
      l.help = d.need; setUi({ phase: 'say', at, text: q.q, show: false, hint: d.need ? q.h : '' }); await say(q.q)
      for (let n = 0; n < 5; n++) {
        const r = await listen()
        if (l.cmd === 'again') { n--; set({ phase: 'say' }); await say(q.q); continue }
        if (!r.spoke) {
          l.help = true
          if (++silent === 1) { set({ phase: 'say', show: true, hint: q.h, note: 'خذ وقتك. ابدأ هكذا:' }); await say(q.q); continue }
          if (silent === 2) { await pause('لم نسمعك. عندما تجهز، اضغط وتكلّم.'); continue }
          if (q.m) { set({ phase: 'say', note: 'اسمع هذا الجواب، ثم قله بصوتك:', hint: q.m }); await say(q.m); const z = await listen(); if (z.spoke) { all.push(z.text ?? ''); url = z.url } }
          break
        }
        url = r.url
        if (r.text == null) { all.push(''); break } // الجهاز لا يفهم الكلام: يكفي أنه تكلم
        all.push(r.text); const t = all.join(' '), j = judge(r.text, q.k), J = judge(t, q.k); set({ you: r.text, note: '' })
        if (!J.full && !g.full) { g.full = true; l.help = true; set({ phase: 'say', hint: q.h, note: 'أحسنت. قلها الآن في جملة كاملة:' }); await say('Good. Now say it in a full sentence.'); continue }
        if (!J.topic && !g.topic && !follow) { g.topic = true; set({ phase: 'say', show: true, note: 'لم أفهم جيدًا. قلها مرة أخرى.' }); await say('Sorry, can you say that again?'); continue }
        if (!j.more && !J.more && !g.more && !follow) { g.more = true; set({ phase: 'say', hint: 'because ...   /   and ...   /   with ...', note: 'زد معلومة: لماذا؟ متى؟ مع من؟' }); await say('Nice! Tell me more.'); continue }
        break
      }
      const t = all.filter(Boolean).join(' '), j = judge(t, q.k)
      out.push({ q: q.q, t, help: l.help, full: j.full, more: j.more, url, m: q.m })
      return t
    }
    try {
      if (now === 'hear') for (let i = 0; i < C.hear.length; i++) {
        const [who, line] = C.hear[i]; let best = 0, url = '', t = ''
        for (let n = 0; n < 2; n++) {
          setUi({ phase: 'say', at: i, who, text: line, show: true, note: n ? 'اسمعها مرة أخرى، ثم أعدها.' : '' }); await say(line)
          const r = await listen({ quiet: 1300, wait: 7000 })
          if (l.cmd === 'again') { n--; continue }
          if (!r.spoke) { if (n) await pause('لم نسمعك. عندما تجهز، اضغط وأكمل.'); continue }
          const s = r.text == null ? 1 : said(r.text, line); if (s >= best) { best = s; url = r.url; t = r.text ?? '' }
          if (s >= 0.5) { set({ note: 'أحسنت' }); SND.tap(); await sleep(450); break }
        }
        out.push({ q: line, t, help: best < 0.5, full: true, more: true, url })
      }
      else {
        const L = C[now]
        for (let i = 0; i < L.length; i++) {
          const t = await ask(L[i], i)
          const f = now === 'chat' ? L[i].f?.find((x) => has(t, x.k)) : null
          if (t) { set({ phase: 'say', note: '', hint: '' }); await say(YES[(i + d.id) % YES.length]) }
          if (f) await ask({ q: f.q, h: f.h }, i, true)
        }
      }
      alive(); setUi(null); setLog(out); SND.win()
      await save(now, out)
    } catch (e) { if (!(e instanceof Gone)) { setUi(null); setErr('توقفت المحادثة. حاول مرة أخرى.') } else if (l.n === me) setUi(null) }
  }
  const save = async (p: Part, out: Log[]) => {
    setBusy(true); setErr('')
    try { await rpc('talk_save', { p_step: d.id, p_part: p, p_log: out.map(({ q, t, help, full, more }) => ({ q, t: t.slice(0, 400), help, full, more })), p_secs: Math.round((Date.now() - life.current.t0) / 1000) }); setD((x) => x && ({ ...x, parts: [...new Set([...x.parts, p])] })) }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const next = () => { hush(); const i = parts.indexOf(now), rest = d.done ? parts.slice(i + 1) : parts.filter((p) => p !== now && !d.parts.includes(p)); setLog(null); if (rest.length) setPart(rest[0]); else { SND.win(); setEnd(true) } }
  const idx = parts.indexOf(now)

  if (end) return <Shell onExit={onExit}><h1>أنهيت محادثة اليوم</h1><p>أحسنت. المحادثة التالية تنفتح لك في يوم الدوام القادم.</p><button type="button" className="gd-go" onClick={onExit}>إلى واجباتي</button></Shell>
  if (log) return (
    <Shell onExit={onExit}><h1>{now === 'hear' ? 'أحسنت، انتهى الاستماع' : 'اسمع نفسك'}</h1>
      {now !== 'hear' && <><p>اسمع جوابك، ثم اسمع جوابًا آخر ممكنًا.</p><ol className="tk-rev">{log.map((x, i) => <li key={i}><p dir="ltr" lang="en">{x.q}</p><div className="dy-row">{x.url ? <button type="button" onClick={() => { hush(); void new Audio(x.url).play().catch(() => {}) }}>جوابي</button> : <span>لم تجب</span>}{x.m && <button type="button" onClick={() => speak([x.m!], 0.88)}>مثال</button>}</div></li>)}</ol></>}
      {err ? <><p className="dy-err">لم يُحفظ ما أنجزته. {err}</p><button type="button" className="gd-go" disabled={busy} onClick={() => save(now, log)}>احفظ مرة أخرى</button></> : <button type="button" className="gd-go" disabled={busy} onClick={next}>{busy ? 'لحظة…' : 'التالي'}</button>}</Shell>
  )
  if (!ui) return (
    <Shell onExit={onExit}><ol className="tk-steps">{parts.map((p, i) => <li key={p} className={i < idx || (!d.done && d.parts.includes(p)) ? 'd' : i === idx ? 'n' : ''}>{PART[p].t}</li>)}</ol>
      <h1>{PART[now].t}</h1><p>{PART[now].s}</p>
      {mic && <p className="dy-err">لم يُفتح الميكروفون. اضغط «سماح» عندما يسألك الجهاز. وإن لم يسألك، فاطلب من أحد في البيت أن يسمح به من إعدادات المتصفح.</p>}
      {err && <p className="dy-err">{err}</p>}
      {!ear && <p className="tk-soft">هذا الجهاز لا يفهم الكلام، لكنه يسألك ويسمعك. أكمل محادثتك.</p>}
      <button type="button" className="gd-go" onClick={play}>{mic ? 'حاول مرة أخرى' : 'ابدأ'}</button></Shell>
  )
  const n = C[now].length
  return (
    <Shell onExit={onExit}><div className="dy-seg" role="img" aria-label={`${ui.at + 1} من ${n}`}>{Array.from({ length: n }, (_, i) => <i key={i} className={i < ui.at ? 'on' : i === ui.at ? 'at' : ''} />)}</div>
      <section className={'tk-card ' + ui.phase}>
        {ui.who && <small dir="ltr">{ui.who}</small>}
        {ui.show ? <p className="tk-en" dir="ltr" lang="en">{ui.text}</p> : <button type="button" className="tk-peek" onClick={() => setUi({ ...ui, show: true })}>أرني السؤال مكتوبًا</button>}
      </section>
      {ui.you && <p className="tk-you" dir="ltr" lang="en">{ui.you}</p>}
      {(ui.note || ui.hint) && <div className="tk-hint">{ui.note && <p>{ui.note}</p>}{ui.hint && <p className="tk-en" dir="ltr" lang="en">{ui.hint}</p>}</div>}
      <div className="tk-foot" aria-live="polite">
        {ui.phase === 'pause' ? <button type="button" className="gd-go" onClick={() => { wakeAudio(); life.current.go?.() }}>أنا جاهز</button>
          : ui.phase === 'listen' ? <><div className="tk-lv"><i ref={bar} /></div><button type="button" className="gd-go tk-on" onClick={() => life.current.cur?.stop()}>تكلّم الآن. اضغط عندما تنتهي</button></>
            : <p className="tk-st">{ui.phase === 'say' ? 'استمع' : 'لحظة'}</p>}
        {ui.phase === 'listen' && <div className="dy-row"><button type="button" className="gd-low" onClick={() => { life.current.cmd = 'again'; life.current.cur?.drop() }}>أعد الصوت</button>
          {now !== 'hear' && !ui.hint && <button type="button" className="gd-low" onClick={() => { life.current.help = true; const q = C[now as 'quick' | 'chat'], c = q.find((x) => x.q === ui.text) ?? q.flatMap((x) => x.f ?? []).find((x) => x.q === ui.text); setUi({ ...ui, hint: c?.h ?? '' }) }}>ساعدني</button>}</div>}
      </div>
    </Shell>
  )
}
const Shell = ({ onExit, children }: { onExit: () => void; children: React.ReactNode }) => <div className="tk"><header><button type="button" onClick={onExit}>→ واجباتي</button><b>محادثة الإنجليزية</b></header><main>{children}</main></div>
