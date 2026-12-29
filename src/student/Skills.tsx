/** مهارات الدرس: ما شرحته المعلمة ينزل مهاراتٍ. الغلط: شرح، ثم سؤالان صحيحان متتاليان على الفكرة نفسها. والكويز في آخر الدرس بلا كشف للإجابات. */
import { useEffect, useRef, useState } from 'react'
import { ItemView, Passage, Tx, Venn, complete } from '../features/paths/item'
import type { PItem } from '../features/paths/item'
import { SND as SN, N, sb, tone } from './core'
import { pilotLog } from './Paths'
import { MathFig, MATH } from '../features/paths/MathAsk'
import { Arq, Demo, Ear, Hear, Steps, Where, toolHint } from '../features/paths/WordAsk'
import type { HowTo } from '../features/paths/WordAsk'
import { Keys } from '../features/paths/Keys'
import { UNITS, goalFn, unitAt } from '../features/paths/units'
import { Lab, hasLab, labName } from '../features/paths/Lab'
import { Board } from './Board'
import './paths.css'

export const SND = { ...SN, ok: () => { tone(784, 0.1); tone(1175, 0.16, 0.08) }, no: () => tone(262, 0.2) }

export interface SkillGoal { id: string; skill: string; star: boolean; /** أفكار الهدف بالترتيب */ ideas?: string[]; status: 'new' | 'open' | 'done' | 'stuck'; today: boolean; /** على الدفتر، أو تسجيل صوتي */ job?: 'book' | 'rec' | 'story'; back?: 'sup' | 'teacher' | false }
export interface SkillLesson { id: number; title: string; subj: string; en: boolean; goals: SkillGoal[]; quiz: 'open' | 'today' | 'done' | null }
export interface SkillList { on: boolean; lessons: SkillLesson[]; /** تقدّم كل مادة */ progs: { subj: string; done: number; total: number }[] }
/** لكل درسين أو ثلاثة دالة (رقم الهدف يبدأ برقم الدرس). تعطّل واحدة لا يُخفي باقي المواد */
export const skillFn = (goal: string) => goal[0] === 'd' ? 'skills-tasks' : goal[0] === 'b' ? 'recall' : goalFn(goal)
/** وحدات صفّه كما كانت آخر مرة، حتى لا نسأل دوال الصفوف الأخرى. تتغيّر وحدها حين تتغيّر عند الخادم */
const UK = 'banan-units', known = (): number[] => { try { const l = JSON.parse(localStorage.getItem(UK) ?? ''); return Array.isArray(l) && l.length ? l : UNITS.map((u) => u.id) } catch { return UNITS.map((u) => u.id) } }
export async function skillsList(): Promise<SkillList> {
  type Part = { on: boolean; subj?: string; units?: number[]; lessons: SkillLesson[]; prog?: { done: number; total: number } }
  const had = known(), get = (g: string) => skillsCall<Part>({ action: 'list' }, g).catch(() => ({ on: false, lessons: [] }) as Part), parts = (ids: number[]) => UNITS.filter((u) => ids.includes(u.id)).flatMap((u) => u.parts)
  const l = await Promise.all([...parts(had), 'd'].map(get)), units = l[l.length - 1].units
  if (units) { const more = parts(units.filter((u) => !had.includes(u))); if (more.length) l.unshift(...await Promise.all(more.map(get))); try { localStorage.setItem(UK, JSON.stringify(units)) } catch { /* */ } }
  const progs: SkillList['progs'] = []
  for (const x of l) if (x.on && x.prog && x.subj) { const o = progs.find((y) => y.subj === x.subj); if (o) { o.done += x.prog.done; o.total += x.prog.total } else progs.push({ subj: x.subj, ...x.prog }) }
  // مهام الدفتر والتسجيل تأتي بعد مهارات الدرس نفسه
  const lessons = l.slice(0, -1).flatMap((x) => x.lessons).sort((a, b) => a.id - b.id)
  for (const j of l[l.length - 1].lessons) { const o = lessons.find((x) => x.id === j.id); if (o) o.goals = [...o.goals.filter((g) => !g.star), ...j.goals, ...o.goals.filter((g) => g.star)]; else lessons.push({ ...j, quiz: null }) }
  return { on: l.some((x) => x.on), lessons, progs }
}
export async function skillsCall<T>(body: Record<string, unknown>, goal: string): Promise<T> {
  if (!sb) throw new Error('الموقع غير متصل.')
  const { data, error } = await sb.functions.invoke(skillFn(goal), { body })
  if (error) { pilotLog(`مهارات الدرس: ${error.message} (${body.action})`); throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.') }
  if (data?.error) throw new Error(data.error)
  return data as T
}
/** المهارة التالية في الدرس: الأساسية أولًا، ثم المميزة */
export const nextGoal = (l: SkillLesson) => l.goals.find((g) => g.status === 'open' && !g.star) ?? l.goals.find((g) => g.status === 'new' && !g.star) ?? l.goals.find((g) => g.star && (g.status === 'new' || g.status === 'open'))
export const BACK = { teacher: 'أعادتها إليك معلمتك لتحسّنها', sup: 'أعادها إليك مشرفك لتكملها' }
export const SkillTicks = ({ l }: { l: SkillLesson }) => <ul className="sk-l">{l.goals.map((g) => <li key={g.id} className={g.status === 'done' ? 'd' : g.star ? 's' : ''}><i aria-hidden="true">{g.status === 'done' ? '✓' : g.star ? '★' : ''}</i><span>{g.star ? 'مهارة مميزة: ' : g.job === 'book' ? 'على الدفتر: ' : g.job === 'story' ? 'اكتب: ' : g.job ? 'بصوتك: ' : ''}{g.skill}{g.back && <small>{BACK[g.back]}</small>}{g.status === 'stuck' && <small>ستشرحها لك معلمتك</small>}</span></li>)}</ul>

export type SQ = PItem & { num?: boolean }
interface View { /** أي فكرة من الهدف: رقمها، وعدد الأفكار، واسمها */ at?: [number, number, string]; /** مثال محلول لهذه الفكرة، وfirst: لم يره بعد */ how?: HowTo | null; first?: boolean; k: number; q: SQ; fix: { need: number; idea: string } | null; n: number; i: number }
export interface Pass { title: string; text: string }
export const theme = (goal: string) => { const u = unitAt(parseInt(goal.replace('d', ''))); return `pa pt-dark th-${u.th}${u.grade <= 3 ? ' kid' : ''}` }
interface Start extends View { en: boolean; passage: Pass | null; skill: string; star: boolean; body: string; ex: string[]; fresh: boolean; back: boolean }
interface Next { id: string; skill: string; star?: boolean }
interface Ans extends Partial<View> { ok?: boolean; again?: boolean; why?: string; more?: string; steps?: string[]; solution?: unknown; stop?: boolean; end: { fixed: string[]; stuck: string[]; next: Next | null; star: boolean } | null }

/** كتابة العناصر: يكتب العنصر ويضيفه، ويحذفه بالضغط عليه. ومعه زر للمجموعة الخالية */
function SetBox({ v, set, num, text, setText, off, items }: { /** أسماء جاهزة: يضغط الاسم بدل أن يكتبه */ items?: string[]; v: unknown; set: (v: unknown) => void; num?: boolean; text: string; setText: (t: string) => void; off?: boolean }) {
  const l = (Array.isArray(v) ? v : []) as string[], box = useRef<HTMLInputElement>(null)
  const add = () => { const p = parts(text); if (!p.length) return; SND.tap(); set([...l, ...p]); setText(''); box.current?.focus() }
  return (
    <div className="sk-set">
      <div className="sk-line" aria-live="polite"><b aria-hidden="true">{'{'}</b>{l.map((x, i) => <button key={i} type="button" disabled={off} aria-label={`احذف ${x}`} onClick={() => set(l.length > 1 ? l.filter((_, k) => k !== i) : undefined)}>{x}</button>)}{!l.length && <span>{Array.isArray(v) ? 'مجموعة خالية' : ''}</span>}<b aria-hidden="true">{'}'}</b></div>
      {!off && items && <div className="sk-pick">{items.map((x) => <button key={x} type="button" aria-pressed={l.includes(x)} onClick={() => { SND.tap(); const n = l.includes(x) ? l.filter((y) => y !== x) : [...l, x]; set(n.length ? n : undefined) }}>{x}</button>)}</div>}
      {!off && <>{!items && <form className="sk-add" onSubmit={(e) => { e.preventDefault(); add() }}><input ref={box} value={text} onChange={(e) => setText(e.target.value)} inputMode={num ? 'numeric' : 'text'} autoComplete="off" aria-label="اكتب عنصرًا" placeholder="اكتب عنصرًا" maxLength={30} /><button type="submit" className="pa-btn g">أضف</button></form>}
        <div className="sk-low"><small>{items ? (num ? 'اضغط على كل عدد مطلوب.' : 'اضغط على كل اسم مطلوب.') : l.length ? 'اضغط على العنصر لتحذفه.' : 'اكتب كل عنصر ثم اضغط «أضف».'}</small><button type="button" aria-pressed={Array.isArray(v) && !l.length} onClick={() => { SND.tap(); setText(''); set([]) }}>{items && !num ? 'لا أحد: Ø' : 'لا يوجد أي عنصر: Ø'}</button></div></>}
    </div>
  )
}
const parts = (t: string) => t.split(/[،,؛;\s{}]+/).map((x) => x.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]).trim()).filter(Boolean)

export function Ask(p: Parameters<typeof AskBox>[0]) {
  const t = p.ver ? '' : toolHint(p.q)
  return <>{t && <p className="wa-t" dir="rtl">{t}</p>}{p.q.say && <Ear key={p.q.say} t={p.q.say} />}<AskBox {...p} /></>
}
function AskBox({ q, v, set, text, setText, ver, en }: { en?: boolean; q: SQ; v: unknown; set: (v: unknown) => void; text: string; setText: (t: string) => void; ver: { ok: boolean; solution?: unknown } | null }) {
  const show = <>{q.m && <MathFig m={q.m} />}{q.show && <div className="pt-show"><Venn names={q.show.names} at={q.show.at} /></div>}</>
  if (q.kind === 'set') return <>{show}<SetBox v={v} set={set} num={q.num} items={q.items as string[] | undefined} text={text} setText={setText} off={!!ver} /></>
  if (q.kind === 'num') return <>{show}<input className="sk-num" value={text} disabled={!!ver} onChange={(e) => { const t = e.target.value.replace(/[^\d٠-٩۰-۹]/g, '').slice(0, 8).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]); setText(t); set(t || undefined) }} inputMode="numeric" autoComplete="off" aria-label="اكتب العدد" placeholder="اكتب العدد" /></>
  if (q.kind === 'text' && q.kb) { const put = (t: string) => { const x = t.replace(/^\s+/, '').slice(0, 160); SND.tap(); setText(x); set(x.trim() || undefined) }; return <>{show}<div className="sk-kb"><p dir={q.kb === 3 ? 'ltr' : undefined} className={ver ? 'off' : ''} aria-live="polite">{text || <span>اكتب هنا</span>}</p>{!ver && <Keys v={text} set={put} en={q.kb === 3} more={q.kb === 1} line={q.kb === 2 ? '،.؟!' : undefined} onGo={() => {}} />}</div></> }
  if (q.kind === 'text') return <>{show}<textarea className="sk-text" dir={en ? 'ltr' : 'rtl'} rows={2} value={text} disabled={!!ver} onChange={(e) => { const t = e.target.value.replace(/\n/g, ' ').slice(0, 160); setText(t); set(t.trim() || undefined) }} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} aria-label={en ? 'Write your answer' : 'اكتب جوابك'} placeholder={en ? 'Write here' : 'اكتب هنا'} /></>
  return <ItemView en={en} q={q} v={v} set={(x) => { SND.tap(); set(x) }} verdict={ver} />
}
export const ready = (q: SQ, v: unknown, text: string) => q.kind === 'set' ? Array.isArray(v) || !!parts(text).length : q.kind === 'num' || q.kind === 'text' ? !!text.trim() : complete(q, v)
export const value = (q: SQ, v: unknown, text: string) => q.kind === 'set' ? [...((v ?? []) as string[]), ...parts(text)] : q.kind === 'text' ? text : v
export const Bar = ({ n, i }: { n: number; i: number }) => <div className="pa-bar" role="img" aria-label={`${N(i + 1)} من ${N(n)}`}>{Array.from({ length: n }, (_, k) => <i key={k} className={k < i ? 'd' : ''} />)}</div>
export const Top = ({ onBack, children }: { onBack: () => void; children?: React.ReactNode }) => <header className="pa-top"><button type="button" onClick={onBack}>→ رجوع</button>{children}</header>

export function Skill({ goal, onExit }: { goal: string; onExit: () => void }) {
  const [lab, setLab] = useState(false) // المختبر اختياري، من زره
  const [saw, setSaw] = useState(-1) // السؤال الذي شاهد مثاله
  const [id, setId] = useState(goal), [d, setD] = useState<Start | null>(null), [cur, setCur] = useState<View | null>(null), [intro, setIntro] = useState(true)
  const [v, setV] = useState<unknown>(), [text, setText] = useState(''), [res, setRes] = useState<Ans | null>(null), [end, setEnd] = useState<NonNullable<Ans['end']> | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  useEffect(() => { let on = true; setD(null); setEnd(null); setRes(null); setV(undefined); setText(''); setErr(''); window.scrollTo(0, 0); skillsCall<Start>({ action: 'start', goal: id }, id).then((x) => { if (on) { setD(x); setCur(x); setIntro(x.fresh) } }).catch((e) => on && setErr(e.message)); return () => { on = false } }, [id])
  const send = async () => {
    if (!cur || busy) return
    setBusy(true); setErr('')
    try {
      const val = value(cur.q, v, text), a = await skillsCall<Ans>({ action: 'answer', goal: id, k: cur.k, value: val }, id)
      if (a.again) { setCur(a as View); setV(undefined); setText(''); return }
      if (cur.q.kind === 'set') { setV(val); setText('') }
      if (a.ok) SND.ok(); else SND.no()
      setRes(a); setTimeout(() => document.querySelector('.pt-fb')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const next = () => { const a = res!; setRes(null); setV(undefined); setText(''); window.scrollTo(0, 0); if (a.end) { if (!a.end.stuck.length) SND.win(); setEnd(a.end) } else setCur(a as View) }
  const cls = theme(id)
  if (end && d) {
    const stuck = end.stuck.length > 0 && !end.star, n = end.next
    return <div className={cls}><main className="pa-play pa-res">
      <h1>{stuck ? (end.stuck.length === 1 ? 'بقيت فكرة واحدة' : 'بقي القليل') : end.star ? (end.stuck.length ? 'أنهيت ألغاز اليوم' : 'بطل الألغاز ★') : end.fixed.length ? 'أنجزت المهارة ✓' : 'أحسنت! أتقنتها من أول مرة ✓'}</h1>
      <p className="sk-name">{d.skill}</p>
      {stuck && <div className="sk-box"><p>ستشرحها لك معلمتك، ثم تعود إليك:</p><ul>{end.stuck.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {!!end.fixed.length && <div className="sk-box"><p>أخطأت ثم فهمت وأصلحت:</p><ul>{end.fixed.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      {n?.star && <p>فُتحت لك مهارة مميزة ★ أسئلتها أصعب.</p>}
      <div className="pa-row">{n ? <><button type="button" className="pa-btn" onClick={() => { SND.tap(); setId(n.id) }}>{n.star ? 'ابدأ المهارة المميزة' : `الهدف التالي: ${n.skill}`}</button><button type="button" className="pa-btn g" onClick={onExit}>إلى خطوات اليوم</button></> : <button type="button" className="pa-btn" onClick={onExit}>إلى خطوات اليوم</button>}</div>
    </main></div>
  }
  if (!d || !cur) return <div className={cls}><Top onBack={onExit} /><main className="pa-play">{err ? <p className="pa-err">{err}</p> : <div className="pa-load" />}</main></div>
  const st = parseInt(id), toLab = hasLab(st) && <button type="button" className="sk-lab" onClick={() => { SND.tap(); setLab(true); window.scrollTo(0, 0) }}>المختبر، جرّب بيدك: <bdi>{labName(st)}</bdi></button>
  if (lab) return <div className={cls}><Top onBack={onExit}><b>المختبر</b></Top><main className="pa-play"><Lab station={st} sound={(k) => k === 'end' ? SND.win() : SND.ok()} doneLabel={intro ? 'إلى الأسئلة' : 'أكمل المهارة'} onDone={() => { setLab(false); window.scrollTo(0, 0) }} /></main></div>
  if (intro) return <div className={cls}><Top onBack={onExit}><b>{d.star ? 'مهارة مميزة ★' : 'مهارة جديدة'}</b></Top>
    <main className="pa-play"><h1>{d.skill}</h1>{d.back && <p className="pa-note">تعود إليك هذه المهارة لتثبّتها. الأسئلة على ما أخطأت فيه فقط.</p>}
      <div className="pt-fig"><p className="pt-body"><Tx t={d.body} /></p><ul className="pt-ex">{d.ex.map((x) => <li key={x}><bdi><Tx t={x} /></bdi></li>)}</ul></div>
      {d.passage && (id.endsWith('.1') ? <><p className="pa-note">اقرأ النص أولًا. ويمكنك أن تفتحه مرة أخرى مع كل سؤال.</p><article className="pa-read" dir={d.en ? 'ltr' : 'rtl'}><h2>{d.passage.title}</h2>{d.passage.text.split('\n').map((x) => <p key={x}>{x}</p>)}</article></> : <Passage p={d.passage} en={d.en} />)}
      <div className="pa-row"><button type="button" className="pa-btn" onClick={() => { SND.tap(); setIntro(false); window.scrollTo(0, 0) }}>فهمت، ابدأ</button></div>{toLab}</main></div>
  const q = cur.q
  if (cur.how && cur.first && saw !== cur.k && !res) return <div className={cls}><Top onBack={onExit}><Bar n={cur.n} i={cur.i} /></Top><main className="pa-play"><Idea at={cur.at} /><Demo key={cur.k} how={cur.how} tap={SND.tap} onGo={() => { SND.tap(); setSaw(cur.k); window.scrollTo(0, 0) }} /></main></div>
  return (
    <div className={cls}><Top onBack={onExit}><Bar n={cur.n} i={cur.i} /></Top>
      <main className="pa-play"><Idea at={cur.at} />
        {cur.fix && !res && <b className="pa-twin">{cur.fix.need >= 2 ? 'الفكرة نفسها: أجب عن سؤالين صحيحين متتاليين.' : 'أحسنت، بقي سؤال واحد على هذه الفكرة.'}</b>}
        {d.passage && <Passage p={d.passage} en={d.en} />}
        <h1 className="sk-q" dir={d.en ? 'ltr' : 'rtl'}><Tx t={q.q} /></h1><Hear key={`e${cur.k}`} t={q.hear} />{!res && <Arq key={`a${cur.k}`} t={q.arq} open={q.arqOpen} />}
        <div dir={d.en ? 'ltr' : 'rtl'} key={cur.k}><Ask en={d.en} q={q} v={v} set={setV} text={text} setText={setText} ver={res ? { ok: !!res.ok, solution: res.solution ?? (res.ok ? v : undefined) } : null} /></div>
        {res && <div className={'pt-fb' + (res.ok ? '' : ' no')} aria-live="polite"><b>{res.ok ? 'إجابة صحيحة' : 'انظر أين الخطأ'}</b>
          {!res.ok && <><p><Tx t={res.why ?? ''} /></p>{!!res.steps?.length ? <ol className="sk-steps">{res.steps.map((s) => <li key={s} dir="auto"><Tx t={s} /></li>)}</ol> : res.more && <p>{/[؀-ۿ]/.test(res.more) ? <Tx t={res.more} /> : <bdi><Tx t={res.more} /></bdi>}</p>}<Sol q={q} s={res.solution} />{q.kind !== 'mark' && <Where text={d.passage?.text} hints={[res.why, res.more, q.q]} />}{res.stop && <p>هذه الفكرة ستشرحها لك معلمتك. أكمل الآن باقي الأسئلة.</p>}</>}</div>}
        {err && <p className="pa-err">{err}</p>}
        <div className="pa-row">{res ? <button type="button" className="pa-btn" onClick={next}>{res.ok || res.stop ? 'التالي' : 'فهمت، سؤال آخر'}</button> : <button type="button" className="pa-btn" disabled={busy || !ready(q, v, text)} onClick={send}>تأكيد</button>}</div>
        {unitAt(st).th === 'math' && <Board key={`b${cur.k}`} />}
        {!res && <Steps key={`s${cur.k}`} h={{ body: d.body, ex: d.ex, how: cur.how ?? null }} open={!!cur.fix || !!(cur.how && cur.first)} />}
        {!res && toLab}
      </main></div>
  )
}
/** أين أنا من الهدف: الفكرة ورقمها، فوق كل سؤال */
const Idea = ({ at }: { at?: [number, number, string] }) => at ? <p className="sk-at">{at[1] > 1 && <small>الفكرة {N(at[0] + 1)} من {N(at[1])}</small>}<b><bdi>{at[2]}</bdi></b></p> : null
/** الجواب الصحيح لما يُكتب كتابة (الاختيارات والأشكال يظهر جوابها عليها) */
export const Sol = ({ q, s }: { q: SQ; s: unknown }) => q.kind === 'set' ? <p>الجواب: <b className="sk-a">{(s as string[]).length ? `{${(s as string[]).join('، ')}}` : 'Ø'}</b></p> : q.kind === 'num' ? <p>الجواب: <b className="sk-a">{String(s).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])}</b></p> : q.kind === 'text' ? <p>الجواب: <b className="sk-a" dir="auto">{String(s)}</b></p> : MATH.includes(q.kind) && s !== undefined && q.kind !== 'line' ? <><p>الجواب:</p><MathFig m={q.m!} kind={q.kind} v={q.kind === 'shade' ? Array.from({ length: s as number }, (_, i) => i) : s} off /></> : null

interface QV { /** معاني الكلمات: بلا نص */ hide?: boolean; en?: boolean; passage?: Pass | null; q: SQ | null; i: number; n: number; end?: { good: string[]; back: string[] } }
export function SkillQuiz({ lesson, part, title, onExit }: { lesson: number; /** أي هدف من الدرس */ part: string; title: string; onExit: () => void }) {
  const [c, setC] = useState<QV | null>(null), [v, setV] = useState<unknown>(), [text, setText] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [ps, setPs] = useState<Pass | null>(null), cls = theme(part)
  useEffect(() => { skillsCall<QV>({ action: 'quiz', station: lesson }, part).then((x) => { setC(x); setPs(x.passage ?? null) }).catch((e) => setErr(e.message)) }, [lesson, part])
  const send = async () => {
    if (!c?.q || busy) return
    setBusy(true); setErr('')
    try { const r = await skillsCall<QV>({ action: 'quiz_answer', station: lesson, at: c.i, value: value(c.q, v, text) }, part); if (r.end) SND.win(); else SND.tap(); setC(r); setV(undefined); setText(''); window.scrollTo(0, 0) } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  if (c?.end) return <div className={cls}><main className="pa-play pa-res"><h1>أنهيت كويز «{title}»</h1>
    {!!c.end.good.length && <div className="sk-box"><p>مهارات أثبتّها:</p><ul className="ok">{c.end.good.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    {!!c.end.back.length && <div className="sk-box"><p>مهارات ستعود إليك لتثبّتها:</p><ul>{c.end.back.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    <div className="pa-row"><button type="button" className="pa-btn" onClick={onExit}>إلى واجباتي</button></div></main></div>
  return (
    <div className={cls}><Top onBack={onExit}>{c && <Bar n={c.n} i={c.i} />}</Top>
      <main className="pa-play">{!c?.q ? (err ? <p className="pa-err">{err}</p> : <div className="pa-load" />) : <>
        {ps && !c.hide && <Passage p={ps} en={c.en} />}<h1 className="sk-q" dir={c.en ? 'ltr' : 'rtl'}><Tx t={c.q.q} /></h1><Hear key={`e${c.i}`} t={c.q.hear} /><Arq key={`a${c.i}`} t={c.q.arq} open={c.q.arqOpen} /><div dir={c.en ? 'ltr' : 'rtl'} key={c.i}><Ask en={c.en} q={c.q} v={v} set={setV} text={text} setText={setText} ver={null} /></div>{err && <p className="pa-err">{err}</p>}
        <div className="pa-row"><button type="button" className="pa-btn" disabled={busy || !ready(c.q, v, text)} onClick={send}>{c.i < c.n - 1 ? 'التالي' : 'سلّم الكويز'}</button></div>{unitAt(parseInt(part)).th === 'math' && <Board key={`b${c.i}`} />}</>}</main></div>
  )
}
