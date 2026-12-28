/** 🗣️ محادثة الإنجليزية: قصة يسمعها ← جمل جاهزة يبدّل فيها ← ردّ بسرعة ← محادثة. الجهاز يسأل ويفهم ويصحّح. الكلمة غير الواضحة تُعاد، ولا مدح إلا لما يستحق، ولا علامة. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { toTop } from './readText'
import { SND, closeEar, loadEar, take, wakeAudio } from './talkEar'
import type { Heard, Take } from './talkEar'
import { check, has, judge } from './talkJudge'
import type { Word } from './talkJudge'
import { TalkStory } from './TalkStory'
import type { Story } from './TalkStory'
import { hush, say as voice, warm } from './talkVoice'
import './talk.css'

interface Q { q: string; k?: string; h: string; m?: string; /** سؤال عن القصة: جوابه قصير، فلا نطلب زيادة */ s?: number; f?: { k: string; q: string; h: string }[] }
export interface TalkStep { id: number; title: string; goal: string; parts: string[]; done: boolean; need: boolean; again?: string[]; /** حساب تجريبي فتح يومًا ليس دوره: لا يُحفظ */ trial?: boolean; days?: [number, string][] | null; content: { story?: Story; swap?: Swap[]; hear: [string, string][]; quick: Q[]; chat: Q[] } }
/** جملة جاهزة: الفراغات في p، ومثالها e، وكلمات التبديل ثم الجملة كاملة في c */
interface Swap { p: string; ar: string; e: string; c: [string, string][] }
type Part = 'story' | 'swap' | 'hear' | 'quick' | 'chat'
interface Log { q: string; t: string; help: boolean; full: boolean; more: boolean; url: string; m?: string; /** قالها بوضوح وبلا تصحيح */ ok?: boolean; miss?: string[]; fix?: string }
interface UI { phase: 'say' | 'listen' | 'think' | 'pause'; at: number; who?: string; text?: string; show?: boolean; hint?: string; you?: string; note?: string; words?: Word[]; /** يعيد جملة، فلا حاجة إلى «ساعدني» */ rep?: boolean; /** معنى الجملة الجاهزة */ ar?: string; /** كلمات يضعها في الفراغات */ cue?: string }
const PART: Record<Part, { t: string; s: string }> = {
  story: { t: 'القصة', s: 'تسمع قصة قصيرة وأنت ترى كلامها، ثم تسمعها بأذنك فقط، ثم تجيب عن ثلاثة أسئلة.' },
  swap: { t: 'بدّل', s: 'جملة جاهزة تنفعك في كلامك. تسمعها وتقولها، ثم تبدّل كلمات فيها، ثم تقولها عن نفسك.' },
  hear: { t: 'اسمع وأعد', s: 'تسمع جملة، ثم تقولها بصوتك. الكلمة التي لم أسمعها واضحة تصير برتقالية، فتعيدها.' },
  quick: { t: 'ردّ بسرعة', s: 'تسمع سؤالًا ولا تراه، ثم تجيب. حاول أن تجيب بجملة، وأن تزيد معلومة.' },
  chat: { t: 'محادثة', s: 'محادثة كاملة. أجب، والجهاز يكمل معك حسب جوابك.' },
}
const SMALL = /^(a|an|the|and|or|to|of|in|at|is|it|but|so|do|i'm|she's|they're)[.,!?]*$/i
const YES = ['Great!', "That's interesting.", 'Nice answer!', 'Good for you!', 'I like that.', 'Well done!']
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
class Gone extends Error {}

/** load وsave من الشاشة التي تفتحها: الطالب من حسابه، والإدارة للتجربة بلا حفظ */
export function TalkPlay({ step: first, load, save: keep, back = 'واجباتي', onExit }: { step: number; load: (step: number) => Promise<TalkStep>; save?: (step: number, part: string, log: object[], secs: number) => Promise<unknown>; back?: string; onExit: () => void }) {
  const [step, setStep] = useState(first)
  const [d, setD] = useState<TalkStep | null>(null), [err, setErr] = useState(''), [ear, setEar] = useState<boolean | null>(null), [pc, setPc] = useState(0)
  const [part, setPart] = useState<Part | null>(null), [ui, setUi] = useState<UI | null>(null), [log, setLog] = useState<Log[] | null>(null), [end, setEnd] = useState(false), [busy, setBusy] = useState(false), [mic, setMic] = useState(false), [tale, setTale] = useState(false)
  const life = useRef({ n: 0, cur: null as Take | null, cmd: '' as '' | 'again', go: null as null | (() => void), help: false, t0: 0, idle: 0 }), bar = useRef<HTMLElement>(null)
  const boot = useCallback(() => { setErr(''); load(step).then(setD).catch((e) => setErr(e.message)) }, [step, load])
  useEffect(() => { boot(); void warm(step) }, [boot, step])
  useEffect(() => { loadEar(setPc).then(setEar); const l = life.current; return () => { l.n++; l.cur?.drop(); hush(); closeEar() } }, [])
  useEffect(() => { toTop() }, [part, log, end])
  if (err && !d) return <Shell back={back} onExit={onExit}><p className="dy-err">{err}</p><button type="button" className="gd-go" onClick={boot}>حاول مرة أخرى</button></Shell>
  if (!d) return <Shell back={back} onExit={onExit}><h1>لحظات ونبدأ</h1></Shell>
  const C = d.content
  // جمل المرة الماضية التي لم تكن واضحة تأتي أولًا
  const hear: [string, string][] = [...(d.again ?? []).map((x): [string, string] => ['من المرة الماضية', x]), ...C.hear]
  const swap = C.swap ?? [], size = (p: Part) => (p === 'story' ? C.story?.q.length ?? 0 : p === 'swap' ? swap.reduce((a, x) => a + x.c.length + 2, 0) : p === 'hear' ? hear.length : C[p].length)
  const parts = (['story', 'hear', 'swap', 'quick', 'chat'] as Part[]).filter(size)
  const left = parts.filter((p) => d.done || !d.parts.includes(p)), now = part ?? left[0] ?? parts[0]

  const play = async () => {
    const l = life.current, me = ++l.n, alive = () => { if (l.n !== me) throw new Gone() }
    if (now === 'story') { setPart('story'); SND.tap(); setErr(''); life.current.t0 = Date.now(); setTale(true); return }
    setPart(now); SND.tap(); wakeAudio(); setErr(''); setMic(false); setLog(null); l.t0 = Date.now(); l.idle = 0
    const say = async (t: string) => { alive(); await voice(t, d.need ? 0.85 : 1); alive() }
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
        if (!j.more && !g.more && !follow && !q.s) { g.more = true; set({ phase: 'say', hint: 'because ...   /   and ...   /   with ...', note: 'زد معلومة: لماذا؟ متى؟ مع من؟' }); await say('Tell me more.'); continue }
        break
      }
      if (model && q.m) { const z = await repeat(q.m, at, { note: 'اسمع هذا الجواب، ثم قله بصوتك:', you: '' }, 2); if (z.url) url = z.url }
      const t = all.join(' '), j = judge([t], q.k), ok = state === 'mute' ? undefined : state === 'great'
      out.push({ q: q.q, t: t || cur[0] || '', help: l.help, full: j.full && !model, more: j.more, url, m: q.m, ok, ...(fix ? { fix } : {}), ...(model && q.m ? { fix: q.m } : {}) })
      set({ phase: 'say', note: '', hint: '', words: undefined })
      await say(state === 'great' ? YES[(at + d.id) % YES.length] : state === 'good' ? 'Good. That is right now.' : "OK. Let's go on.")
      return [t, ...cur].join(' ')
    }
    /** الجملة الجاهزة: يقولها كما هي ← يبدّل كلماتها ← يقولها من عنده */
    const change = async (x: Swap, at: number) => {
      const ar = x.ar, a = await repeat(x.e, at, { who: 'اسمع وقلها', ar }, 2)
      out.push({ q: x.e, t: a.t, help: a.miss.length > 2, full: true, more: true, url: a.url, m: x.e, ok: a.ok, miss: a.miss, ...(a.ok === false ? { fix: x.e } : {}) })
      for (let i = 0; i < x.c.length; i++) {
        const [cue, line] = x.c[i], p: Partial<UI> = { who: 'ضع هذه الكلمات في الفراغات، وقل الجملة كلها', cue, ...(d.id <= 10 ? { ar } : {}) }; let z: Awaited<ReturnType<typeof repeat>> | null = null, first = false, silent = 0
        for (;;) {
          setUi({ phase: 'say', at: at + 1 + i, text: x.p, show: true, rep: true, ...p }); await sleep(500)
          const r = await listen({ quiet: 1700, wait: 11000 })
          if (l.cmd === 'again') { await say(x.e); continue }
          if (!r.spoke) { if (++silent > 1) break; await pause('ضع الكلمات في الفراغات بالترتيب. عندما تجهز، اضغط وتكلّم.'); continue }
          if (r.texts == null) { z = { ok: undefined, miss: [], url: r.url, t: '' }; break }
          const w = check(line, r.texts); if (w.some((y) => !y.ok && !SMALL.test(y.w))) { set({ words: w, text: line, you: r.texts[0] }); break }
          first = true; z = { ok: true, miss: [], url: r.url, t: r.texts[0] }; setUi({ phase: 'say', at: at + 1 + i, text: line, show: true, rep: true, words: w.map((y) => ({ ...y, ok: true })), note: 'أحسنت، بدّلتها وحدك.' }); SND.tap(); await say(line); break
        }
        z ??= await repeat(line, at + 1 + i, { who: 'اسمع وقلها', note: 'هكذا تصير الجملة. اسمعها، ثم قلها:' }, 2)
        out.push({ q: line, t: z.t, help: !first, full: true, more: true, url: z.url, m: line, ok: z.ok, miss: z.miss, ...(z.ok === false ? { fix: line } : {}) })
      }
      const n = at + 1 + x.c.length, frame = x.p.replace(/___/g, ' '), own = { who: 'الآن من عندك: ضع كلماتك أنت', ar, text: x.p, show: true, rep: true }
      let t = '', url = '', ok: boolean | undefined = false, fix = ''
      for (let k = 0; k < 3; k++) {
        setUi({ phase: 'say', at: n, ...own, note: k ? 'مثل هذه، لكن بكلماتك أنت:' : '', hint: k ? x.e : '' }); if (k) await say(x.e); else await sleep(500)
        const r = await listen({ quiet: 2000, wait: 12000 })
        if (l.cmd === 'again') { k--; await say(x.e); continue }
        if (!r.spoke) { if (k === 1) await pause('فكّر في كلمة واحدة، ثم قل الجملة. عندما تجهز، اضغط وتكلّم.'); continue }
        url = r.url; if (r.texts == null) { ok = undefined; break }
        t = r.texts[0]; const w = check(frame.trim(), r.texts), j = judge(r.texts); set({ you: t })
        if (j.fix) { fix = j.fix.line; const z = await repeat(fix, n, { you: t, note: `${j.fix.why} قلها هكذا:` }, 2); ok = z.ok; break }
        if (w.filter((y) => y.ok).length >= w.length * 0.7) { ok = true; break }
      }
      if (ok) { setUi({ phase: 'say', at: n, ...own, you: t, note: 'أحسنت. هذه جملتك أنت.' }); await say(YES[(n + d.id) % YES.length]) }
      out.push({ q: x.p, t, help: ok === false, full: true, more: true, url, m: x.e, ok, ...(fix ? { fix } : ok === false ? { fix: x.e } : {}) })
    }
    try {
      if (now === 'swap') { let at = 0; for (const x of swap) { await change(x, at); at += x.c.length + 2 } }
      else if (now === 'hear') {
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
    if (d.trial || !keep) { setD((x) => x && ({ ...x, parts: [...new Set([...x.parts, p])] })); return }
    setBusy(true); setErr('')
    try { await keep(d.id, p, out.map(({ q, t, help, full, more, ok, miss, fix }) => ({ q, t: t.slice(0, 400), help, full, more, ok, miss, fix })), Math.round((Date.now() - life.current.t0) / 1000)); setD((x) => x && ({ ...x, parts: [...new Set([...x.parts, p])] })) }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const next = () => { hush(); const i = parts.indexOf(now), rest = d.done ? parts.slice(i + 1) : parts.filter((p) => p !== now && !d.parts.includes(p)); setLog(null); if (rest.length) setPart(rest[0]); else { SND.win(); setEnd(true) } }
  const idx = parts.indexOf(now)
  const told = (out: Log[]) => { setPart('story'); setTale(false); setLog(out); SND.win(); void save('story', out) }

  if (ear === null && now !== 'story') return <Shell back={back} onExit={onExit}><h1>{pc && pc < 99 ? 'ينزل برنامج المحادثة' : 'لحظات ونبدأ'}</h1><p>{pc && pc < 99 ? 'ينزل مرة واحدة فقط على هذا الجهاز. أبقِ الصفحة مفتوحة.' : 'يجهز الجهاز ليسمعك.'}</p><div className="tk-load"><i style={{ width: `${pc}%` }} /></div></Shell>
  if (end) return <Shell back={back} onExit={onExit}><h1>أنهيت محادثة اليوم</h1><p>الجمل التي لم تكن واضحة تعود إليك في المرة القادمة. المحادثة التالية تنفتح لك في يوم الدوام القادم.</p><button type="button" className="gd-go" onClick={onExit}>{back === 'واجباتي' ? 'إلى واجباتي' : back}</button></Shell>
  if (tale && C.story) return <Shell back={back} onExit={onExit}><TalkStory key={d.id} s={C.story} slow={d.need} onDone={told} /></Shell>
  if (log) return (
    <Shell back={back} onExit={onExit}><h1>{now === 'story' ? log.every((x) => x.ok) ? 'أحسنت، فهمت القصة كلها' : 'أكملت القصة' : now !== 'hear' ? 'اسمع نفسك' : log.some((x) => x.ok === false) ? 'جمل تحتاج تدريبًا' : log.every((x) => x.ok) ? 'أحسنت، قلتها كلها بوضوح' : 'انتهى الاستماع'}</h1>
      {now === 'story' ? <p>الآن جاء دورك في الكلام.</p> : now === 'hear' ? log.some((x) => x.ok === false) && <><p>البرتقالي لم أسمعه واضحًا. قارن صوتك بالصوت الصحيح.</p><ol className="tk-rev">{log.filter((x) => x.ok === false).map((x, i) => <li key={i}><p dir="ltr" lang="en"><Words w={x.q.split(' ').map((w) => ({ w, ok: !x.miss?.includes(w.replace(/[.,!?]/g, '')) }))} /></p><div className="dy-row">{x.url && <button type="button" onClick={() => { hush(); void new Audio(x.url).play().catch(() => {}) }}>صوتي</button>}<button type="button" onClick={() => void voice(x.q, 0.9)}>الصحيح</button></div></li>)}</ol></>
        : <><p>اسمع جوابك، ثم اسمع جوابًا صحيحًا.</p><ol className="tk-rev">{log.filter((x) => now !== 'swap' || x.ok === false || x.q.includes('___')).map((x, i) => <li key={i}><p dir="ltr" lang="en">{x.q.includes('___') ? <Frame t={x.q} /> : x.q}</p>{x.fix && <p className="tk-fix" dir="ltr" lang="en">{x.fix}</p>}<div className="dy-row">{x.url ? <button type="button" onClick={() => { hush(); void new Audio(x.url).play().catch(() => {}) }}>جوابي</button> : <span>لم تجب</span>}{(x.fix ?? x.m) && <button type="button" onClick={() => void voice((x.fix ?? x.m)!)}>{x.fix ? 'الصحيح' : 'مثال'}</button>}</div></li>)}</ol></>}
      {err ? <><p className="dy-err">لم يُحفظ ما أنجزته. {err}</p><button type="button" className="gd-go" disabled={busy} onClick={() => save(now, log)}>احفظ مرة أخرى</button></> : <button type="button" className="gd-go" disabled={busy} onClick={next}>{busy ? 'لحظة…' : 'التالي'}</button>}</Shell>
  )
  if (!ui) return (
    <Shell back={back} onExit={onExit}><ol className="tk-steps">{parts.map((p, i) => <li key={p} className={i < idx || (!d.done && d.parts.includes(p)) ? 'd' : i === idx ? 'n' : ''}>{PART[p].t}</li>)}</ol>
      <h1>{PART[now].t}</h1><p>{PART[now].s}</p>
      {mic && <p className="dy-err">لم يُفتح الميكروفون. اضغط «سماح» عندما يسألك الجهاز. وإن لم يسألك، فاطلب من أحد في البيت أن يسمح به من إعدادات المتصفح.</p>}
      {err && <p className="dy-err">{err}</p>}
      {ear === false && <p className="tk-soft">هذا الجهاز لا يفهم الكلام، لكنه يسألك ويسمعك. أكمل محادثتك.</p>}
      <button type="button" className="gd-go" onClick={play}>{mic ? 'حاول مرة أخرى' : 'ابدأ'}</button>
      {!!d.days?.length && <details className="dy-later"><summary>للتجربة فقط: افتح أي يوم أو أي خطوة</summary><div className="tk-days">{d.days.map(([i, t]) => <button key={i} type="button" className={i === d.id ? 'on' : ''} onClick={() => { if (i === d.id) return; setPart(null); setD(null); setStep(i) }}>{i}. {t}</button>)}</div><div className="tk-days">{parts.map((p) => <button key={p} type="button" className={p === now ? 'on' : ''} onClick={() => setPart(p)}>{PART[p].t}</button>)}</div>{d.trial && <p>هذه تجربة، فلا يُحفظ ما تفعله فيها.</p>}</details>}</Shell>
  )
  const n = size(now)
  return (
    <Shell back={back} onExit={onExit}><div className="dy-seg" role="img" aria-label={`${ui.at + 1} من ${n}`}>{Array.from({ length: n }, (_, i) => <i key={i} className={i < ui.at ? 'on' : i === ui.at ? 'at' : ''} />)}</div>
      <section className={'tk-card ' + ui.phase}>
        {ui.who && <small dir="auto">{ui.who}</small>}
        {ui.show ? <p className="tk-en" dir="ltr" lang="en">{ui.words ? <Words w={ui.words} /> : ui.text?.includes('___') ? <Frame t={ui.text} /> : ui.text}</p> : <button type="button" className="tk-peek" onClick={() => setUi({ ...ui, show: true })}>أرني السؤال مكتوبًا</button>}
        {ui.cue && !ui.words && <div className="tk-cue" dir="ltr" lang="en">{ui.cue.split(' · ').map((x, i) => <b key={i}>{x}</b>)}</div>}{ui.ar && <p className="tk-ar">{ui.ar}</p>}
      </section>
      {ui.you && <p className="tk-you" dir="ltr" lang="en">{ui.you}</p>}
      {(ui.note || ui.hint) && <div className="tk-hint">{ui.note && <p>{ui.note}</p>}{ui.hint && <p className="tk-en" dir="ltr" lang="en">{ui.hint}</p>}</div>}
      <div className="tk-foot" aria-live="polite">
        {ui.phase === 'pause' ? <button type="button" className="gd-go" onClick={() => { wakeAudio(); life.current.go?.() }}>أنا جاهز</button>
          : ui.phase === 'listen' ? <><div className="tk-lv"><i ref={bar} /></div><button type="button" className="gd-go tk-on" onClick={() => life.current.cur?.stop()}>تكلّم الآن. اضغط عندما تنتهي</button></>
            : <p className="tk-st">{ui.phase === 'say' ? 'استمع' : 'لحظة'}</p>}
        {ui.phase === 'listen' && <div className="dy-row"><button type="button" className="gd-low" onClick={() => { life.current.cmd = 'again'; life.current.cur?.drop() }}>{ui.text?.includes('___') ? 'أسمعني المثال' : 'أعد الصوت'}</button>
          {!ui.rep && !ui.hint && <button type="button" className="gd-low" onClick={() => { life.current.help = true; const q = C[now as 'quick' | 'chat'], c = q.find((x) => x.q === ui.text) ?? q.flatMap((x) => x.f ?? []).find((x) => x.q === ui.text); setUi({ ...ui, hint: c?.h ?? '' }) }}>ساعدني</button>}</div>}
      </div>
    </Shell>
  )
}
const Shell = ({ back, onExit, children }: { back: string; onExit: () => void; children: React.ReactNode }) => <div className="tk"><header><button type="button" onClick={onExit}>→ {back}</button><b>محادثة الإنجليزية</b></header><main>{children}</main></div>
const Frame = ({ t }: { t: string }) => <>{t.split('___').map((x, i) => <span key={i}>{i > 0 && <i className="tk-gap" />}{x}</span>)}</>
const Words = ({ w }: { w: Word[] }) => <>{w.map((x, i) => <span key={i} className={x.ok ? 'tk-ok' : 'tk-no'}>{x.w}{' '}</span>)}</>
