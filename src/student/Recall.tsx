/** «تذكّر»: أسئلة قصيرة من دروس سابقة، سؤال واحد لكل هدف. الغلط يُشرح ويعود الهدف في يوم آخر. بلا علامة. */
import { useEffect, useState } from 'react'
import { Passage, Tx } from '../features/paths/item'
import type { Note } from '../features/paths/Note'
import { basicUnit, unitAt } from '../features/paths/units'
import { Ask, Bar, SND, Sol, Top, ready, skillsCall, theme, value } from './Skills'
import type { Pass, SQ } from './Skills'
import { Board } from './Board'
import { Arq, Hear, Steps } from '../features/paths/WordAsk'
import type { Help } from '../features/paths/WordAsk'

export interface RQ { n: number; goal: string; ok: boolean | null; skill: string | null }
export interface RecallDay { on: boolean; off: boolean; /** الأقسام الظاهرة: الدروس، والواجبات، ومهارتي */ max: number; /** الأنظمة العلاجية لليوم */ skills?: { skill: string; step: string | null; done: boolean }[]; skill: { skill: string; step: string | null; done: boolean } | null; demo: boolean; recall: RQ[]; train: RQ[]; /** أسئلة مخلوطة من أهداف اليوم، بعد إنهائها */ mix?: RQ[]; note: { goal: string; n: Note; done: boolean } | null; prog: { kept: number; total: number }; today: string[] }
export const recallCall = (action: string, x: Record<string, unknown> = {}) => skillsCall<RecallDay>({ action, ...x }, 'b')
export const unit = (g: string) => g[0] === 'b' ? basicUnit(g) : unitAt(parseInt(g)), SUB = (g: string) => unit(g).subj
interface One { help?: Help | null; q: SQ; skill: string; en: boolean; passage: Pass | null; done: boolean }
interface Res { again?: boolean; ok?: boolean; kept?: boolean; help?: boolean; why?: string; more?: string; solution?: unknown }

export function Recall({ list: list0, title, mix, exam, onNext, onExit }: { list: RQ[]; title: string; /** «الخليط»: ما أخطأ فيه يأتيه سؤال آخر عليه في الجلسة نفسها */ mix?: boolean; /** اختبار مبدئي من خطة الامتحان: يجيب وحده، وما أخطأ فيه يراجعه بعده */ exam?: boolean; /** ما بعد «تذكّر»: درس اليوم مباشرة */ onNext?: () => void; onExit: () => void }) {
  const [list, setList] = useState(list0), [wait, setWait] = useState(!!mix)
  const [at, setAt] = useState(() => { const i = list.findIndex((x) => x.ok === null); return i < 0 ? list.length : i }), [c, setC] = useState<One | null>(null), [v, setV] = useState<unknown>(), [text, setText] = useState(''), [res, setRes] = useState<Res | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const [kept, setKept] = useState<string[]>([]), [back, setBack] = useState<string[]>(list.filter((x) => x.ok === false && x.skill).map((x) => x.skill!)), r = list[at]
  useEffect(() => { let on = true; if (!r) return; setC(null); setRes(null); setV(undefined); setText(''); setErr(''); window.scrollTo(0, 0)
    skillsCall<One>({ action: 'rc', n: r.n }, r.goal).then((x) => { if (!on) return; if (x.done) setAt((i) => i + 1); else setC(x) }).catch((e) => on && setErr(e.message)); return () => { on = false } }, [r])
  useEffect(() => { if (r || !wait) return; let on = true; recallCall('list').then((x) => { if (!on) return; const own = (x.mix ?? []).filter((y) => unit(y.goal).subj === unit(list0[0].goal).subj); if (own.length > list.length) setList(own); else setWait(false) }).catch(() => on && setWait(false)); return () => { on = false } }, [r, wait, list, list0])
  const send = async () => {
    if (!c || busy) return
    setBusy(true); setErr('')
    try {
      const val = value(c.q, v, text), a = await skillsCall<Res>({ action: 'rc_answer', n: r.n, value: val }, r.goal)
      if (a.again) { setAt(at + 1); return }
      if (c.q.kind === 'set') { setV(val); setText('') }
      if (a.ok) SND.ok(); else SND.no()
      if (a.kept) setKept((k) => [...k, c.skill]); if (!a.ok) setBack((k) => [...new Set([...k, c.skill])])
      setRes(a); setTimeout(() => document.querySelector('.pt-fb')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 60)
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  if (!r && wait) return <div className="pa pt-dark th-math"><main className="pa-play"><div className="pa-load" /></main></div>
  if (!r) return <div className="pa pt-dark th-math"><main className="pa-play pa-res"><h1>أنهيت «{title}» ✓</h1>
    {kept.length > 0 && <div className="sk-box"><p>ثبتت في ذاكرتك:</p><ul className="ok">{kept.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    {back.length > 0 ? <div className="sk-box"><p>{exam ? 'راجع هذا، ثم نسألك عنه مرة أخرى:' : mix ? 'أخطأت فيها اليوم، وستعود إليك في يوم آخر:' : 'ستعود إليك في يوم آخر لتتذكّرها:'}</p><ul>{back.map((x) => <li key={x}>{x}</li>)}</ul></div> : <p>{exam ? 'أجبت عنها كلها. أحسنت.' : mix ? 'ميّزت بين أهداف اليوم كلها.' : 'تذكّرتها كلها.'}</p>}
    <div className="pa-row">{onNext && <button type="button" className="pa-btn" onClick={() => { SND.win(); onNext() }}>إلى درس اليوم</button>}<button type="button" className={onNext ? 'pa-btn g' : 'pa-btn'} onClick={() => { SND.win(); onExit() }}>{exam ? 'إلى خطة الامتحان' : 'إلى مهامي'}</button></div></main></div>
  const cls = theme(String(unit(r.goal).from))
  if (!c) return <div className={cls}><Top onBack={onExit} /><main className="pa-play">{err ? <p className="pa-err">{err}</p> : <div className="pa-load" />}</main></div>
  const dir = c.en ? 'ltr' : 'rtl', q = c.q
  return <div className={cls}><Top onBack={onExit}><Bar n={list.length} i={at} /></Top>
    <main className="pa-play"><b className="pa-twin">{SUB(r.goal)}</b>
      {c.passage && <Passage p={c.passage} en={c.en} />}
      <h1 className="sk-q" dir={dir}><Tx t={q.q} /></h1><Hear key={`e${r.n}`} t={q.hear} /><Arq key={`a${r.n}`} t={q.arq} open={q.arqOpen} />
      <div dir={dir} key={r.n}><Ask en={c.en} q={q} v={v} set={setV} text={text} setText={setText} ver={res ? { ok: !!res.ok, solution: res.solution ?? (res.ok ? v : undefined) } : null} /></div>
      {res && <div className={'pt-fb' + (res.ok ? '' : ' no')} aria-live="polite"><b>{res.ok ? (res.kept ? 'صحيح، وثبتت في ذاكرتك' : 'إجابة صحيحة') : 'انظر أين الخطأ'}</b>
        {!res.ok && <><p><Tx t={res.why ?? ''} /></p>{res.more && <p><Tx t={res.more} /></p>}<Sol q={q} s={res.solution} /><p>{res.help ? 'ستشرحها لك معلمتك من جديد.' : exam ? 'ستراجع هذه الفكرة بعد الاختبار.' : mix ? 'سيأتيك سؤال آخر على الفكرة نفسها.' : 'ستعود إليك هذه الفكرة في يوم آخر.'}</p></>}</div>}
      {err && <p className="pa-err">{err}</p>}
      <div className="pa-row">{res ? <button type="button" className="pa-btn" onClick={() => setAt(at + 1)}>التالي</button> : <button type="button" className="pa-btn" disabled={busy || !ready(q, v, text)} onClick={send}>تأكيد</button>}</div>
      {unit(r.goal).th === 'math' && <Board key={`b${r.n}`} />}
      {!res && !exam && c.help && <Steps key={`h${r.n}`} h={c.help} />}
    </main></div>
}
