/** لوحة الطاقم للحساب الذهني: أين يقف كل طالب في السلّم، دقته وسرعته، ومن يحتاج مساعدة. */
import { Brain } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Dialog, EmptyState, LoadingState, Notice, SelectField } from '../../components/ui'
import { formatLongDate, num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { loadAcademic, useLoader, useToast } from '../../pages/admin/shared'
import { LEVELS, MAX_STAGE, STAGES, gatePassed, openFor, stageOf, starSum, stagesOf } from './stages'
import './mental-staff.css'

interface Prog { student_id: number; stage: number; stars: Record<string, number>; updated_at: string }
interface Sess { student_id: number; stage: number; correct: number; total: number; avg_ms: number; passed: boolean; stars: number; created_at: string }
interface Task { id: number; stage: number; rounds: number; min_stars: number; student_ids: number[] | null; due_at: string | null; note: string | null; created_at: string }

export function MentalReport() {
  const toast = useToast()
  const { data: d } = useLoader(loadAcademic)
  const [classId, setClassId] = useState<number | null>(null)
  const [rows, setRows] = useState<{ p: Prog[]; s: Sess[] } | null>(null)
  const [open, setOpen] = useState<number[] | null>(null)
  const [saved, setSaved] = useState<number[]>([1])
  const [busy, setBusy] = useState(false)
  const [cfg, setCfg] = useState({ size: 20, pass: 90 })
  const [savedCfg, setSavedCfg] = useState({ size: 20, pass: 90 })
  const [tasks, setTasks] = useState<Task[]>([])
  const [newTask, setNewTask] = useState<null | { stage: number; rounds: number; minStars: number; who: number[] | null; due: string; note: string }>(null)
  const [who, setWho] = useState<number | null>(null)
  const [ver, setVer] = useState(0)
  const [seq, setSeq] = useState(false) // الفتح من «الخطة» لهذا الصف
  useEffect(() => {
    if (classId == null || !d || !supabase) return
    setRows(null); setOpen(null); setSeq(false)
    supabase.from('track_seq').select('class_id').eq('class_id', classId).eq('track', 'mental').then(({ data }) => setSeq(!!data?.length))
    supabase.from('mm_class').select('open, round_size, pass_pct').eq('class_id', classId).maybeSingle().then(({ data }) => {
      const o = ((data?.open ?? [1]) as number[]); setOpen(o); setSaved(o)
      const c = { size: Number(data?.round_size ?? 20), pass: Number(data?.pass_pct ?? 90) }; setCfg(c); setSavedCfg(c)
    })
    supabase.from('mm_tasks').select('*').eq('class_id', classId).eq('active', true).order('created_at', { ascending: false }).then(({ data }) => setTasks((data ?? []) as Task[]))
    const ids = d.students.filter((x) => x.classId === classId && x.status === 'active').map((x) => x.id)
    if (!ids.length) { setRows({ p: [], s: [] }); return }
    const since = new Date(Date.now() - 30 * 86400_000).toISOString()
    Promise.all([
      supabase.from('mm_progress').select('*').in('student_id', ids),
      supabase.from('mm_sessions').select('student_id, stage, correct, total, avg_ms, passed, stars, created_at, status, answered').in('student_id', ids).or('status.eq.done,answered.eq.true').gte('created_at', since).order('created_at', { ascending: false }),
    ]).then(([a, b]) => { if (a.error || b.error) throw new Error((a.error ?? b.error)!.message); setRows({ p: (a.data ?? []) as Prog[], s: (b.data ?? []) as Sess[] }) })
      .catch((e) => { toast.fail(e); setRows({ p: [], s: [] }) })
  }, [classId, d, ver]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <LoadingState rows={3} />
  const classes = d.classes.filter((c) => c.status === 'active')
  const studs = d.students.filter((x) => x.classId === classId && x.status === 'active')
  const weekAgo = Date.now() - 7 * 86400_000
  const info = studs.map((st) => {
    const p = rows?.p.find((x) => x.student_id === st.id)
    const ss = (rows?.s ?? []).filter((x) => x.student_id === st.id)
    // أتقن = ⭐⭐⭐ (المستويات الثلاثة للوقت)، والمفتوح يشمل ما فتحه الطالب بنجومه واختبارات العبور
    const got = (n: number) => (p?.stars?.[String(n)] ?? 0) >= 3
    const openSet = openFor(saved, p?.stars)
    const stage = STAGES.find((x) => openSet.includes(x.n) && !got(x.n))?.n ?? MAX_STAGE + 1
    const mastered = openSet.filter(got).length
    const onStage = ss.filter((x) => x.stage === stage)
    const d0 = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hebron' })
    const todayFails = ss.filter((x) => !x.passed && new Date(x.created_at).toLocaleDateString('en-CA', { timeZone: 'Asia/Hebron' }) === d0)
    // متعثّر: ٣ محاولات فاشلة ورا بعض على درجته، أو ٣ فشل اليوم بأي درجة (وقف اليوم)
    const stuck = (onStage.length >= 3 && onStage.slice(0, 3).every((x) => !x.passed)) || [...new Set(todayFails.map((x) => x.stage))].some((sg) => todayFails.filter((x) => x.stage === sg).length >= 3)
    // آخر جولة مكتملة (الطلوع بنص الجولة بينحسب فشل بس ما إله نسبة)
    const last = ss.find((x) => x.total > 0)
    const stars = starSum(p?.stars)
    return { st, stage, mastered, open: openSet.length, gates: LEVELS.filter((lv) => gatePassed(p?.stars, lv.n)).length, stars, last, week: ss.filter((x) => +new Date(x.created_at) > weekAgo).length, stuck }
  }).sort((a, b) => b.stage - a.stage || b.stars - a.stars)
  const stuck = info.filter((x) => x.stuck)
  const toggle = (n: number) => setOpen((o) => { const x = o ?? []; return x.includes(n) ? x.filter((y) => y !== n) : [...x, n].sort((a, b) => a - b) })
  const dirty = open != null && (open.join() !== saved.join() || cfg.size !== savedCfg.size || cfg.pass !== savedCfg.pass)
  const save = async () => {
    if (!supabase || classId == null || !open) return
    if (!open.length) { toast.fail(new Error('افتح درجة واحدة على الأقل.')); return }
    setBusy(true)
    const { error } = await supabase.from('mm_class').upsert({ class_id: classId, open, round_size: cfg.size, pass_pct: cfg.pass, updated_at: new Date().toISOString() })
    setBusy(false)
    if (error) toast.fail(new Error(/row-level/i.test(error.message) ? 'فتح الدرجات للإدارة ولمعلمي هذا الصف فقط.' : error.message))
    else { setSaved(open); setSavedCfg(cfg); toast.ok('حُفظت إعدادات الصف') }
  }
  const nameOf = (id: number) => studs.find((x) => x.id === id)?.fullName ?? ''
  const taskDone = (t: Task, sid: number) => (rows?.s ?? []).filter((x) => x.student_id === sid && x.stage === t.stage && x.created_at >= t.created_at && x.stars >= t.min_stars).length >= t.rounds
  const createTask = async () => {
    if (!supabase || classId == null || !newTask) return
    if (newTask.who && !newTask.who.length) { toast.fail(new Error('اختر طالبًا واحدًا على الأقل.')); return }
    setBusy(true)
    const { error } = await supabase.from('mm_tasks').insert({ class_id: classId, stage: newTask.stage, rounds: newTask.rounds, min_stars: newTask.minStars,
      student_ids: newTask.who, due_at: newTask.due ? new Date(newTask.due + 'T23:59:00').toISOString() : null, note: newTask.note.trim() || null })
    setBusy(false)
    if (error) { toast.fail(new Error(/row-level/i.test(error.message) ? 'المهام للإدارة ولمعلمي هذا الصف فقط.' : error.message)); return }
    toast.ok('أُرسلت المهمة للطلاب'); setNewTask(null); setVer((v) => v + 1)
  }
  const endTask = async (id: number) => {
    if (!supabase) return
    const { error } = await supabase.from('mm_tasks').update({ active: false }).eq('id', id)
    if (error) toast.fail(new Error(error.message)); else setTasks((t) => t.filter((x) => x.id !== id))
  }
  const reset = async (sid: number, stage: number) => {
    if (!supabase) return
    const { error } = await supabase.rpc('mm_reset', { p_student: sid, p_stage: stage })
    if (error) toast.fail(new Error(error.message)); else { toast.ok('أُعيدت الدرجة؛ سيتدرّب عليها الطالب من جديد'); setVer((v) => v + 1) }
  }
  const idle = info.filter((x) => x.week === 0)
  return (
    <>
      <Notice tone="info" icon={Brain}>سلّم من {num(MAX_STAGE)} درجة: من الجمع ضمن ١٠ حتى ضرب منزلتين في منزلة والمسائل الذهنية. لكل درجة ٣ نجوم بوقت يقلّ: ⭐ تعلّم ← ⭐⭐ إتقان ← ⭐⭐⭐ طلاقة (مثلًا ١٠ ← ٦ ← ٤ ثوانٍ للسؤال). ⭐⭐⭐ تفتح الدرجة التالية تلقائيًا، وفي آخر كل مستوى «اختبار عبور» مختلط، والنجاح فيه يفتح المستوى التالي. ويمكنكم فتح درجات إضافية للصف من هنا.</Notice>
      <div className="chips" style={{ margin: '12px 0' }}>
        {classes.map((c) => <button key={c.id} type="button" className="mg-cat" aria-selected={classId === c.id} onClick={() => setClassId(c.id)}>{c.name}</button>)}
      </div>
      {classId == null ? <EmptyState icon={Brain} title="اختر صفًا" text="ستظهر درجة كل طالب في سلّم الحساب الذهني." />
        : !rows ? <LoadingState rows={4} /> : (
          <>
            {(stuck.length > 0 || idle.length > 0) && (
              <div className="mms-alerts">
                {stuck.length > 0 && <div className="mms-alert warn">⚠️ <b>{num(stuck.length)}</b> {stuck.length === 1 ? 'طالب متعثّر' : 'طلاب متعثّرون'} (٣ محاولات دون نجاح — يصل المعلمةَ تنبيه، ويتوقف الطالب عند الدرجة حتى الغد): {stuck.map((x) => x.st.fullName.split(' ')[0]).join('، ')}</div>}
                {idle.length > 0 && <div className="mms-alert">💤 <b>{num(idle.length)}</b> لم يتدرّبوا هذا الأسبوع</div>}
              </div>
            )}
            <section className="mms-open">
              <div className="mms-open-h"><b>🔓 الدرجات المفتوحة لهذا الصف</b><small>اختر ما تريد أن يتدرّب عليه الطلاب، وافتح الدرجات تدريجيًا</small></div>
              {seq && <Notice tone="info">فتح الدرجات لهذا الصف من قسم «الخطة ومسارات بنان» ← الخطة ← الحساب الذهني، والاختيار هنا لا يؤثّر ما دام التحكم مشغّلًا.</Notice>}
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
              <div className="mms-cfg">
                <div><b>طول الجولة</b><div className="chips">{[10, 15, 20, 30].map((n) => <button key={n} type="button" className="mg-pick mg-chip" aria-pressed={cfg.size === n} onClick={() => setCfg({ ...cfg, size: n })}>{num(n)} سؤالًا</button>)}</div></div>
                <div><b>نسبة الإتقان</b><div className="chips">{[80, 90, 100].map((n) => <button key={n} type="button" className="mg-pick mg-chip" aria-pressed={cfg.pass === n} onClick={() => setCfg({ ...cfg, pass: n })}>{num(n)}٪</button>)}</div></div>
              </div>
            </section>
            <section className="mms-open">
              <div className="mms-open-h"><b>📌 مهام الحساب الذهني</b><small>اطلب من الصف أو من طلاب محددين جولات على أي درجة — حتى لو أتقنوها</small></div>
              {tasks.map((t) => {
                const targets = t.student_ids ?? studs.map((x) => x.id)
                const done = targets.filter((sid) => taskDone(t, sid)).length
                return (
                  <div key={t.id} className="mms-task">
                    <span className="mms-badge" style={{ background: LEVELS[stageOf(t.stage).level - 1].color }}>{num(t.stage)}</span>
                    <span className="mms-task-tx"><b>{stageOf(t.stage).title}</b>
                      <small>{num(t.rounds)} جولات{t.min_stars ? ` · بـ ${'★'.repeat(t.min_stars)} على الأقل` : ''} · {t.student_ids ? `${num(t.student_ids.length)} طلاب` : 'كل الصف'}{t.due_at ? ` · حتى ${formatLongDate(new Date(t.due_at))}` : ''}</small>
                      {t.note && <small>«{t.note}»</small>}</span>
                    <span className="mms-task-n"><b>{num(done)}/{num(targets.length)}</b><small>أنجزوا</small></span>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => endTask(t.id)}>إنهاء</button>
                  </div>
                )
              })}
              {!newTask ? <button type="button" className="btn btn-primary" style={{ justifySelf: 'start' }} onClick={() => setNewTask({ stage: STAGES.find((x) => saved.includes(x.n))?.n ?? 1, rounds: 3, minStars: 0, who: null, due: '', note: '' })}>+ مهمة جديدة</button> : (
                <div className="mms-new">
                  <SelectField id="mmt-stage" label="الدرجة" value={newTask.stage} onChange={(e) => setNewTask({ ...newTask, stage: Number(e.target.value) })}
                    options={STAGES.map((x) => ({ value: x.n, label: `${num(x.n)}. ${x.title} (${x.example})` }))} />
                  <div><b>عدد الجولات</b><div className="chips">{[1, 2, 3, 5].map((n) => <button key={n} type="button" className="mg-pick mg-chip" aria-pressed={newTask.rounds === n} onClick={() => setNewTask({ ...newTask, rounds: n })}>{num(n)}</button>)}</div></div>
                  <div><b>الشرط</b><div className="chips">{[0, 1, 2, 3].map((n) => <button key={n} type="button" className="mg-pick mg-chip" aria-pressed={newTask.minStars === n} onClick={() => setNewTask({ ...newTask, minStars: n })}>{n === 0 ? 'أي جولة' : `${'★'.repeat(n)} على الأقل`}</button>)}</div></div>
                  <div><b>لمن؟</b>
                    <div className="chips">
                      <button type="button" className="mg-pick mg-chip" aria-pressed={newTask.who == null} onClick={() => setNewTask({ ...newTask, who: null })}>كل الصف</button>
                      <button type="button" className="mg-pick mg-chip" aria-pressed={newTask.who != null} onClick={() => setNewTask({ ...newTask, who: newTask.who ?? [] })}>طلاب محددون</button>
                    </div>
                    {newTask.who && <div className="chips" style={{ marginTop: 6 }}>{studs.map((x) => <button key={x.id} type="button" className="mg-pick mg-chip" aria-pressed={newTask.who!.includes(x.id)} onClick={() => setNewTask({ ...newTask, who: newTask.who!.includes(x.id) ? newTask.who!.filter((y) => y !== x.id) : [...newTask.who!, x.id] })}>{x.fullName.split(' ').slice(0, 2).join(' ')}</button>)}</div>}
                  </div>
                  <div className="mms-cfg">
                    <div className="field" style={{ minWidth: 170 }}><label htmlFor="mmt-due">آخر موعد (اختياري)</label><input id="mmt-due" type="date" className="input" value={newTask.due} onChange={(e) => setNewTask({ ...newTask, due: e.target.value })} /></div>
                    <div className="field" style={{ flex: 1 }}><label htmlFor="mmt-note">رسالة للطلاب (اختياري)</label><input id="mmt-note" className="input" maxLength={120} value={newTask.note} placeholder="مثال: تحدّي الأسبوع — من يحصل على ٣ نجوم؟" onChange={(e) => setNewTask({ ...newTask, note: e.target.value })} /></div>
                  </div>
                  <div className="mms-open-go">
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={createTask}>أرسل المهمة</button>
                    <button type="button" className="btn btn-ghost" onClick={() => setNewTask(null)}>إلغاء</button>
                    <small className="muted">الدرجة تُفتح لهم ضمن المهمة حتى لو كانت مقفلة للصف.</small>
                  </div>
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
              <div className="mms-h"><span>الطالب</span><span>يتدرّب على</span><span>⭐⭐⭐ من المفتوح</span><span>⭐</span><span>آخر جولة</span></div>
              {info.map(({ st, stage, mastered, open: nOpen, gates, stars, last, week, stuck: sk }) => {
                const s = stageOf(Math.min(stage, MAX_STAGE)), lv = LEVELS[s.level - 1]
                return (
                  <div key={st.id} className={'mms-r' + (sk ? ' stuck' : '')} role="button" tabIndex={0} onClick={() => setWho(st.id)} onKeyDown={(e) => e.key === 'Enter' && setWho(st.id)}>
                    <span><b>{st.fullName}</b>{week > 0 && <small>{num(week)} جولات هذا الأسبوع</small>}</span>
                    <span>{stage > MAX_STAGE ? '🌟 أتقن كل المفتوح' : <><i className="mms-badge" style={{ background: lv.color }}>{num(stage)}</i> {s.title}</>}</span>
                    <span className="mms-prog"><span className="mms-bar"><i style={{ width: `${(mastered / Math.max(1, nOpen)) * 100}%`, background: lv.color }} /></span><small>{num(mastered)} / {num(nOpen)}</small></span>
                    <span>{num(stars)}{gates > 0 && <small title="اختبارات عبور ناجحة">🏆 {num(gates)}</small>}</span>
                    <span>{last ? <>{last.stage > 100 ? '🏁 ' : ''}{num(Math.round((last.correct / last.total) * 100))}٪ · {(last.avg_ms / 1000).toFixed(1)} ث<small>{formatLongDate(new Date(last.created_at))}</small></> : <small className="muted">لم يبدأ</small>}</span>
                  </div>
                )
              })}
            </div>
          </>
        )}
      {who != null && (() => {
        const p = rows?.p.find((x) => x.student_id === who)
        return (
          <Dialog open title={nameOf(who)} onClose={() => setWho(null)}>
            <p className="muted" style={{ marginTop: 0 }}>كل نجمة مستوى وقت: ⭐ تعلّم ← ⭐⭐ إتقان ← ⭐⭐⭐ طلاقة. «أعد الدرجة» تمسح نجومها فيتدرّب عليها الطالب من جديد.</p>
            <div className="mms-stu">
              {LEVELS.flatMap((lv) => [...stagesOf(lv.n), { n: -lv.n, level: lv.n, title: '🏁 اختبار العبور' } as unknown as typeof STAGES[number]]).map((x) => {
                if (x.n < 0) {
                  const ok = gatePassed(p?.stars, -x.n), tries = (rows?.s ?? []).filter((r) => r.student_id === who && r.stage === 100 - x.n)
                  return (
                    <div key={x.n} className={ok ? 'got' : ''}>
                      <span className="mms-badge" style={{ background: LEVELS[x.level - 1].color }}>🏁</span>
                      <span>اختبار عبور المستوى {num(x.level)}</span>
                      <span className="mms-st">{ok ? 'ناجح 🏆' : tries.length ? `${num(tries.length)} محاولات` : '—'}</span>
                    </div>
                  )
                }
                const n = p?.stars?.[String(x.n)] ?? 0
                return (
                  <div key={x.n} className={n ? 'got' : ''}>
                    <span className="mms-badge" style={{ background: LEVELS[x.level - 1].color }}>{num(x.n)}</span>
                    <span>{x.title}</span>
                    <span className="mms-st">{n ? '★'.repeat(n) + '☆'.repeat(3 - n) : openFor(saved, p?.stars).includes(x.n) ? 'مفتوحة' : '—'}</span>
                    {n > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => reset(who, x.n)}>↺ أعد الدرجة</button>}
                  </div>
                )
              })}
            </div>
          </Dialog>
        )
      })()}
      {toast.node}
    </>
  )
}
