/** 🧭 لوحة المعلّمة لرحلة فهم المقروء: توزيع الصفّ على الدرجات، تنبيهات مختصرة، وجدول الطلّاب */
import { num } from '../../lib/dates'
import { JSKILLS, JPRACT_PASS } from './journey'

interface St { lv: number; placed: boolean; best: Record<string, number>; tp?: Record<string, boolean>; ups?: { n: number; at: string }[] }
interface Hist { k: string; s: string; n: number; c: number; t: number; at: string }
interface J { c?: St; w?: St; bank?: Record<string, { b: number; due: string }>; days?: Record<string, number>; hist?: Hist[] }
const daysAgo = (d?: string) => (d ? Math.floor((Date.now() - Date.parse(d + 'T12:00:00Z')) / 86400_000) : null)

export function JourneyBoard({ skill = 'c', rows, studs, ws = [] }: { skill?: 'c' | 'w'; rows: { student_id: number; journey?: Record<string, unknown> }[]; studs: { id: number; name: string }[]; ws?: { student_id: number; prompt_id: string; status: string; mark: number | null }[] }) {
  const SK = JSKILLS.find((x) => x.id === skill)!, NL = SK.levels.length
  const what = skill === 'w' ? 'التعبير' : 'فهم المقروء'
  const info = studs.map((st) => {
    const j = (rows.find((r) => r.student_id === st.id)?.journey ?? {}) as J
    const c = j[skill]
    const hist = (j.hist ?? []).filter((h) => h.s === skill)
    const fails = c ? hist.filter((h) => h.k === 'test' && h.n === c.lv && h.t && h.c / h.t < 0.9).length : 0
    const last = Object.keys(j.days ?? {}).sort().pop()
    const idle = daysAgo(last)
    const bank = Object.keys(j.bank ?? {}).filter((id) => id.startsWith(`j${skill}`)).length
    const task = c && SK.tasks?.[c.lv], mineW = task ? ws.filter((w) => w.student_id === st.id && w.prompt_id === task) : []
    const wst = !task ? '' : c?.tp?.[c.lv] ? (mineW[0]?.status === 'new' ? '⏳ بانتظار تصحيحك' : mineW.length ? '✏️ يعيد الكتابة' : '✍️ لم يكتب بعد') : '—'
    return { st, c, fails, idle, last, bank, wst, best: c ? c.best?.[c.lv] ?? 0 : 0 }
  })
  const notPlaced = info.filter((x) => !x.c?.placed)
  const stuck = info.filter((x) => x.c?.placed && x.c.lv <= NL && x.fails >= 2)
  const idle = info.filter((x) => x.c?.placed && x.idle != null && x.idle >= 7)
  const dist = Array.from({ length: NL + 1 }, (_, k) => info.filter((x) => x.c?.placed && Math.min(x.c.lv, NL + 1) === k + 1))
  const max = Math.max(1, ...dist.map((x) => x.length))
  return (
    <div className="jb">
      <section className="jb-dist">
        <div className="jb-h"><b>🧭 أين يقف طلّاب الصفّ؟</b><small>كلّ طالب على درجته الحقيقيّة في {what}، بغضّ النظر عن صفّه</small></div>
        <div className="jb-bars">{dist.map((g, k) => (
          <div key={k} className="jb-bar" title={g.map((x) => x.st.name).join('، ')}>
            <span className="n">{g.length ? num(g.length) : ''}</span>
            <i style={{ height: `${(g.length / max) * 100}%` }} className={k === NL ? 'done' : ''} />
            <small>{k === NL ? '🏆' : `${SK.levels[k].icon} ${num(k + 1)}`}</small>
          </div>
        ))}</div>
        <div className="jb-legend">{SK.levels.map((l) => <span key={l.n}>{l.icon} {num(l.n)}: {l.title}</span>)}</div>
      </section>
      {(notPlaced.length > 0 || stuck.length > 0 || idle.length > 0) && (
        <section className="jb-alerts">
          {stuck.length > 0 && <div className="jb-al red"><b>🚩 متعثّرون: رسبوا في اختبار الإتقان مرّتين أو أكثر في الدرجة نفسها</b><span>{stuck.map((x) => `${x.st.name} (الدرجة ${num(x.c!.lv)}: ${SK.levels[x.c!.lv - 1].title})`).join('، ')}</span><small>يحتاجون جلسة قصيرة معك على استراتيجيّة الدرجة قبل أن يعيدوا.</small></div>}
          {idle.length > 0 && <div className="jb-al amber"><b>⏸️ لم يتدرّبوا منذ أسبوع أو أكثر</b><span>{idle.map((x) => x.st.name).join('، ')}</span></div>}
          {notPlaced.length > 0 && <div className="jb-al gray"><b>🧭 لم يقدّموا اختبار تحديد المستوى بعد ({num(notPlaced.length)})</b><span>{notPlaced.map((x) => x.st.name).join('، ')}</span></div>}
        </section>
      )}
      <div className="lsr-table-wrap">
        <table className="lsr-table">
          <thead><tr><th>الطالب</th><th>الدرجة الحاليّة</th><th>أفضل تدريب</th><th>محاولات اختبار لم ينجح فيها</th><th>أخطاء للمراجعة</th>{skill === 'w' && <th>مهمّة الكتابة</th>}<th>آخر نشاط</th></tr></thead>
          <tbody>{info.sort((a, b) => (a.c?.lv ?? 0) - (b.c?.lv ?? 0)).map((x) => (
            <tr key={x.st.id}>
              <td><b>{x.st.name}</b></td>
              <td>{!x.c?.placed ? <span className="muted">لم يُحدَّد</span> : x.c.lv > NL ? '🏆 أتمّ الدرجات' : <>{SK.levels[x.c.lv - 1].icon} {num(x.c.lv)}: {SK.levels[x.c.lv - 1].title}</>}</td>
              <td>{x.c?.placed && x.c.lv <= NL ? <span className={'lsr-pc ' + (x.best >= JPRACT_PASS ? 'ok' : x.best >= 60 ? 'mid' : x.best ? 'low' : '')}>{x.best ? `${num(x.best)}٪` : '—'}</span> : '—'}</td>
              <td>{x.fails ? <b className={x.fails >= 2 ? 'lsr-badge' : ''}>{num(x.fails)}</b> : '—'}</td>
              <td>{x.bank ? num(x.bank) : '—'}</td>
              {skill === 'w' && <td>{x.wst}</td>}
              <td>{x.idle == null ? '—' : x.idle === 0 ? 'اليوم' : x.idle === 1 ? 'أمس' : `قبل ${num(x.idle)} يوم`}</td>
            </tr>
          ))}</tbody>
        </table>
        <p className="muted">قاعدة الانتقال: تدريب {num(JPRACT_PASS)}٪ فأكثر يفتح اختبار الإتقان، والنجاح فيه ٩ من ١٠{skill === 'w' ? '، ثمّ مهمّة كتابة تصحّحينها من «📥 للتصحيح» بعلامة ٧ من ١٠ فأكثر' : ''}. من يرسب يعود إلى التدريب، وأخطاؤه تعود إليه للمراجعة بعد يوم ثمّ ٣ أيّام ثمّ أسبوع.</p>
      </div>
    </div>
  )
}
