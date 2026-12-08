/** لوحة الطاقم للحساب الذهني: أين يقف كل طالب في السلّم، دقته وسرعته، ومن يحتاج مساعدة. */
import { Brain } from 'lucide-react'
import { useEffect, useState } from 'react'
import { EmptyState, LoadingState, Notice } from '../../components/ui'
import { formatLongDate, num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { loadAcademic, useLoader, useToast } from '../../pages/admin/shared'
import { LEVELS, MAX_STAGE, stageOf } from './stages'
import './mental-staff.css'

interface Prog { student_id: number; stage: number; stars: Record<string, number>; updated_at: string }
interface Sess { student_id: number; stage: number; correct: number; total: number; avg_ms: number; passed: boolean; created_at: string }

export function MentalReport() {
  const toast = useToast()
  const { data: d } = useLoader(loadAcademic)
  const [classId, setClassId] = useState<number | null>(null)
  const [rows, setRows] = useState<{ p: Prog[]; s: Sess[] } | null>(null)
  useEffect(() => {
    if (classId == null || !d || !supabase) return
    setRows(null)
    const ids = d.students.filter((x) => x.classId === classId && x.status === 'active').map((x) => x.id)
    if (!ids.length) { setRows({ p: [], s: [] }); return }
    const since = new Date(Date.now() - 30 * 86400_000).toISOString()
    Promise.all([
      supabase.from('mm_progress').select('*').in('student_id', ids),
      supabase.from('mm_sessions').select('student_id, stage, correct, total, avg_ms, passed, created_at').in('student_id', ids).gte('created_at', since).order('created_at', { ascending: false }),
    ]).then(([a, b]) => { if (a.error || b.error) throw new Error((a.error ?? b.error)!.message); setRows({ p: (a.data ?? []) as Prog[], s: (b.data ?? []) as Sess[] }) })
      .catch((e) => { toast.fail(e); setRows({ p: [], s: [] }) })
  }, [classId, d]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <LoadingState rows={3} />
  const classes = d.classes.filter((c) => c.status === 'active')
  const studs = d.students.filter((x) => x.classId === classId && x.status === 'active')
  const weekAgo = Date.now() - 7 * 86400_000
  const info = studs.map((st) => {
    const p = rows?.p.find((x) => x.student_id === st.id)
    const ss = (rows?.s ?? []).filter((x) => x.student_id === st.id)
    const stage = p?.stage ?? 1
    const onStage = ss.filter((x) => x.stage === stage)
    const stuck = onStage.length >= 3 && onStage.slice(0, 3).every((x) => !x.passed)
    const last = ss[0]
    const stars = Object.values(p?.stars ?? {}).reduce((a, b) => a + b, 0)
    return { st, stage, stars, last, week: ss.filter((x) => +new Date(x.created_at) > weekAgo).length, stuck }
  }).sort((a, b) => b.stage - a.stage || b.stars - a.stars)
  const stuck = info.filter((x) => x.stuck)
  const idle = info.filter((x) => x.week === 0)
  return (
    <>
      <Notice tone="info" icon={Brain}>سلّم من {num(MAX_STAGE)} درجة: من الجمع ضمن ١٠ حتى ضرب منزلتين في منزلة والمسائل الذهنية. الطالب ينتقل للدرجة التالية عند ٩٠٪ دقة وسرعة معقولة.</Notice>
      <div className="chips" style={{ margin: '12px 0' }}>
        {classes.map((c) => <button key={c.id} type="button" className="mg-cat" aria-selected={classId === c.id} onClick={() => setClassId(c.id)}>{c.name}</button>)}
      </div>
      {classId == null ? <EmptyState icon={Brain} title="اختر صفًا" text="ستظهر درجة كل طالب في سلّم الحساب الذهني." />
        : !rows ? <LoadingState rows={4} /> : (
          <>
            {(stuck.length > 0 || idle.length > 0) && (
              <div className="mms-alerts">
                {stuck.length > 0 && <div className="mms-alert warn">⚠️ <b>{num(stuck.length)}</b> {stuck.length === 1 ? 'طالب متعثّر' : 'طلاب متعثّرون'} على درجتهم (٣ محاولات دون إتقان): {stuck.map((x) => x.st.fullName.split(' ')[0]).join('، ')}</div>}
                {idle.length > 0 && <div className="mms-alert">💤 <b>{num(idle.length)}</b> لم يتدرّبوا هذا الأسبوع</div>}
              </div>
            )}
            <div className="mms-levels">
              {LEVELS.map((lv) => {
                const n = info.filter((x) => stageOf(Math.min(x.stage, MAX_STAGE)).level === lv.n && x.stage <= MAX_STAGE).length
                return <div key={lv.n} style={{ ['--lc' as string]: lv.color }}><span>{lv.icon}</span><b>{num(n)}</b><small>{lv.title}</small></div>
              })}
              <div style={{ ['--lc' as string]: '#e9a92b' }}><span>🏆</span><b>{num(info.filter((x) => x.stage > MAX_STAGE).length)}</b><small>أتمّوا السلّم</small></div>
            </div>
            <div className="mms-table">
              <div className="mms-h"><span>الطالب</span><span>الدرجة الحالية</span><span>التقدّم</span><span>⭐</span><span>آخر جولة</span></div>
              {info.map(({ st, stage, stars, last, week, stuck: sk }) => {
                const s = stageOf(Math.min(stage, MAX_STAGE)), lv = LEVELS[s.level - 1]
                return (
                  <div key={st.id} className={'mms-r' + (sk ? ' stuck' : '')}>
                    <span><b>{st.fullName}</b>{week > 0 && <small>{num(week)} جولات هذا الأسبوع</small>}</span>
                    <span>{stage > MAX_STAGE ? '🏆 أتمّ السلّم' : <><i className="mms-badge" style={{ background: lv.color }}>{num(stage)}</i> {s.title}</>}</span>
                    <span className="mms-bar"><i style={{ width: `${(Math.min(stage - 1, MAX_STAGE) / MAX_STAGE) * 100}%`, background: lv.color }} /></span>
                    <span>{num(stars)}</span>
                    <span>{last ? <>{num(Math.round((last.correct / last.total) * 100))}٪ · {(last.avg_ms / 1000).toFixed(1)} ث<small>{formatLongDate(new Date(last.created_at))}</small></> : <small className="muted">لم يبدأ</small>}</span>
                  </div>
                )
              })}
            </div>
          </>
        )}
      {toast.node}
    </>
  )
}
