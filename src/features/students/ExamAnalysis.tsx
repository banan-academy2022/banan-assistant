/* تحليل الامتحان للإدارة والمساعدة الأكاديمية:
   ١) أرقام فورية من النتائج (توزيع العلامات، أصعب الأسئلة، المهارات، الخيار الخاطئ الشائع)
   ٢) تقرير ذكي: مشكلات جماعية وفردية، مفاهيم خاطئة، أسئلة مشكوك فيها، وخطة علاجية.
   يصل لمحرك التحليل أرقام مجمّعة ورموز طلاب (ط١، ط٢…) فقط، والأسماء تُعاد هنا على الجهاز. */
import { useMemo, useState } from 'react'
import { Notice } from '../../components/ui'
import { useToast } from '../../pages/admin/shared'
import { num } from '../../lib/dates'
import { assignApi } from './api'
import type { Assignment, Submission } from './api'
import type { Q } from './grade'

/* eslint-disable @typescript-eslint/no-explicit-any */
const AR = '٠١٢٣٤٥٦٧٨٩'
const code = (i: number) => 'ط' + String(i + 1).replace(/\d/g, (d) => AR[Number(d)])
const pc = (x: number) => Math.round(x * 100)

export function ExamAnalysis({ a, qs, subs, targets, name, title, onSaved }: { a: Assignment; qs: Q[]; subs: Submission[]; targets: number[]; name: (id: number) => string; title: string; onSaved: (r: Record<string, any>) => void }) {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const done = subs.filter((s) => s.submittedAt)
  const codes = useMemo(() => new Map(done.map((s, i) => [s.studentId, code(i)])), [done])
  const byCode = useMemo(() => new Map([...codes].map(([id, c]) => [c, id])), [codes])

  const st = useMemo(() => {
    const pctOf = (s: Submission) => (Number(s.max) ? Number(s.score) / Number(s.max) : 0)
    const ps = done.map(pctOf).sort((x, y) => x - y)
    const bands = { '٩٠٪ فأكثر': 0, '٧٥–٨٩٪': 0, '٥٠–٧٤٪': 0, 'أقل من ٥٠٪': 0 } as Record<string, number>
    for (const p of ps) bands[p >= 0.9 ? '٩٠٪ فأكثر' : p >= 0.75 ? '٧٥–٨٩٪' : p >= 0.5 ? '٥٠–٧٤٪' : 'أقل من ٥٠٪']++
    const top = new Set([...done].sort((x, y) => pctOf(y) - pctOf(x)).slice(0, Math.max(1, Math.ceil(done.length / 4))).map((s) => s.studentId))
    const questions = qs.map((q, i) => {
      const rows = done.map((s) => ({ s, d: s.detail?.[q.id], v: s.answers?.[q.id] }))
      const graded = rows.filter((r) => r.d && r.d.ok !== null)
      const right = graded.filter((r) => r.d!.ok === true).length
      const partial = graded.filter((r) => r.d!.ok !== true && Number(r.d!.got) > 0).length
      const empty = rows.filter((r) => r.v == null || r.v === '' || (Array.isArray(r.v) && !r.v.length)).length
      let topWrong: { text: string; pct: number } | null = null
      if ((q.type === 'mcq' || q.type === 'fill' || q.type === 'tf') && graded.length) {
        const cnt = new Map<string, number>()
        for (const r of graded) if (r.d!.ok === false && r.v != null && r.v !== '') {
          const t = q.type === 'tf' ? (r.v ? 'صح' : 'خطأ') : String(q.options?.[Number(r.v)] ?? '')
          cnt.set(t, (cnt.get(t) ?? 0) + 1)
        }
        const best = [...cnt].sort((x, y) => y[1] - x[1])[0]
        if (best) topWrong = { text: best[0], pct: pc(best[1] / graded.length) }
      }
      const wrongBy = graded.filter((r) => r.d!.ok !== true).map((r) => codes.get(r.s.studentId)!)
      const correctText = q.type === 'mcq' || q.type === 'fill' ? q.options?.[Number(q.answer)] : q.type === 'tf' ? (q.answer ? 'صح' : 'خطأ') : q.type === 'short' ? String(q.answer ?? '') : undefined
      return {
        n: i + 1, type: q.type, q: String(q.q ?? '').slice(0, 180), skill: q.skill ?? null, section: q.section ?? null,
        correctPct: graded.length ? pc(right / graded.length) : null, partialPct: graded.length ? pc(partial / graded.length) : null, emptyPct: done.length ? pc(empty / done.length) : null,
        correct: correctText?.slice(0, 120), topWrong,
        topStudentsWrongPct: top.size ? pc(graded.filter((r) => top.has(r.s.studentId) && r.d!.ok !== true).length / top.size) : null,
        wrongBy: wrongBy.length <= Math.max(3, Math.floor(done.length / 3)) ? wrongBy : undefined,
      }
    })
    const sk = new Map<string, { got: number; of: number; per: Map<string, { got: number; of: number }> }>()
    for (const s of done) for (const q of qs) {
      const d = s.detail?.[q.id]; if (!q.skill || !d || d.ok === null) continue
      const v = sk.get(q.skill) ?? { got: 0, of: 0, per: new Map() }
      v.got += Number(d.got) || 0; v.of += Number(d.of) || 0
      const c = codes.get(s.studentId)!; const w = v.per.get(c) ?? { got: 0, of: 0 }; w.got += Number(d.got) || 0; w.of += Number(d.of) || 0; v.per.set(c, w)
      sk.set(q.skill, v)
    }
    const skills = [...sk].map(([k, v]) => ({ skill: k, pct: v.of ? pc(v.got / v.of) : null, weakStudents: [...v.per].filter(([, w]) => w.of && w.got / w.of < 0.6).map(([c]) => c) }))
      .sort((x, y) => (x.pct ?? 0) - (y.pct ?? 0))
    const students = done.map((s) => ({ code: codes.get(s.studentId)!, pct: pc(pctOf(s)), minutes: s.submittedAt ? Math.round((Date.parse(s.submittedAt) - Date.parse(s.startedAt)) / 60000) : null, unanswered: qs.filter((q) => s.answers?.[q.id] == null || s.answers?.[q.id] === '').length }))
    return {
      exam: { title, kind: a.kind, questions: qs.length },
      class: { students: targets.length, submitted: done.length, avgPct: ps.length ? pc(ps.reduce((x, y) => x + y, 0) / ps.length) : null, medianPct: ps.length ? pc(ps[Math.floor(ps.length / 2)]) : null, bands },
      questions, skills, students,
    }
  }, [done, qs, codes, targets.length, title, a.kind])

  const rep = a.analysis
  const run = async () => {
    if (done.length < 2) { toast.fail(new Error('يلزم تسليم طالبين على الأقل ليكون للتحليل معنى.')); return }
    setBusy(true)
    try { onSaved(await assignApi.analyze(a.id, st)); toast.ok('اكتمل التحليل') } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  const names = (cs: string[] = []) => cs.map((c) => byCode.get(c)).filter((x): x is number => x != null).map(name)
  const withNames = (t: string) => String(t ?? '').replace(/ط[٠-٩]+/g, (c) => (byCode.has(c) ? name(byCode.get(c)!) : c))
  const hardest = [...st.questions].filter((q) => q.correctPct != null).sort((x, y) => x.correctPct! - y.correctPct!).slice(0, 6)
  const maxBand = Math.max(1, ...Object.values(st.class.bands))

  return (
    <div className="ea">
      {/* الأرقام الفورية */}
      <div className="ea-grid">
        <section className="ea-card">
          <h3>توزيع العلامات</h3>
          {Object.entries(st.class.bands).map(([k, v], i) => (
            <div key={k} className="ea-bar"><span>{k}</span><i className={'b' + i} style={{ width: `${(v / maxBand) * 100}%` }} /><b>{num(v)}</b></div>
          ))}
          <small className="muted">المتوسط {st.class.avgPct != null ? num(st.class.avgPct) + '٪' : '—'} · الوسيط {st.class.medianPct != null ? num(st.class.medianPct) + '٪' : '—'} · سلّم {num(st.class.submitted)} من {num(st.class.students)}</small>
        </section>
        <section className="ea-card">
          <h3>أصعب الأسئلة</h3>
          {hardest.map((q) => (
            <div key={q.n} className="ea-q">
              <span className="ea-n">{num(q.n)}</span>
              <div><p>{q.q}</p>{q.topWrong && q.topWrong.pct >= 20 && <small>الخيار الخاطئ الأشهر: «{q.topWrong.text}» ({num(q.topWrong.pct)}٪)</small>}</div>
              <b className={q.correctPct! < 50 ? 'lo' : q.correctPct! < 75 ? 'mid' : 'hi'}>{num(q.correctPct!)}٪</b>
            </div>
          ))}
        </section>
        {st.skills.length > 0 && (
          <section className="ea-card">
            <h3>المهارات</h3>
            {st.skills.map((s) => (
              <div key={s.skill} className="ea-bar sk"><span>{s.skill}</span><i className={(s.pct ?? 0) < 50 ? 'lo' : (s.pct ?? 0) < 75 ? 'mid' : 'hi'} style={{ width: `${s.pct ?? 0}%` }} /><b>{s.pct != null ? num(s.pct) + '٪' : '—'}</b></div>
            ))}
          </section>
        )}
      </div>

      {/* التقرير الذكي */}
      <div className="ea-head">
        <h3>🧠 التحليل التربوي</h3>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={run}>{busy ? 'جارٍ التحليل… (حتى دقيقة)' : rep ? 'حدّث التحليل' : 'حلّل الامتحان'}</button>
      </div>
      {!rep ? <Notice tone="info">اضغط «حلّل الامتحان» بعد أن يسلّم معظم الصف: يحدّد المشكلات الجماعية والفردية، والمفاهيم الخاطئة، والأسئلة التي تحتاج مراجعة، ويقترح خطة علاجية. لا تُرسل أسماء الطلاب إلى محرك التحليل.</Notice> : (
        <div className="ea-rep">
          <div className={'ea-hero lv-' + ({ 'ممتاز': 4, 'جيد': 3, 'متوسط': 2, 'ضعيف': 1 } as Record<string, number>)[rep.level] }>
            <span>{rep.level}</span><b>{rep.headline}</b><p>{withNames(rep.summary)}</p>
          </div>
          {rep.collective?.length > 0 && (
            <section><h4>🔴 مشكلات جماعية (تحتاج إعادة شرح للصف)</h4>
              {rep.collective.map((x: any, i: number) => <div key={i} className="ea-item red"><b>{x.title}</b><p>📊 {x.evidence}</p><p>🔎 {x.why}</p><p>✅ {x.action}</p></div>)}
            </section>
          )}
          {rep.groups?.length > 0 && (
            <section><h4>🟠 مشكلات لمجموعات أو طلاب محددين</h4>
              {rep.groups.map((x: any, i: number) => (
                <div key={i} className="ea-item orange"><b>{x.title}</b>
                  {names(x.students).length > 0 && <div className="ea-names">{names(x.students).map((n) => <span key={n}>{n}</span>)}</div>}
                  <p>📊 {withNames(x.evidence)}</p><p>✅ {withNames(x.action)}</p></div>
              ))}
            </section>
          )}
          {rep.misconceptions?.length > 0 && (
            <section><h4>💡 مفاهيم خاطئة كشفها الامتحان</h4>
              {rep.misconceptions.map((x: any, i: number) => <div key={i} className="ea-item"><b>السؤال {num(Number(x.q))}: «{x.wrong}»</b><p>{x.meaning}</p></div>)}
            </section>
          )}
          {rep.suspicious?.length > 0 && (
            <section><h4>⚠️ أسئلة تستحق المراجعة (قد يكون السؤال أو مفتاحه غير دقيق)</h4>
              {rep.suspicious.map((x: any, i: number) => <div key={i} className="ea-item yellow"><b>السؤال {num(Number(x.q))}</b><p>{x.note}</p></div>)}
              <small className="muted">راجعها من «الأسئلة والإجابات»، ويمكنك تعديل الإجابة أو حذف السؤال فتُعاد العلامات تلقائيًا.</small>
            </section>
          )}
          {rep.strengths?.length > 0 && (
            <section><h4>🟢 نقاط القوة</h4><ul>{rep.strengths.map((x: string, i: number) => <li key={i}>{withNames(x)}</li>)}</ul></section>
          )}
          {rep.plan?.length > 0 && (
            <section><h4>📋 الخطة العلاجية</h4>
              <table className="ea-plan"><thead><tr><th>الخطوة</th><th>المسؤول</th><th>متى</th></tr></thead>
                <tbody>{rep.plan.map((x: any, i: number) => <tr key={i}><td>{withNames(x.step)}</td><td>{x.who}</td><td>{x.when}</td></tr>)}</tbody></table>
            </section>
          )}
          {rep.forTeacher && (
            <section><h4>✉️ رسالة للمعلمة</h4>
              <div className="ea-item"><p>{rep.forTeacher}</p>
                <button type="button" className="btn btn-soft btn-sm" onClick={() => navigator.clipboard.writeText(rep.forTeacher).then(() => toast.ok('نُسخت الرسالة'), () => {})}>انسخ الرسالة</button></div>
            </section>
          )}
          <small className="muted">أُعدّ {rep.at ? new Date(rep.at).toLocaleString('ar') : ''}. التحليل مساعد للقرار؛ راجعه بخبرتك.</small>
        </div>
      )}
      {toast.node}
    </div>
  )
}
/* eslint-enable @typescript-eslint/no-explicit-any */
