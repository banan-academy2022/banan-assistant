/** «المعلمة الآلية» (للإدارة): الصفوف التجريبية التي تنزل أيامها وحدها، وما ينزل في كل يوم. القاعدة 20270219_auto_teach.sql */
import { useEffect, useState } from 'react'
import { ConfirmDialog } from '../../components/ui'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { useToast } from '../../pages/admin/shared'

interface Item { subj: string; title: string; goals: number; jobs: number }
interface AutoDay { n: number; skills: string | null; items: Item[]; exams: { subj: string; title: string; days: number }[] | null }
interface Cls { id: number; name: string; active: boolean; n: number; last: string | null; days: AutoDay[] }
const cnt = (n: number, one: string, two: string, few: string) => n === 1 ? one : n === 2 ? two : `${num(n)} ${few}`
const what = (i: Item) => [i.goals > 0 && cnt(i.goals, 'هدف', 'هدفان', 'أهداف'), i.jobs > 0 && cnt(i.jobs, 'واجب', 'واجبان', 'واجبات')].filter(Boolean).join(' و')
function DayRow({ d, label }: { d: AutoDay; label: string }) {
  return <div><b>{label}</b><ul>{d.items.map((i, k) => <li key={k}>{i.subj}، <span dir="auto">{i.title}</span>: {what(i)}</li>)}{d.skills && <li>مهارتي: {d.skills}</li>}{(d.exams ?? []).map((e, k) => <li key={`e${k}`}>خطة امتحان {e.subj} ({e.title})، موعده {e.days === 1 ? 'في اليوم التالي' : e.days === 2 ? 'بعد يومين' : `بعد ${num(e.days)} أيام`}</li>)}</ul></div>
}
export function AutoTeach() {
  const toast = useToast(), [l, setL] = useState<Cls[] | null>(null), [busy, setBusy] = useState(false), [ask, setAsk] = useState<Cls | null>(null)
  useEffect(() => { supabase!.rpc('auto_state').then(({ data }) => setL((data ?? []) as Cls[])) }, [])
  const act = async (id: number, a: string, ok: string) => { setBusy(true); try { const { data, error } = await supabase!.rpc('auto_act', { p_class: id, p_act: a }); if (error) throw new Error(error.message); setL(data as Cls[]); toast.ok(ok) } catch (e) { toast.fail(e) } finally { setBusy(false); setAsk(null) } }
  if (!l?.length) return null
  return <section className="ps-st"><h3>أيام تنزل وحدها</h3>
    <p className="muted">كل يوم بعد منتصف الليل تنزل لهذه الصفوف أهداف وواجبات وامتحانات كأن المعلمة أعطتها. إن لم يعمل أحد في يوم، ينتظر اليوم التالي حتى لا تتراكم المهام.</p>
    {l.map((c) => { const now = c.days.find((d) => d.n === c.n), nx = c.days.find((d) => d.n === c.n + 1), rest = c.days.filter((d) => d.n > c.n + 1); return <details key={c.id} open className="ps-auto"><summary><b>{c.name}</b>{c.n ? `، اليوم ${num(c.n)} من ${num(c.days.length)}` : '، لم يبدأ بعد'}{c.active ? '' : '، متوقف'}</summary>
      {now && <DayRow d={now} label="نزل في آخر يوم" />}{nx && <DayRow d={nx} label="ينزل في اليوم التالي" />}
      {rest.length > 0 && <details><summary>بقية الأيام</summary>{rest.map((d) => <DayRow key={d.n} d={d} label={`اليوم ${num(d.n)}`} />)}</details>}
      <div className="ps-row">{nx && <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => act(c.id, 'next', 'نزل اليوم التالي')}>أنزل اليوم التالي الآن</button>}
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act(c.id, c.active ? 'off' : 'on', c.active ? 'توقف نزول الأيام' : 'عادت الأيام تنزل وحدها')}>{c.active ? 'أوقفها' : 'شغّلها'}</button>
        <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => setAsk(c)}>ابدأ من جديد</button></div></details> })}
    {ask && <ConfirmDialog open title={`${ask.name}: ابدأ من جديد`} message="تعود حسابات هذا الصف إلى أول يوم، وتختفي إجاباتها من الشاشات. تبقى نسخة منها محفوظة في قاعدة البيانات." confirmLabel="ابدأ من جديد" busy={busy} onConfirm={() => { void act(ask.id, 'restart', 'بدأ الصف من أول يوم') }} onClose={() => setAsk(null)} />}
  </section>
}
