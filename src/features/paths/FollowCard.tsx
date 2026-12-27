/** متابعة المهام الثلاث للإدارة: من أشّرت ما شرحته، ومن أنهى مهامه. يوم الدوام الأخير مفصّل، والأيام قبله أرقام. */
import { useEffect, useState } from 'react'
import { num } from '../../lib/dates'
import { isLive } from '../../lib/supabase'
import { useToast } from '../../pages/admin/shared'
import { rpc } from './PeriodDesk'

interface Staff { id: string; name: string; subject: string; ok: boolean }
interface D { day: string; kids: number; done: number; left: string[]; staff: Staff[] }
interface C { class: number; name: string; days: D[] }
const wd = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('ar-EG', { weekday: 'long' }), iso = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hebron' })
const two = (n: string) => n.split(' ').slice(0, 2).join(' ')

export function FollowCard() {
  const toast = useToast(), [l, setL] = useState<C[]>([])
  useEffect(() => { if (isLive) rpc<C[]>('daily_follow').then((x) => setL(x ?? [])).catch(() => {}) }, [])
  const copy = (t: string) => navigator.clipboard.writeText(t).then(() => toast.ok('نُسخت الرسالة، الصقها في واتساب')).catch(() => toast.fail(new Error('لم يسمح الجهاز بالنسخ.')))
  return <>{l.filter((c) => c.days.length).map((c) => {
    const d = c.days[0], now = d.day === iso(), past = c.days.filter((x) => x.day < iso()), no = d.staff.filter((s) => !s.ok)
    // مرتان متتاليتان دون تأشير: تحتاج إلى كلمة من الإدارة
    const late = [...new Map(past.flatMap((x) => x.staff).map((s) => [s.id + s.subject, s])).values()].filter((s) => { const h = past.flatMap((x) => x.staff.filter((y) => y.id === s.id && y.subject === s.subject)).slice(0, 2); return h.length === 2 && h.every((y) => !y.ok) })
    const kids = past.length > 1 ? past[0].left.filter((x) => past[1].left.includes(x)) : []
    return <section key={c.class} className="td-sec fw"><h2>المهام اليومية: {c.name}</h2><div className="fw-b">
      <p><b>{now ? 'اليوم' : wd(d.day)}</b>{d.staff.length === 0 ? 'لا حصص للمواد التي في النظام.' : no.length ? `لم تؤشّر ${now ? 'بعد ' : ''}ما شرحته: ${no.map((s) => `${two(s.name)} (${s.subject})`).join('، ')}.` : 'كل المعلمات أشّرن ما شرحنه.'}</p>
      <p><b>الطلاب</b>أنهى {num(d.done)} من {num(d.kids)} أسئلة «تذكّر»{d.left.length > 0 && d.left.length <= 6 ? `. بقي: ${d.left.map(two).join('، ')}` : ''}.</p>
      {c.days.length > 1 && <ul className="fw-d">{c.days.slice(1).reverse().map((x) => <li key={x.day}><span>{wd(x.day)}</span><b>{num(x.staff.filter((s) => s.ok).length)}/{num(x.staff.length)}</b><small>أشّرن</small><b>{num(x.done)}/{num(x.kids)}</b><small>أنهوا</small></li>)}</ul>}
      {late.map((s) => <div key={s.id + s.subject} className="fw-w"><span><b>{s.name}</b>لم تؤشّر ما شرحته مرتين متتاليتين في {s.subject}.</span><button type="button" className="btn btn-ghost btn-sm" onClick={() => copy(`مرحبًا ${s.name.split(' ')[0]}، بعد كل حصة ${s.subject} للصف ${c.name} نحتاج أن تؤشّري على ما شرحتِه من صفحة «اليوم» في النظام، حتى تصل الأسئلة إلى الطلاب في اليوم نفسه. لم يُسجَّل شيء في آخر حصتين. هل واجهتِ صعوبة نساعدك فيها؟`)}>انسخ رسالة لها</button></div>)}
      {kids.length > 0 && <p><b>يومان متتاليان</b>لم يُكمل مهامه: {kids.map(two).join('، ')}. يتابعهم المشرف.</p>}
    </div></section>
  })}</>
}
