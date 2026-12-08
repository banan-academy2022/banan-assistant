/** لوحة الطاقم للحساب الذهني: أين يقف كل طالب في السلّم، دقته وسرعته، ومن يحتاج مساعدة. */
import { Brain } from 'lucide-react'
import { useEffect, useState } from 'react'
import { EmptyState, LoadingState, Notice } from '../../components/ui'
import { formatLongDate, num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { loadAcademic, useLoader, useToast } from '../../pages/admin/shared'
import { LEVELS, MAX_STAGE, STAGES, stageOf } from './stages'
import './mental-staff.css'

interface Prog { student_id: number; stage: number; stars: Record<string, number>; updated_at: string }
interface Sess { student_id: number; stage: number; correct: number; total: number; avg_ms: number; passed: boolean; created_at: string }

export function MentalReport() {
  const toast = useToast()
  const { data: d } = useLoader(loadAcademic)
  const [classId, setClassId] = useState<number | null>(null)
  const [rows, setRows] = useState<{ p: Prog[]; s: Sess[] } | null>(null)
  const [open, setOpen] = useState<number[] | null>(null)
  const [saved, setSaved] = useState<number[]>([1])
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (classId == null || !d || !supabase) return
    setRows(null); setOpen(null)
    supabase.from('mm_class').select('open').eq('class_id', classId).maybeSingle().then(({ data }) => { const o = ((data?.open ?? [1]) as number[]); setOpen(o); setSaved(o) })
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
    const got = (n: number) => (p?.stars?.[String(n)] ?? 0) > 0
    const openSet = saved
    const stage = STAGES.find((x) => openSet.includes(x.n) && !got(x.n))?.n ?? MAX_STAGE + 1
    const mastered = openSet.filter(got).length
    const onStage = ss.filter((x) => x.stage === stage)
    const stuck = onStage.length >= 3 && onStage.slice(0, 3).every((x) => !x.passed)
    const last = ss[0]
    const stars = Object.values(p?.stars ?? {}).reduce((a, b) => a + b, 0)
    return { st, stage, mastered, stars, last, week: ss.filter((x) => +new Date(x.created_at) > weekAgo).length, stuck }
  }).sort((a, b) => b.stage - a.stage || b.stars - a.stars)
  const stuck = info.filter((x) => x.stuck)
  const toggle = (n: number) => setOpen((o) => { const x = o ?? []; return x.includes(n) ? x.filter((y) => y !== n) : [...x, n].sort((a, b) => a - b) })
  const dirty = open != null && open.join() !== saved.join()
  const save = async () => {
    if (!supabase || classId == null || !open) return
    if (!open.length) { toast.fail(new Error('افتح درجة واحدة على الأقل.')); return }
    setBusy(true)
    const { error } = await supabase.from('mm_class').upsert({ class_id: classId, open, updated_at: new Date().toISOString() })
    setBusy(false)
    if (error) toast.fail(new Error(/row-level/i.test(error.message) ? 'فتح الدرجات للإدارة ولمعلمي هذا الصف فقط.' : error.message))
    else { setSaved(open); toast.ok('حُفظت الدرجات المفتوحة للصف') }
  }
  const idle = info.filter((x) => x.week === 0)
  return (
    <>
      <Notice tone="info" icon={Brain}>سلّم من {num(MAX_STAGE)} درجة: من الجمع ضمن ١٠ حتى ضرب منزلتين في منزلة والمسائل الذهنية. أنتم تفتحون الدرجات لكل صف تدريجيًا، والطالب يتقن الدرجة بـ ٩٠٪ دقة وسرعة معقولة.</Notice>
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
            <section className="mms-open">
              <div className="mms-open-h"><b>🔓 الدرجات المفتوحة لهذا الصف</b><small>اختر ما تريد أن يتدرّب عليه الطلاب، وافتح الدرجات تدريجيًا</small></div>
              {!open ? <LoadingState rows={1} /> : LEVELS.map((lv) => (
                <div key={lv.n} className="mms-open-row">
                  <span className="mms-lv" style={{ background: lv.color }}>{lv.icon} {lv.title}</span>
                  <div className="chips">
                    {STAGES.filter((x) => x.level === lv.n).map((x) => (
                      <button key={x.n} type="button" className="mg-pick mg-chip" aria-pressed={open.includes(x.n)} onClick={() => toggle(x.n)} title={x.example}>{num(x.n)}. {x.title}</button>
                    ))}
                  </div>
                </div>
              ))}
              {open && (
                <div className="mms-open-go">
                  <button type="button" className="btn btn-soft btn-sm" onClick={() => { const nx = STAGES.find((x) => !open.includes(x.n)); if (nx) setOpen([...open, nx.n].sort((a, b) => a - b)) }}>+ افتح الدرجة التالية</button>
                  <button type="button" className="btn btn-primary" disabled={!dirty || busy} onClick={save}>{busy ? 'جارٍ الحفظ…' : dirty ? 'احفظ' : 'محفوظ'}</button>
                  <small className="muted">{num(open.length)} درجات مفتوحة</small>
                </div>
              )}
            </section>
            <div className="mms-levels">
              {LEVELS.map((lv) => {
                const n = info.filter((x) => stageOf(Math.min(x.stage, MAX_STAGE)).level === lv.n && x.stage <= MAX_STAGE).length
                return <div key={lv.n} style={{ ['--lc' as string]: lv.color }}><span>{lv.icon}</span><b>{num(n)}</b><small>{lv.title}</small></div>
              })}
              <div style={{ ['--lc' as string]: '#e9a92b' }}><span>🌟</span><b>{num(info.filter((x) => x.stage > MAX_STAGE).length)}</b><small>أتقنوا كل المفتوح</small></div>
            </div>
            <div className="mms-table">
              <div className="mms-h"><span>الطالب</span><span>يتدرّب على</span><span>أتقن من المفتوح</span><span>⭐</span><span>آخر جولة</span></div>
              {info.map(({ st, stage, mastered, stars, last, week, stuck: sk }) => {
                const s = stageOf(Math.min(stage, MAX_STAGE)), lv = LEVELS[s.level - 1]
                return (
                  <div key={st.id} className={'mms-r' + (sk ? ' stuck' : '')}>
                    <span><b>{st.fullName}</b>{week > 0 && <small>{num(week)} جولات هذا الأسبوع</small>}</span>
                    <span>{stage > MAX_STAGE ? '🌟 أتقن كل المفتوح' : <><i className="mms-badge" style={{ background: lv.color }}>{num(stage)}</i> {s.title}</>}</span>
                    <span className="mms-prog"><span className="mms-bar"><i style={{ width: `${(mastered / Math.max(1, saved.length)) * 100}%`, background: lv.color }} /></span><small>{num(mastered)} / {num(saved.length)}</small></span>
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
