/**
 * التشخيص بالمهارات:
 * - SkillMatrix: جدول الطلاب × المهارات (لمهمة واحدة أو تراكميًا) مع متوسط الصف.
 * - StudentProfile: نقاط القوة والضعف لطالب، مجمّعة حسب المجال.
 * - SkillsPage: تقرير الصف التراكمي من كل المهام المصححة.
 */
import { AlertTriangle, BarChart3, Star } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Dialog, EmptyState, LoadingState, Notice } from '../../components/ui'
import { loadAcademic, useLoader, useToast } from '../../pages/admin/shared'
import { num } from '../../lib/dates'
import { assignApi } from './api'
import './students.css'
import { toQuestions } from './grade'
import { aggregate, pctOf, profile, splitSkill, tone } from './skills'
import type { Score } from './skills'

type Agg = ReturnType<typeof aggregate>

export function ClassWeak({ agg }: { agg: Agg }) {
  const weak = agg.skills.map((k) => ({ k, p: pctOf(agg.cls.get(k)) })).filter((x) => x.p != null && x.p < 60).sort((a, b) => a.p! - b.p!)
  if (!agg.skills.length) return null
  return weak.length
    ? <Notice tone="warn" icon={AlertTriangle}>أضعف مهارات الصف: {weak.map((w, i) => <span key={w.k}>{i ? '، ' : ''}<b>{splitSkill(w.k).skill}</b> ({num(w.p!)}٪)</span>)}</Notice>
    : <Notice tone="ok" icon={Star}>لا توجد مهارة يقل فيها متوسط الصف عن ٦٠٪.</Notice>
}

export function SkillMatrix({ agg, students, onPick }: { agg: Agg; students: { id: number; name: string }[]; onPick: (id: number) => void }) {
  if (!agg.skills.length) return <EmptyState icon={BarChart3} title="لا توجد مهارات مصنّفة بعد" text="المواد الجديدة تُصنّف أسئلتها بالمهارات تلقائيًا، و«الامتحان التشخيصي» مبني عليها بالكامل." />
  // رؤوس المجالات
  const groups: { d: string; n: number }[] = []
  for (const k of agg.skills) { const d = splitSkill(k).domain; const g = groups[groups.length - 1]; if (g && g.d === d) g.n++; else groups.push({ d, n: 1 }) }
  const rows = students.filter((s) => agg.per.has(s.id))
  return (
    <div className="sk-wrap">
      <table className="sk-tbl">
        <thead>
          {groups.length > 1 && <tr><th />{groups.map((g) => <th key={g.d} colSpan={g.n} className="sk-dom">{g.d}</th>)}</tr>}
          <tr><th>الطالب</th>{agg.skills.map((k) => <th key={k}><span>{splitSkill(k).skill}</span></th>)}</tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id}>
              <td><button type="button" className="sk-name" onClick={() => onPick(s.id)}>{s.name}</button></td>
              {agg.skills.map((k) => { const p = pctOf(agg.per.get(s.id)?.get(k)); return <td key={k} className={'sk-c ' + tone(p)}>{p == null ? '—' : num(p)}</td> })}
            </tr>
          ))}
          <tr className="sk-avg"><td>متوسط الصف</td>{agg.skills.map((k) => { const p = pctOf(agg.cls.get(k)); return <td key={k} className={'sk-c ' + tone(p)}>{p == null ? '—' : num(p)}</td> })}</tr>
        </tbody>
      </table>
      <small className="muted">النسبة = ما حصّله الطالب من مجموع علامات أسئلة المهارة. أخضر ٨٠٪ فأكثر، أصفر ٥٠–٧٩٪، أحمر أقل من ٥٠٪. اضغط اسم الطالب لعرض ملفه.</small>
    </div>
  )
}

export function StudentProfile({ name, m, onClose }: { name: string; m: Map<string, Score> | undefined; onClose: () => void }) {
  const pr = profile(m)
  const byDomain = new Map<string, { k: string; p: number }[]>()
  for (const [k, v] of m ?? new Map()) { const p = pctOf(v); if (p == null) continue; const d = splitSkill(k).domain; byDomain.set(d, [...(byDomain.get(d) ?? []), { k, p }]) }
  return (
    <Dialog open title={`ملف مهارات ${name}`} onClose={onClose}>
      <div className="sk-prof">
        <div className="sk-sum">
          <div className="lo"><b>نقاط الضعف</b>{pr.weak.length ? pr.weak.map((r) => <span key={r.k}>{splitSkill(r.k).skill} <i>{num(r.p)}٪</i></span>) : <span>لا يوجد</span>}</div>
          <div className="hi"><b>نقاط القوة</b>{pr.strong.length ? pr.strong.map((r) => <span key={r.k}>{splitSkill(r.k).skill} <i>{num(r.p)}٪</i></span>) : <span>لا يوجد بعد</span>}</div>
        </div>
        {[...byDomain.entries()].map(([d, list]) => (
          <section key={d}>
            <h4>{d} <small>{num(Math.round(list.reduce((x, r) => x + r.p, 0) / list.length))}٪</small></h4>
            {list.map((r) => (
              <div key={r.k} className="sk-bar"><span>{splitSkill(r.k).skill}</span><i><em className={tone(r.p)} style={{ width: r.p + '%' }} /></i><b>{num(r.p)}٪</b></div>
            ))}
          </section>
        ))}
        {!byDomain.size && <p className="muted">لا توجد نتائج مصنّفة بالمهارات لهذا الطالب بعد.</p>}
      </div>
    </Dialog>
  )
}

/** تقرير الصف التراكمي: كل المهام المصححة للصف، أو لمادة واحدة */
export function SkillsPage() {
  const toast = useToast()
  const { data: d } = useLoader(loadAcademic)
  const [classId, setClassId] = useState<number | null>(null)
  const [subject, setSubject] = useState<number | null>(null)
  const [data, setData] = useState<Awaited<ReturnType<typeof assignApi.forClass>> | null>(null)
  const [pick, setPick] = useState<number | null>(null)
  useEffect(() => {
    if (classId == null) return
    setData(null); setSubject(null)
    assignApi.forClass(classId).then(setData).catch((e) => { toast.fail(e); setData([]) })
  }, [classId]) // eslint-disable-line react-hooks/exhaustive-deps
  const rows = useMemo(() => (data ?? []).filter((x) => subject == null || x.a.subjectId === subject), [data, subject])
  const agg = useMemo(() => aggregate(rows.map((x) => ({ qs: toQuestions(x.content), subs: x.subs }))), [rows])
  if (!d) return <LoadingState rows={3} />
  const classes = d.classes.filter((c) => c.status === 'active')
  const students = d.students.filter((s) => s.classId === classId).map((s) => ({ id: s.id, name: s.fullName }))
  const subjects = [...new Set((data ?? []).map((x) => x.a.subjectId).filter((x): x is number => x != null))]
  return (
    <>
      <Notice tone="info" icon={BarChart3}>تقرير تراكمي من كل المهام المصححة للصف: أين يقف كل طالب في كل مهارة، وما نقاط ضعف الصف.</Notice>
      <div className="chips" style={{ margin: '12px 0' }}>
        {classes.map((c) => <button key={c.id} type="button" className="mg-cat" aria-selected={classId === c.id} onClick={() => setClassId(c.id)}>{c.name}</button>)}
      </div>
      {classId == null ? <EmptyState icon={BarChart3} title="اختر صفًا" text="سيظهر جدول مهارات طلابه من كل المهام المصححة." />
        : !data ? <LoadingState rows={4} /> : (
          <>
            {subjects.length > 1 && (
              <div className="chips" style={{ marginBottom: 10 }}>
                <button type="button" className="mg-cat" aria-selected={subject == null} onClick={() => setSubject(null)}>كل المواد</button>
                {subjects.map((id) => <button key={id} type="button" className="mg-cat" aria-selected={subject === id} onClick={() => setSubject(id)}>{d.subjects.find((x) => x.id === id)?.name ?? '—'}</button>)}
              </div>
            )}
            <p className="muted" style={{ margin: '0 0 8px' }}>من {num(rows.length)} مهمة.</p>
            <ClassWeak agg={agg} />
            <SkillMatrix agg={agg} students={students} onPick={setPick} />
          </>
        )}
      {pick != null && <StudentProfile name={students.find((s) => s.id === pick)?.name ?? ''} m={agg.per.get(pick)} onClose={() => setPick(null)} />}
      {toast.node}
    </>
  )
}
