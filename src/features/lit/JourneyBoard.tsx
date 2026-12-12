/** 🧭 لوحة المعلّمة لرحلة فهم المقروء: توزيع الصفّ على الدرجات، تنبيهات مختصرة، وجدول الطلّاب */
import { useEffect, useState } from 'react'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { JSKILLS, JPRACT_PASS } from './journey'
import { LEVELS, L_PASS_SETS, L_PRACT_PASS } from './levels'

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

/** 🏆 لوحة المستويات للمعلّمة: مستوى كلّ طالب وحالة أقسامه، وتنبيهات مختصرة */
export function LevelsBoard({ rows, studs, ws = [] }: { rows: { student_id: number; journey?: Record<string, unknown> }[]; studs: { id: number; name: string }[]; ws?: { student_id: number; prompt_id: string; status: string; mark: number | null }[] }) {
  const info = studs.map((st) => {
    const j = (rows.find((r) => r.student_id === st.id)?.journey ?? {}) as { L?: { lv: number; sec: Record<string, { b?: Record<string, number>; t?: boolean }> }; days?: Record<string, number>; hist?: Hist[] }
    const L = j.L ?? { lv: 1, sec: {} }, lv = LEVELS[L.lv - 1]
    const secs = lv ? lv.sections.map((sec) => {
      const s = L.sec?.[`${sec.s}${L.lv}`] ?? {}, good = Object.values(s.b ?? {}).filter((x) => x >= L_PRACT_PASS).length
      const tk = (sec.tasks ?? []).map((t) => ws.filter((x) => x.student_id === st.id && x.prompt_id === t.id))
      const wPass = tk.every((w) => w.some((x) => x.status === 'reviewed' && Number(x.mark ?? 0) >= 7)), pend = tk.some((w) => w[0]?.status === 'new')
      const done = !!s.t && wPass
      return { sec, done, txt: done ? (sec.aloud ? '🏅 (+🎙️)' : '🏅') : s.t ? (pend ? '⏳ كتابة' : sec.tasks?.length ? '✍️ مهمّة' : sec.aloud ? '🎙️ قراءة' : '🏅') : `${num(good)}/${num(Math.min(L_PASS_SETS, sec.sets.length))}` }
    }) : []
    const fails = (j.hist ?? []).filter((h) => h.k === 'test' && h.s?.startsWith('L') && h.n === L.lv && h.t && h.c / h.t < 0.9).length
    const last = Object.keys(j.days ?? {}).sort().pop(), idle = daysAgo(last)
    return { st, L, secs, fails, idle, started: !!j.L }
  })
  // 🔒 تدريبات رسب فيها الطالب اليوم: تُفتح غدًا، أو الآن بإذن المعلّمة
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hebron' }).format(new Date())
  const [ok, setOk] = useState<Set<string>>(new Set())
  const locks = info.flatMap((x) => Object.entries(x.L.sec ?? {}).flatMap(([key, v]) => Object.entries((v as { lk?: Record<string, string> }).lk ?? {}).filter(([, d]) => d === today).map(([k]) => {
    const n = Number(key.slice(1)), sec = LEVELS[n - 1]?.sections.find((q) => q.s === key[0])
    return { st: x.st, item: `${key}:${k}`, label: `${sec?.icon ?? ''} ${sec?.title ?? key} · ${sec?.setNames[Number(k)] ?? ''}` }
  })))
  useEffect(() => {
    if (!supabase || !locks.length) return
    supabase.from('lit_unlock').select('student_id, item').in('student_id', [...new Set(locks.map((l) => l.st.id))]).is('used_at', null)
      .then(({ data }) => setOk(new Set((data ?? []).map((r) => `${r.student_id}|${r.item}`))))
  }, [locks.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const allow = async (sid: number, item: string) => {
    if (!supabase) return
    const { error } = await supabase.from('lit_unlock').insert({ student_id: sid, item })
    if (!error) setOk((o) => new Set([...o, `${sid}|${item}`])); else alert('تعذّر السماح: ' + error.message)
  }
  const pend = info.filter((x) => x.secs.some((s) => s.txt === '⏳ كتابة'))
  const stuck = info.filter((x) => x.fails >= 2), idle = info.filter((x) => x.started && x.idle != null && x.idle >= 7), never = info.filter((x) => !x.started)
  return (
    <div className="jb">
      <section className="jb-dist">
        <div className="jb-h"><b>🏆 مستويات لغتي: أين يقف الصفّ؟</b><small>ينتقل الطالب إلى المستوى التالي حين يتقن أقسام مستواه كلّها</small></div>
        <div className="jb-bars" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>{[1, 2, 3, 4].map((n) => { const g = info.filter((x) => Math.min(x.L.lv, 4) === n), mx = Math.max(1, ...[1, 2, 3, 4].map((k) => info.filter((x) => Math.min(x.L.lv, 4) === k).length)); return (
          <div key={n} className="jb-bar" title={g.map((x) => x.st.name).join('، ')}><span className="n">{g.length ? num(g.length) : ''}</span><i style={{ height: `${(g.length / mx) * 100}%` }} /><small>المستوى {num(n)}</small></div>) })}</div>
      </section>
      {locks.length > 0 && (
        <section className="jb-alerts">
          <div className="jb-al gray"><b>🔒 تدريبات رسب فيها طلّاب اليوم ({num(locks.length)})</b><small>تُفتح لهم تلقائيًّا غدًا. إن أردتِ أن يعيدوها اليوم (بعد أن تراجعي معهم النصّ مثلًا) اسمحي لهم بمحاولة واحدة.</small></div>
          {locks.map((l) => (
            <div key={l.st.id + l.item} className="jb-lock"><span><b>{l.st.name}</b> · {l.label}</span>
              {ok.has(`${l.st.id}|${l.item}`) ? <em>✓ سُمح بمحاولة</em> : <button type="button" className="btn sm" onClick={() => allow(l.st.id, l.item)}>🔓 اسمح بالإعادة</button>}
            </div>
          ))}
        </section>
      )}
      {(pend.length > 0 || stuck.length > 0 || idle.length > 0 || never.length > 0) && (
        <section className="jb-alerts">
          {pend.length > 0 && <div className="jb-al amber"><b>📥 مهامّ كتابة بانتظار تصحيحك ({num(pend.length)})</b><span>{pend.map((x) => x.st.name).join('، ')}</span><small>صحّحيها من تبويب «📥 للتصحيح»؛ علامة ٧ من ١٠ فأكثر تُكمل قسم الكتابة.</small></div>}
          {stuck.length > 0 && <div className="jb-al red"><b>🚩 رسبوا في اختبار إتقان مرّتين أو أكثر في مستواهم</b><span>{stuck.map((x) => x.st.name).join('، ')}</span></div>}
          {idle.length > 0 && <div className="jb-al amber"><b>⏸️ لم يتدرّبوا منذ أسبوع أو أكثر</b><span>{idle.map((x) => x.st.name).join('، ')}</span></div>}
          {never.length > 0 && <div className="jb-al gray"><b>لم يبدؤوا بعد ({num(never.length)})</b><span>{never.map((x) => x.st.name).join('، ')}</span></div>}
        </section>
      )}
      <div className="lsr-table-wrap">
        <table className="lsr-table">
          <thead><tr><th>الطالب</th><th>المستوى</th>{LEVELS[0].sections.map((s) => <th key={s.s}>{s.icon} {s.title}</th>)}<th>آخر نشاط</th></tr></thead>
          <tbody>{info.sort((a, b) => a.L.lv - b.L.lv).map((x) => (
            <tr key={x.st.id}><td><b>{x.st.name}</b></td><td>{x.L.lv > LEVELS.length ? `✓ أنهى ${num(LEVELS.length)}` : num(x.L.lv)}</td>
              {x.secs.length ? x.secs.map((s) => <td key={s.sec.s}>{s.txt}</td>) : LEVELS[0].sections.map((s) => <td key={s.s}>—</td>)}
              <td>{x.idle == null ? '—' : x.idle === 0 ? 'اليوم' : x.idle === 1 ? 'أمس' : `قبل ${num(x.idle)} يوم`}</td></tr>
          ))}</tbody>
        </table>
        <p className="muted">في كلّ قسم: النجاح في كلّ التدريبات بنسبة {num(L_PRACT_PASS)}٪ يفتح اختبار الإتقان (٩٠٪)، وفهم المقروء يحتاج قراءة جهريّة لنصّ الاختبار، وورشة الكتابة تحتاج مهمّتين تصحّحينهما بعلامة ٧ من ١٠ فأكثر.</p>
      </div>
    </div>
  )
}
