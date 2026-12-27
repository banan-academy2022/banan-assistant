/** «تذكّر»: أسئلة قصيرة من دروس سابقة، سؤال واحد لكل هدف. الغلط يُشرح ويعود الهدف في يوم آخر. بلا علامة. */
import { useEffect, useState } from 'react'
import { Passage, Tx } from '../features/paths/item'
import type { Note } from '../features/paths/Note'
import { Ask, Bar, SND, Sol, Top, ready, skillsCall, theme, value } from './Skills'
import type { Pass, SQ } from './Skills'

export interface RQ { n: number; goal: string; ok: boolean | null; skill: string | null }
export interface RecallDay { on: boolean; off: boolean; /** كم مهمة في اليوم، تحدده الإدارة */ max: number; /** النظام العلاجي لليوم */ skill: { skill: string; step: string | null; done: boolean } | null; demo: boolean; recall: RQ[]; train: RQ[]; note: { goal: string; n: Note; done: boolean } | null; prog: { kept: number; total: number }; today: string[] }
export const recallCall = (action: string, x: Record<string, unknown> = {}) => skillsCall<RecallDay>({ action, ...x }, 'b')
const B: Record<string, number> = { b1: 1, b2: 1, b3: 1, b4: 7, b5: 7, b6: 11, b7: 11, b8: 11 }
const lesson = (g: string) => B[g] ?? parseInt(g), SUB = (g: string) => { const n = lesson(g); return n <= 6 ? 'الرياضيات' : n <= 10 ? 'اللغة العربية' : n <= 14 ? 'اللغة الإنجليزية' : 'العلوم' }
interface One { q: SQ; skill: string; en: boolean; passage: Pass | null; done: boolean }
interface Res { again?: boolean; ok?: boolean; kept?: boolean; help?: boolean; why?: string; more?: string; solution?: unknown }

export function Recall({ list, title, onNext, onExit }: { list: RQ[]; title: string; /** ما بعد «تذكّر»: درس اليوم مباشرة */ onNext?: () => void; onExit: () => void }) {
  const [at, setAt] = useState(() => { const i = list.findIndex((x) => x.ok === null); return i < 0 ? list.length : i }), [c, setC] = useState<One | null>(null), [v, setV] = useState<unknown>(), [text, setText] = useState(''), [res, setRes] = useState<Res | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const [kept, setKept] = useState<string[]>([]), [back, setBack] = useState<string[]>(list.filter((x) => x.ok === false && x.skill).map((x) => x.skill!)), r = list[at]
  useEffect(() => { let on = true; if (!r) return; setC(null); setRes(null); setV(undefined); setText(''); setErr(''); window.scrollTo(0, 0)
    skillsCall<One>({ action: 'rc', n: r.n }, r.goal).then((x) => { if (!on) return; if (x.done) setAt((i) => i + 1); else setC(x) }).catch((e) => on && setErr(e.message)); return () => { on = false } }, [r])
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
  if (!r) return <div className="pa pt-dark th-math"><main className="pa-play pa-res"><h1>أنهيت «{title}» ✓</h1>
    {kept.length > 0 && <div className="sk-box"><p>ثبتت في ذاكرتك:</p><ul className="ok">{kept.map((x) => <li key={x}>{x}</li>)}</ul></div>}
    {back.length > 0 ? <div className="sk-box"><p>ستعود إليك في يوم آخر لتتذكّرها:</p><ul>{back.map((x) => <li key={x}>{x}</li>)}</ul></div> : <p>تذكّرتها كلها.</p>}
    <div className="pa-row">{onNext && <button type="button" className="pa-btn" onClick={() => { SND.win(); onNext() }}>إلى درس اليوم</button>}<button type="button" className={onNext ? 'pa-btn g' : 'pa-btn'} onClick={() => { SND.win(); onExit() }}>إلى مهامي</button></div></main></div>
  const cls = theme(String(lesson(r.goal)))
  if (!c) return <div className={cls}><Top onBack={onExit} /><main className="pa-play">{err ? <p className="pa-err">{err}</p> : <div className="pa-load" />}</main></div>
  const dir = c.en ? 'ltr' : 'rtl', q = c.q
  return <div className={cls}><Top onBack={onExit}><Bar n={list.length} i={at} /></Top>
    <main className="pa-play"><b className="pa-twin">{SUB(r.goal)}</b>
      {c.passage && <Passage p={c.passage} en={c.en} />}
      <h1 className="sk-q" dir={dir}><Tx t={q.q} /></h1>
      <div dir={dir} key={r.n}><Ask en={c.en} q={q} v={v} set={setV} text={text} setText={setText} ver={res ? { ok: !!res.ok, solution: res.solution ?? (res.ok ? v : undefined) } : null} /></div>
      {res && <div className={'pt-fb' + (res.ok ? '' : ' no')} aria-live="polite"><b>{res.ok ? (res.kept ? 'صحيح، وثبتت في ذاكرتك' : 'إجابة صحيحة') : 'انظر أين الخطأ'}</b>
        {!res.ok && <><p><Tx t={res.why ?? ''} /></p>{res.more && <p><Tx t={res.more} /></p>}<Sol q={q} s={res.solution} /><p>{res.help ? 'ستشرحها لك معلمتك من جديد.' : 'ستعود إليك هذه الفكرة في يوم آخر.'}</p></>}</div>}
      {err && <p className="pa-err">{err}</p>}
      <div className="pa-row">{res ? <button type="button" className="pa-btn" onClick={() => setAt(at + 1)}>التالي</button> : <button type="button" className="pa-btn" disabled={busy || !ready(q, v, text)} onClick={send}>تأكيد</button>}</div>
    </main></div>
}
