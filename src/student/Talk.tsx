/** 🗣️ محادثة الإنجليزية: اسمع وأعد ← ردّ بسرعة ← محادثة. الجهاز يسأل ويفهم ويصحّح. الكلمة غير الواضحة تُعاد، ولا مدح إلا لما يستحق، ولا علامة. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { hush, speak } from '../features/paths/speech'
import { SND, sb } from './core'
import { closeEar, loadEar, take, wakeAudio } from './ear'
import type { Heard, Take } from './ear'
import { check, has, judge } from './talkJudge'
import type { Word } from './talkJudge'

interface Q { q: string; k?: string; h: string; m?: string; f?: { k: string; q: string; h: string }[] }
interface Step { id: number; title: string; goal: string; parts: string[]; done: boolean; need: boolean; again?: string[]; content: { hear: [string, string][]; quick: Q[]; chat: Q[] } }
type Part = 'hear' | 'quick' | 'chat'
interface Log { q: string; t: string; help: boolean; full: boolean; more: boolean; url: string; m?: string; /** قالها بوضوح وبلا تصحيح */ ok?: boolean; miss?: string[]; fix?: string }
interface UI { phase: 'say' | 'listen' | 'think' | 'pause'; at: number; who?: string; text?: string; show?: boolean; hint?: string; you?: string; note?: string; words?: Word[]; /** يعيد جملة، فلا حاجة إلى «ساعدني» */ rep?: boolean }
const PART: Record<Part, { t: string; s: string }> = {
  hear: { t: 'اسمع وأعد', s: 'تسمع جملة، ثم تقولها بصوتك. الكلمة التي لم أسمعها واضحة تصير برتقالية، فتعيدها.' },
  quick: { t: 'ردّ بسرعة', s: 'تسمع سؤالًا ولا تراه، ثم تجيب. حاول أن تجيب بجملة، وأن تزيد معلومة.' },
  chat: { t: 'محادثة', s: 'محادثة كاملة. أجب، والجهاز يكمل معك حسب جوابك.' },
}
const SMALL = /^(a|an|the|and|or|to|of|in|at|is|it|but|so|do|i'm|she's|they're)[.,!?]*$/i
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
  const C = d.content
  // جمل المرة الماضية التي لم تكن واضحة تأتي أولًا
  const hear: [string, string][] = [...(d.again ?? []).map((x): [string, string] => ['من المرة الماضية', x]), ...C.hear]
  const parts = (['hear', 'quick', 'chat'] as Part[]).filter((p) => (p === 'hear' ? hear : C[p]).length)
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
    /** يسمع الجملة ويعيدها. ما لم يُسمع واضحًا يُعاد وحده ثم مع الجملة */
    const repeat = async (line: string, at: number, p: Partial<UI>, max = 3) => {
      const heard: string[] = []; let w: Word[] | undefined, url = '', silent = 0, last = ''
      setUi({ phase: 'say', at, text: line, show: true, rep: true, ...p }); await say(line)
      for (let n = 0; n < max;) {
        const r = await listen({ quiet: 1300, wait: 7000 })
        if (l.cmd === 'again') { set({ phase: 'say' }); await say(line); continue }
        if (!r.spoke) { if (++silent > 3) break; if (silent > 1) await pause('لم نسمعك. عندما تجهز، اضغط وتكلّم.'); set({ phase: 'say' }); await say(line); continue }
        n++; url = r.url
        if (r.texts == null) return { ok: undefined, miss: [] as string[], url, t: '' } // الجهاز لا يفهم الكلام: لا نحكم ولا نمدح
        heard.push(...r.texts); last = r.texts[0]; w = check(line, heard)
        const bad = w.filter((x) => !x.ok && (n === 1 || !SMALL.test(x.w)))
        if (!bad.length) { w = w.map((x) => ({ ...x, ok: true })); set({ phase: 'say', words: w, hint: '', note: n === 1 ? 'أحسنت، كل الكلمات واضحة.' : 'أحسنت، صارت واضحة.' }); SND.tap(); await sleep(900); return { ok: true, miss: [] as string[], url, t: last } }
        if (n < max) { set({ phase: 'say', words: w, hint: '', note: 'لم أسمع الكلمات البرتقالية واضحة. اسمعها، ثم قل الجملة كلها.' }); for (const x of bad.slice(0, 3)) await say(x.w.replace(/[.,!?]/g, '')); await say(line) }
      }
      if (w) { set({ phase: 'say', words: w, note: 'سنتدرّب عليها مرة أخرى في المحادثة القادمة.' }); await sleep(1500) }
      return { ok: false, miss: (w ?? []).filter((x) => !x.ok).map((x) => x.w.replace(/[.,!?]/g, '')), url, t: last }
    }
    const ask = async (q: Q, at: number, follow = false): Promise<string> => {
      const g = { full: false, topic: false, more: false, clear: 0, fix: false }, all: string[] = []; let url = '', silent = 0, state: 'great' | 'good' | 'low' | 'mute' = 'great', fix = '', cur: string[] = [], model = false
      l.help = d.need; setUi({ phase: 'say', at, text: q.q, show: false, hint: d.need ? q.h : '' }); await say(q.q)
      for (let n = 0; n < 7; n++) {
        const r = await listen()
        if (l.cmd === 'again') { n--; set({ phase: 'say' }); await say(q.q); continue }
        if (!r.spoke) {
          l.help = true; state = 'low'
          if (++silent === 1) { set({ phase: 'say', show: true, hint: q.h, note: 'خذ وقتك. ابدأ هكذا:' }); await say(q.q); continue }
          if (silent === 2) { await pause('لم نسمعك. عندما تجهز، اضغط وتكلّم.'); continue }
          model = true; break
        }
        url = r.url
        if (r.texts == null) { state = 'mute'; break } // الجهاز لا يفهم الكلام: يكفي أنه تكلم
        cur = r.texts; const j = judge(cur, q.k); set({ you: cur[0], note: '' })
        if (!j.clear && j.n > 2) { state = 'low'; if (g.clear++ < 1) { set({ phase: 'say', show: true, note: 'لم أسمعك بوضوح. قرّب الجهاز منك، وقلها ببطء.' }); await say('Sorry, can you say that again?'); continue } model = true; break }
        all.push(cur[0])
        if (!j.full) { state = 'low'; if (!g.full) { g.full = true; l.help = true; set({ phase: 'say', hint: q.h, note: 'قلها في جملة كاملة:' }); await say('Can you say it in a full sentence?'); continue } model = true; break }
        if (!j.topic && !follow) { state = 'low'; if (!g.topic) { g.topic = true; set({ phase: 'say', show: true, hint: q.h, note: 'لم أفهم جوابك عن هذا السؤال. اقرأه وأجب مرة أخرى.' }); await say(q.q); continue } model = true; break }
        if (j.fix && !g.fix) {
          g.fix = true; fix = j.fix.line; const keep = { q: q.q, you: cur[0] }
          setUi({ phase: 'say', at, text: fix, show: true, you: keep.you, note: `قريب. ${j.fix.why} قلها هكذا:` }); await say('Almost. Say it like this.')
          const z = await repeat(fix, at, { you: keep.you, note: `${j.fix.why} قلها هكذا:` }, 2); state = z.ok ? 'good' : 'low'; if (z.url) url = z.url
          break
        }
        if (state === 'low') state = 'good'
        if (!j.more && !g.more && !follow) { g.more = true; set({ phase: 'say', hint: 'because ...   /   and ...   /   with ...', note: 'زد معلومة: لماذا؟ متى؟ مع من؟' }); await say('Tell me more.'); continue }
        break
      }
      if (model && q.m) { const z = await repeat(q.m, at, { note: 'اسمع هذا الجواب، ثم قله بصوتك:', you: '' }, 2); if (z.url) url = z.url }
      const t = all.join(' '), j = judge([t], q.k), ok = state === 'mute' ? undefined : state === 'great'
      out.push({ q: q.q, t: t || cur[0] || '', help: l.help, full: j.full && !model, more: j.more, url, m: q.m, ok, ...(fix ? { fix } : {}), ...(model && q.m ? { fix: q.m } : {}) })
      set({ phase: 'say', note: '', hint: '', words: undefined })
      await say(state === 'great' ? YES[(at + d.id) % YES.length] : state === 'good' ? 'Good. That is right now.' : "OK. Let's go on.")
      return [t, ...cur].join(' ')
    }
    try {
      if (now === 'hear') {
        for (let i = 0; i < hear.length; i++) {
          const [who, line] = hear[i], z = await repeat(line, i, { who })
          out.push({ q: line, t: z.t, help: z.miss.length > 2, full: true, more: true, url: z.url, ok: z.ok, miss: z.miss })
        }
      }
      else {
        const L = C[now]
        for (let i = 0; i < L.length; i++) {
          const t = await ask(L[i], i), f = now === 'chat' ? L[i].f?.find((x) => has(t, x.k)) : null
          if (f) await ask({ q: f.q, h: f.h }, i, true)
        }
      }
      alive(); setUi(null); setLog(out); SND.win()
      await save(now, out)
    } catch (e) { if (!(e instanceof Gone)) { setUi(null); setErr('توقفت المحادثة. حاول مرة أخرى.') } else if (l.n === me) setUi(null) }
  }
  const save = async (p: Part, out: Log[]) => {
    setBusy(true); setErr('')
    try { await rpc('talk_save', { p_step: d.id, p_part: p, p_log: out.map(({ q, t, help, full, more, ok, miss, fix }) => ({ q, t: t.slice(0, 400), help, full, more, ok, miss, fix })), p_secs: Math.round((Date.now() - life.current.t0) / 1000) }); setD((x) => x && ({ ...x, parts: [...new Set([...x.parts, p])] })) }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const next = () => { hush(); const i = parts.indexOf(now), rest = d.done ? parts.slice(i + 1) : parts.filter((p) => p !== now && !d.parts.includes(p)); setLog(null); if (rest.length) setPart(rest[0]); else { SND.win(); setEnd(true) } }
  const idx = parts.indexOf(now)

  if (end) return <Shell onExit={onExit}><h1>أنهيت محادثة اليوم</h1><p>الجمل التي لم تكن واضحة تعود إليك في المرة القادمة. المحادثة التالية تنفتح لك في يوم الدوام القادم.</p><button type="button" className="gd-go" onClick={onExit}>إلى واجباتي</button></Shell>
  if (log) return (
    <Shell onExit={onExit}><h1>{now !== 'hear' ? 'اسمع نفسك' : log.some((x) => x.ok === false) ? 'جمل تحتاج تدريبًا' : log.every((x) => x.ok) ? 'أحسنت، قلتها كلها بوضوح' : 'انتهى الاستماع'}</h1>
      {now === 'hear' ? log.some((x) => x.ok === false) && <><p>البرتقالي لم أسمعه واضحًا. قارن صوتك بالصوت الصحيح.</p><ol className="tk-rev">{log.filter((x) => x.ok === false).map((x, i) => <li key={i}><p dir="ltr" lang="en"><Words w={x.q.split(' ').map((w) => ({ w, ok: !x.miss?.includes(w.replace(/[.,!?]/g, '')) }))} /></p><div className="dy-row">{x.url && <button type="button" onClick={() => { hush(); void new Audio(x.url).play().catch(() => {}) }}>صوتي</button>}<button type="button" onClick={() => speak([x.q], 0.8)}>الصحيح</button></div></li>)}</ol></>
        : <><p>اسمع جوابك، ثم اسمع جوابًا صحيحًا.</p><ol className="tk-rev">{log.map((x, i) => <li key={i}><p dir="ltr" lang="en">{x.q}</p>{x.fix && <p className="tk-fix" dir="ltr" lang="en">{x.fix}</p>}<div className="dy-row">{x.url ? <button type="button" onClick={() => { hush(); void new Audio(x.url).play().catch(() => {}) }}>جوابي</button> : <span>لم تجب</span>}{(x.fix ?? x.m) && <button type="button" onClick={() => speak([(x.fix ?? x.m)!], 0.88)}>{x.fix ? 'الصحيح' : 'مثال'}</button>}</div></li>)}</ol></>}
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
  const n = now === 'hear' ? hear.length : C[now].length
  return (
    <Shell onExit={onExit}><div className="dy-seg" role="img" aria-label={`${ui.at + 1} من ${n}`}>{Array.from({ length: n }, (_, i) => <i key={i} className={i < ui.at ? 'on' : i === ui.at ? 'at' : ''} />)}</div>
      <section className={'tk-card ' + ui.phase}>
        {ui.who && <small dir="auto">{ui.who}</small>}
        {ui.show ? <p className="tk-en" dir="ltr" lang="en">{ui.words ? <Words w={ui.words} /> : ui.text}</p> : <button type="button" className="tk-peek" onClick={() => setUi({ ...ui, show: true })}>أرني السؤال مكتوبًا</button>}
      </section>
      {ui.you && <p className="tk-you" dir="ltr" lang="en">{ui.you}</p>}
      {(ui.note || ui.hint) && <div className="tk-hint">{ui.note && <p>{ui.note}</p>}{ui.hint && <p className="tk-en" dir="ltr" lang="en">{ui.hint}</p>}</div>}
      <div className="tk-foot" aria-live="polite">
        {ui.phase === 'pause' ? <button type="button" className="gd-go" onClick={() => { wakeAudio(); life.current.go?.() }}>أنا جاهز</button>
          : ui.phase === 'listen' ? <><div className="tk-lv"><i ref={bar} /></div><button type="button" className="gd-go tk-on" onClick={() => life.current.cur?.stop()}>تكلّم الآن. اضغط عندما تنتهي</button></>
            : <p className="tk-st">{ui.phase === 'say' ? 'استمع' : 'لحظة'}</p>}
        {ui.phase === 'listen' && <div className="dy-row"><button type="button" className="gd-low" onClick={() => { life.current.cmd = 'again'; life.current.cur?.drop() }}>أعد الصوت</button>
          {!ui.rep && !ui.hint && <button type="button" className="gd-low" onClick={() => { life.current.help = true; const q = C[now as 'quick' | 'chat'], c = q.find((x) => x.q === ui.text) ?? q.flatMap((x) => x.f ?? []).find((x) => x.q === ui.text); setUi({ ...ui, hint: c?.h ?? '' }) }}>ساعدني</button>}</div>}
      </div>
    </Shell>
  )
}
const Shell = ({ onExit, children }: { onExit: () => void; children: React.ReactNode }) => <div className="tk"><header><button type="button" onClick={onExit}>→ واجباتي</button><b>محادثة الإنجليزية</b></header><main>{children}</main></div>
const Words = ({ w }: { w: Word[] }) => <>{w.map((x, i) => <span key={i} className={x.ok ? 'tk-ok' : 'tk-no'}>{x.w}{' '}</span>)}</>
