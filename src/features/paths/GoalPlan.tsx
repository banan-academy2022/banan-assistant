/** أهداف الدرس عند المعلمة: تؤشّر ما شرحته فينزل للطلاب مهاراتٍ، وترى من أنجز ومن علق وبأي فكرة. */
import { useCallback, useEffect, useState } from 'react'
import { ConfirmDialog, LoadingState, Notice } from '../../components/ui'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { useToast } from '../../pages/admin/shared'
import { ItemView, Tx, Venn } from './item'
import type { PItem } from './item'

interface G { id: string; t: string; x: string; star: boolean; at: string | null; started: number; done: number; stuck: { student: number; name: string; ideas: string[] }[] }
interface S { id: number; title: string; quizOpen: boolean; quizDone: number; quiz: { student: string; back: string[] }[]; goals: G[] }
interface L { on: boolean; students: number; stations: S[] }
interface Pv { goal: string; body: string; ex: string[]; ideas: { n: string; qs: { q: PItem; sol: unknown; e: string; why: [string, string][] }[] }[] }
/** الوحدات التي لها أهداف جاهزة */
export const GOAL_UNITS = [1, 2, 3]
/** أول درس في كل دالة من دوال الوحدة */
const PARTS: Record<number, string[]> = { 1: ['1', '4'], 2: ['7', '9'], 3: ['11', '13'] }
/** لكل درسين أو ثلاثة دالة (رقم الهدف يبدأ برقم الدرس)، كما في صفحة الطالب */
const fn = (goal: string) => { const n = parseInt(goal); return n <= 3 ? 'skills' : n <= 6 ? 'skills-b' : n <= 8 ? 'skills-c' : n <= 10 ? 'skills-d' : n <= 12 ? 'skills-e' : 'skills-f' }
async function call<T>(body: Record<string, unknown>, goal: string): Promise<T> {
  const { data, error } = await supabase!.functions.invoke(fn(goal), { body })
  if (error) throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.')
  if (data?.error) throw new Error(data.error)
  return data as T
}
export function GoalPlan({ unit, cls, demo, onOff, onProg }: { unit: number; cls: number; demo: boolean; onOff: () => void; onProg: (t: string) => void }) {
  const toast = useToast()
  const [d, setD] = useState<L | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [sel, setSel] = useState<string[]>([])
  const [open, setOpen] = useState<number | null>(null), [pv, setPv] = useState<string | null>(null), [undo, setUndo] = useState<G | null>(null)
  const put = useCallback((x: L) => {
    if (!x.on) { onOff(); return }
    setD(x); const b = x.stations.flatMap((s) => s.goals).filter((g) => !g.star)
    onProg(`${num(b.filter((g) => g.at).length)} من ${num(b.length)} هدفًا`)
    setOpen((o) => o ?? x.stations.find((s) => s.goals.some((g) => !g.star && !g.at))?.id ?? x.stations[0]?.id ?? null)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { Promise.all(PARTS[unit].map((g) => call<L>({ action: 't_list', class: cls }, g))).then(([a, b]) => put({ ...a, stations: [...(a.stations ?? []), ...(b.stations ?? [])] })).catch((e) => setErr(e.message)) }, [cls, unit, put])
  const act = async (goal: string, b: Record<string, unknown>, ok: string) => { setBusy(true); try { const x = await call<L>({ ...b, class: cls }, goal); put({ ...x, stations: d!.stations.map((s) => x.stations.find((y) => y.id === s.id) ?? s) }); setSel([]); toast.ok(ok) } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!d) return <LoadingState rows={4} />
  const stuck = d.stations.flatMap((s) => s.goals.flatMap((g) => g.stuck.map((x) => ({ ...x, g }))))
  return (
    <>
      <section className="ps-say"><b>ماذا شرحتِ اليوم؟</b><p>ضعي صحًّا على الأهداف التي شرحتِها، ثم اضغطي «افتح للطلاب». تنزل كلها فورًا مهاراتٍ ينجزها الطالب.</p></section>
      {stuck.length > 0 && <section className="ps-st gp-stuck"><h3>يحتاجون إلى شرح منك</h3>{stuck.map((x) => <div key={`${x.g.id}${x.student}`} className="ps-task"><span><b>{x.name}</b><small className="muted"> {x.g.t}: {x.ideas.join('، ')}</small></span><button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => act(x.g.id, { action: 't_explained', goal: x.g.id, student: x.student }, 'عادت إليه المهارة بأسئلة جديدة')}>شُرح له</button></div>)}</section>}
      {d.stations.map((s, i) => {
        const base = s.goals.filter((g) => !g.star), on = base.filter((g) => g.at).length, star = s.goals.find((g) => g.star), mine = sel.filter((x) => base.some((g) => g.id === x)), full = on === base.length
        return <section key={s.id} className={'ps-st gp' + (full ? ' done' : '')}>
          <button type="button" className="gp-h" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? 0 : s.id)}><span className="sq-n" aria-hidden="true">{full ? '✓' : num(i + 1)}</span><span><b>{s.title}</b><small className="muted">{on ? `شُرح ${num(on)} من ${num(base.length)} أهداف` : `${num(base.length)} أهداف`}</small></span></button>
          {open === s.id && <>
            <ul className="gp-l">{base.map((g) => <li key={g.id}>
              <label><input type="checkbox" checked={!!g.at || sel.includes(g.id)} disabled={busy} onChange={() => g.at ? setUndo(g) : setSel(sel.includes(g.id) ? sel.filter((x) => x !== g.id) : [...sel, g.id])} /><span><b>{g.t}</b><small className="muted">{g.x}</small></span></label>
              <div className="gp-r">{g.at && <em>أنجزها {num(g.done)} من {num(d.students)}</em>}<button type="button" className="btn btn-ghost btn-sm" aria-expanded={pv === g.id} onClick={() => setPv(pv === g.id ? null : g.id)}>{pv === g.id ? 'أخفِ الأسئلة' : 'شاهد الأسئلة'}</button></div>
              {pv === g.id && <Preview goal={g.id} cls={cls} />}</li>)}</ul>
            {!full && <button type="button" className="btn btn-primary gp-go" disabled={busy || !mine.length} onClick={() => act(mine[0], { action: 't_open', goals: mine }, 'نزلت المهارات للطلاب')}>{mine.length ? `افتح للطلاب (${num(mine.length)})` : 'اختاري ما شرحتِه'}</button>}
            {star && <div className="ps-task"><span><b>★ {star.t}</b><small className="muted"> مهارة مميزة، تُفتح وحدها لمن أتقن مهارات الدرس{star.started ? `. وصل إليها ${num(star.started)}` : ''}</small></span><button type="button" className="btn btn-ghost btn-sm" onClick={() => setPv(pv === star.id ? null : star.id)}>{pv === star.id ? 'أخفِ الأسئلة' : 'شاهد الأسئلة'}</button></div>}
            {star && pv === star.id && <Preview goal={star.id} cls={cls} />}
            <div className="ps-task"><span><b>كويز الدرس</b><small className="muted"> {s.quizDone ? `أنهاه ${num(s.quizDone)} من ${num(d.students)}` : full ? 'ينزل وحده في اليوم الذي بعد إنجاز المهارات' : 'ينزل وحده بعد شرح الأهداف كلها وإنجازها'}</small></span>{demo && full && !s.quizOpen && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(base[0].id, { action: 't_quiz', station: s.id }, 'يظهر الكويز اليوم لمن أنجز مهاراته')}>للتجربة: افتحه اليوم</button>}</div>
            {s.quiz.map((x) => <small key={x.student} className="muted">{x.student}: عادت إليه بعد الكويز: {x.back.join('، ')}</small>)}
          </>}
        </section>
      })}
      <ConfirmDialog open={!!undo} title="تراجع" confirmLabel="تراجع" message={undo ? `سيُغلق هدف «${undo.t}» عن الطلاب.` : ''} onClose={() => setUndo(null)} onConfirm={() => { const g = undo!; setUndo(null); act(g.id, { action: 't_close', goal: g.id }, 'تم التراجع') }} />
      {toast.node}
    </>
  )
}
/** نماذج من أسئلة الهدف كما تصل إلى الطالب، ومعها الجواب وشرح الأخطاء المتوقعة. تتغيّر أرقامها كل مرة */
function Preview({ goal, cls }: { goal: string; cls: number }) {
  const [p, setP] = useState<Pv | null>(null), [err, setErr] = useState(''), [n, setN] = useState(0)
  useEffect(() => { call<Pv>({ action: 't_preview', goal, class: cls }, goal).then(setP).catch((e) => setErr(e.message)) }, [goal, cls, n])
  const en = parseInt(goal) >= 11 // دروس الإنجليزي
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!p) return <LoadingState rows={2} />
  const ans = (q: PItem, s: unknown) => q.kind === 'set' ? ((s as string[]).length ? `{${(s as string[]).join('، ')}}` : 'Ø') : q.kind === 'num' ? num(Number(s)) : q.kind === 'text' ? String(s) : ''
  return <div className="gp-p pt-light">
    <p><b>التذكير قبل الأسئلة:</b> <Tx t={p.body} /></p>
    {p.ideas.map((i) => <div key={i.n}><h4>{i.n}</h4>{i.qs.map((x, k) => <div key={`${n}${k}`} className="gp-q"><small className="muted">{['سؤال', 'الفكرة نفسها بشكل آخر', 'للمتقدّم'][k]}</small><b dir="auto"><Tx t={x.q.q} /></b>
      {x.q.kind === 'set' || x.q.kind === 'num' || x.q.kind === 'text' ? <>{x.q.show && <div className="pt-show"><Venn names={x.q.show.names} at={x.q.show.at} /></div>}<p>الجواب: <b dir="auto">{ans(x.q, x.sol)}</b></p></> : <div dir={en ? 'ltr' : 'rtl'}><ItemView en={en} q={x.q} v={x.sol} set={() => {}} verdict={{ ok: true, solution: x.sol }} /></div>}
      {!!x.why.length && <ul>{x.why.map(([a, b]) => <li key={a}>إذا أجاب «<bdi><Tx t={a} /></bdi>»: <Tx t={b} /></li>)}</ul>}<p className="muted"><Tx t={x.e} /></p></div>)}</div>)}
    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setN(n + 1)}>أرني أسئلة أخرى</button></div>
}
