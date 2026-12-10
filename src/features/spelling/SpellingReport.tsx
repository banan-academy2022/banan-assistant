/** لوحة الطاقم للقراءة والإملاء: فتح الدرجات، المهام، تحديد المستوى، وخريطة الأخطاء للصف ولكل طالب. */
import { PenLine } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Dialog, EmptyState, LoadingState, Notice, SelectField } from '../../components/ui'
import { formatLongDate, num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { loadAcademic, useLoader, useToast } from '../../pages/admin/shared'
import { CAT_LABEL, ITEM, LEVELS, MAX_STAGE, STAGES, judge } from './bank'
import type { Cat } from './bank'
import '../mental/mental-staff.css'

interface Prog { student_id: number; stars: Record<string, number>; errors: Record<string, number>; place: number | null; placed_at: string | null }
interface Sess { student_id: number; stage: number; correct: number; total: number; passed: boolean; stars: number; errors: Record<string, number>; wrong: { id: string; given: unknown }[]; created_at: string }
interface Task { id: number; stage: number; rounds: number; min_stars: number; student_ids: number[] | null; due_at: string | null; note: string | null; created_at: string }
const stageOf = (n: number) => STAGES[Math.min(Math.max(n, 1), MAX_STAGE) - 1]
const SHOW = (k: string) => k !== 'other' && k !== 'drop' && k !== 'extra'
/** نصيحة علاجية لكل نوع خطأ (للمعلمة) */
const FIX: Partial<Record<Cat, string>> = {
  madd: 'تدريب «حركة أم مد» (الدرجة ٣) مع التصفيق على المد، وإملاء كلمات فيها مدود.', haraka: 'تمييز الحركات سماعًا بكلمات قصيرة، ثم قراءتها بصوت عالٍ.',
  sukun: 'قراءة مقاطع ساكنة (مِنْ، قُلْ) وتقطيع الكلمات.', syll: 'تقطيع الكلمات بالتصفيق، وتركيبها من بطاقات المقاطع.', shadda: 'شرح أن المشدد حرفان (سكْكَر)، ثم إملاء كلمات مشددة.',
  tanween: 'التفريق بين نون الكلمة (لبن) ونون التنوين (كتابٌ) بالوقف على الكلمة.', taa: 'قاعدة الوقف: ما يُلفظ هاءً عند الوقف يُكتب «ة».', al: '«ال» تُكتب دائمًا: تصنيف كلمات شمسية/قمرية.',
  alif: 'رد الفعل إلى المضارع: يدعو ← دعا، يرمي ← رمى.', sim: 'تمارين أزواج صوتية (تين/طين، سار/صار) سماعًا ونطقًا.', hamza: 'همزة القطع تُلفظ دائمًا، ثم قاعدة أقوى الحركتين للمتوسطة.',
  read: 'قراءة يومية قصيرة بصوت عالٍ مع المعلمة، ثم أسئلة فهم شفوية.',
}

export function SpellingReport() {
  const toast = useToast()
  const { data: d } = useLoader(loadAcademic)
  const [classId, setClassId] = useState<number | null>(null)
  const [rows, setRows] = useState<{ p: Prog[]; s: Sess[] } | null>(null)
  const [open, setOpen] = useState<number[] | null>(null)
  const [saved, setSaved] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [cfg, setCfg] = useState({ size: 10, pass: 85, placement: true })
  const [savedCfg, setSavedCfg] = useState({ size: 10, pass: 85, placement: true })
  const [tasks, setTasks] = useState<Task[]>([])
  const [newTask, setNewTask] = useState<null | { stage: number; rounds: number; minStars: number; who: number[] | null; due: string; note: string }>(null)
  const [who, setWho] = useState<number | null>(null)
  const [ver, setVer] = useState(0)
  useEffect(() => {
    if (classId == null || !d || !supabase) return
    setRows(null); setOpen(null)
    supabase.from('sp_class').select('open, round_size, pass_pct, placement').eq('class_id', classId).maybeSingle().then(({ data }) => {
      const o = ((data?.open ?? []) as number[]); setOpen(o); setSaved(o)
      const c = { size: Number(data?.round_size ?? 10), pass: Number(data?.pass_pct ?? 85), placement: data?.placement ?? true }; setCfg(c); setSavedCfg(c)
    })
    supabase.from('sp_tasks').select('*').eq('class_id', classId).eq('active', true).order('created_at', { ascending: false }).then(({ data }) => setTasks((data ?? []) as Task[]))
    const ids = d.students.filter((x) => x.classId === classId && x.status === 'active').map((x) => x.id)
    if (!ids.length) { setRows({ p: [], s: [] }); return }
    const since = new Date(Date.now() - 45 * 86400_000).toISOString()
    Promise.all([
      supabase.from('sp_progress').select('*').in('student_id', ids),
      supabase.from('sp_sessions').select('student_id, stage, correct, total, passed, stars, errors, wrong, created_at').in('student_id', ids).gte('created_at', since).order('created_at', { ascending: false }),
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
    const got = (n: number) => (p?.stars?.[String(n)] ?? 0) > 0
    const avail = [...new Set([...saved, ...(p?.place ? [p.place] : [])])]
    const stage = p?.place && !got(p.place) ? p.place : STAGES.find((x) => avail.includes(x.n) && !got(x.n))?.n ?? MAX_STAGE + 1
    const stars = Object.values(p?.stars ?? {}).reduce((a, b) => a + b, 0)
    const onStage = ss.filter((x) => x.stage === stage)
    const stuck = onStage.length >= 3 && onStage.slice(0, 3).every((x) => !x.passed)
    const top = Object.entries(p?.errors ?? {}).filter(([k]) => SHOW(k)).sort((a, b) => b[1] - a[1]).slice(0, 2)
    return { st, p, stage, stars, last: ss[0], week: ss.filter((x) => +new Date(x.created_at) > weekAgo).length, stuck, top }
  }).sort((a, b) => a.stage - b.stage || a.stars - b.stars)
  // خريطة أخطاء الصف: مجموع الأخطاء وعدد الطلاب الذين يتكرر عندهم النوع (٢ فأكثر)
  const classErr = new Map<string, { n: number; who: number }>()
  for (const x of info) for (const [k, v] of Object.entries(x.p?.errors ?? {})) {
    if (!SHOW(k)) continue
    const c = classErr.get(k) ?? { n: 0, who: 0 }; c.n += v; if (v >= 2) c.who++; classErr.set(k, c)
  }
  const errList = [...classErr].sort((a, b) => b[1].n - a[1].n)
  const maxErr = Math.max(1, ...errList.map(([, v]) => v.n))
  const placed = info.filter((x) => x.p?.placed_at).length
  const stuck = info.filter((x) => x.stuck)
  const toggle = (n: number) => setOpen((o) => { const x = o ?? []; return x.includes(n) ? x.filter((y) => y !== n) : [...x, n].sort((a, b) => a - b) })
  const dirty = open != null && (open.join() !== saved.join() || cfg.size !== savedCfg.size || cfg.pass !== savedCfg.pass || cfg.placement !== savedCfg.placement)
  const save = async () => {
    if (!supabase || classId == null || !open) return
    setBusy(true)
    const { error } = await supabase.from('sp_class').upsert({ class_id: classId, open, round_size: cfg.size, pass_pct: cfg.pass, placement: cfg.placement, updated_at: new Date().toISOString() })
    setBusy(false)
    if (error) toast.fail(new Error(/row-level/i.test(error.message) ? 'الإعدادات للإدارة ولمعلمي هذا الصف فقط.' : error.message))
    else { setSaved(open); setSavedCfg(cfg); toast.ok('حُفظت إعدادات الصف') }
  }
  const nameOf = (id: number) => studs.find((x) => x.id === id)?.fullName ?? ''
  const taskDone = (t: Task, sid: number) => (rows?.s ?? []).filter((x) => x.student_id === sid && x.stage === t.stage && x.created_at >= t.created_at && x.stars >= t.min_stars).length >= t.rounds
  const createTask = async () => {
    if (!supabase || classId == null || !newTask) return
    if (newTask.who && !newTask.who.length) { toast.fail(new Error('اختر طالبًا واحدًا على الأقل.')); return }
    setBusy(true)
    const { error } = await supabase.from('sp_tasks').insert({ class_id: classId, stage: newTask.stage, rounds: newTask.rounds, min_stars: newTask.minStars,
      student_ids: newTask.who, due_at: newTask.due ? new Date(newTask.due + 'T23:59:00').toISOString() : null, note: newTask.note.trim() || null })
    setBusy(false)
    if (error) { toast.fail(new Error(/row-level/i.test(error.message) ? 'المهام للإدارة ولمعلمي هذا الصف فقط.' : error.message)); return }
    toast.ok('أُرسلت المهمة للطلاب'); setNewTask(null); setVer((v) => v + 1)
  }
  const endTask = async (id: number) => {
    if (!supabase) return
    const { error } = await supabase.from('sp_tasks').update({ active: false }).eq('id', id)
    if (error) toast.fail(new Error(error.message)); else setTasks((t) => t.filter((x) => x.id !== id))
  }
  const reset = async (sid: number, stage: number, msg: string) => {
    if (!supabase) return
    const { error } = await supabase.rpc('sp_reset', { p_student: sid, p_stage: stage })
    if (error) toast.fail(new Error(error.message)); else { toast.ok(msg); setVer((v) => v + 1) }
  }
  /** مجموعات علاجية: طلاب يتكرر عندهم نوع الخطأ نفسه */
  const groupOf = (k: string) => info.filter((x) => (x.p?.errors?.[k] ?? 0) >= 2).map((x) => x.st.fullName.split(' ')[0])
  const idle = info.filter((x) => x.week === 0)
  return (
    <>
      <Notice tone="info" icon={PenLine}>سلّم علاجي من {num(MAX_STAGE)} درجة يجمع القراءة والكتابة: من الحركات والمدود والمقاطع إلى التاء والتنوين و«ال» والهمزات وقراءة الجمل وفهمها. يبدأ كل طالب بامتحان تحديد المستوى فتُفتح له درجته تلقائيًا، وأنتم تفتحون للصف ما تريدون.</Notice>
      <div className="chips" style={{ margin: '12px 0' }}>
        {classes.map((c) => <button key={c.id} type="button" className="mg-cat" aria-selected={classId === c.id} onClick={() => setClassId(c.id)}>{c.name}</button>)}
      </div>
      {classId == null ? <EmptyState icon={PenLine} title="اختر صفًا" text="ستظهر خريطة أخطاء الصف ودرجة كل طالب." />
        : !rows ? <LoadingState rows={4} /> : (
          <>
            {(stuck.length > 0 || idle.length > 0 || placed < info.length) && (
              <div className="mms-alerts">
                {placed < info.length && <div className="mms-alert">🧭 أنهى <b>{num(placed)}</b> من {num(info.length)} امتحان تحديد المستوى</div>}
                {stuck.length > 0 && <div className="mms-alert warn">⚠️ متعثّرون على درجتهم (٣ محاولات): {stuck.map((x) => x.st.fullName.split(' ')[0]).join('، ')}</div>}
                {idle.length > 0 && <div className="mms-alert">💤 <b>{num(idle.length)}</b> لم يتدرّبوا هذا الأسبوع</div>}
              </div>
            )}
            {errList.length > 0 && (
              <section className="mms-open">
                <div className="mms-open-h"><b>🎯 خريطة أخطاء الصف</b><small>من كل ما كتبه الطلاب: أين تتركّز المشكلة، ومن يحتاج علاجًا في كل نوع</small></div>
                {errList.map(([k, v]) => {
                  const g = groupOf(k)
                  return (
                    <div key={k} className="spr-err">
                      <div className="spr-bar"><span>{CAT_LABEL[k as Cat] ?? k}</span><i style={{ width: `${(v.n / maxErr) * 100}%` }} /><b>{num(v.n)}</b></div>
                      <small>{v.who >= Math.max(3, info.length * 0.4) ? '🔴 مشكلة جماعية — أعيدي شرح القاعدة للصف. ' : g.length ? '🟠 مجموعة: ' : ''}{g.length > 0 && g.join('، ')}</small>
                      {FIX[k as Cat] && <small className="muted">💡 {FIX[k as Cat]}</small>}
                    </div>
                  )
                })}
              </section>
            )}
            <section className="mms-open">
              <div className="mms-open-h"><b>🔓 الدرجات المفتوحة لهذا الصف</b><small>درجة تحديد المستوى تُفتح لكل طالب تلقائيًا؛ هنا تفتحون للجميع ما تريدون</small></div>
              {!open ? <LoadingState rows={1} /> : LEVELS.map((lv) => (
                <div key={lv.n} className="mms-open-row">
                  <span className="mms-lv" style={{ background: lv.color }}>{lv.title}</span>
                  <div className="chips">
                    {STAGES.filter((x) => x.level === lv.n).map((x) => (
                      <button key={x.n} type="button" className="mg-pick mg-chip" aria-pressed={open.includes(x.n)} onClick={() => toggle(x.n)} title={x.example}>{x.icon} {num(x.n)}. {x.title}</button>
                    ))}
                  </div>
                </div>
              ))}
              {open && (
                <div className="mms-open-go">
                  <button type="button" className="btn btn-primary" disabled={!dirty || busy} onClick={save}>{busy ? 'جارٍ الحفظ…' : dirty ? 'احفظ' : 'محفوظ'}</button>
                  <small className="muted">{num(open.length)} درجات مفتوحة للصف</small>
                </div>
              )}
              <div className="mms-cfg">
                <div><b>طول الجولة</b><div className="chips">{[8, 10, 12, 15].map((n) => <button key={n} type="button" className="mg-pick mg-chip" aria-pressed={cfg.size === n} onClick={() => setCfg({ ...cfg, size: n })}>{num(n)} أسئلة</button>)}</div></div>
                <div><b>نسبة الإتقان</b><div className="chips">{[75, 85, 100].map((n) => <button key={n} type="button" className="mg-pick mg-chip" aria-pressed={cfg.pass === n} onClick={() => setCfg({ ...cfg, pass: n })}>{num(n)}٪</button>)}</div></div>
                <div><b>تحديد المستوى</b><div className="chips"><button type="button" className="mg-pick mg-chip" aria-pressed={cfg.placement} onClick={() => setCfg({ ...cfg, placement: !cfg.placement })}>{cfg.placement ? 'مفعّل' : 'متوقف'}</button></div></div>
              </div>
            </section>
            <section className="mms-open">
              <div className="mms-open-h"><b>📌 مهام القراءة والإملاء</b><small>جولات على أي درجة للصف أو لمجموعة علاجية</small></div>
              {tasks.map((t) => {
                const targets = t.student_ids ?? studs.map((x) => x.id)
                const done = targets.filter((sid) => taskDone(t, sid)).length
                const s = stageOf(t.stage)
                return (
                  <div key={t.id} className="mms-task">
                    <span className="mms-badge" style={{ background: LEVELS[s.level - 1].color }}>{num(t.stage)}</span>
                    <span className="mms-task-tx"><b>{s.title}</b>
                      <small>{num(t.rounds)} جولات{t.min_stars ? ` · بـ ${'★'.repeat(t.min_stars)} على الأقل` : ''} · {t.student_ids ? `${num(t.student_ids.length)} طلاب` : 'كل الصف'}{t.due_at ? ` · حتى ${formatLongDate(new Date(t.due_at))}` : ''}</small>
                      {t.note && <small>«{t.note}»</small>}</span>
                    <span className="mms-task-n"><b>{num(done)}/{num(targets.length)}</b><small>أنجزوا</small></span>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => endTask(t.id)}>إنهاء</button>
                  </div>
                )
              })}
              {!newTask ? <button type="button" className="btn btn-primary" style={{ justifySelf: 'start' }} onClick={() => setNewTask({ stage: saved[0] ?? 2, rounds: 2, minStars: 0, who: null, due: '', note: '' })}>+ مهمة جديدة</button> : (
                <div className="mms-new">
                  <SelectField id="spt-stage" label="الدرجة" value={newTask.stage} onChange={(e) => setNewTask({ ...newTask, stage: Number(e.target.value) })}
                    options={STAGES.map((x) => ({ value: x.n, label: `${num(x.n)}. ${x.title}` }))} />
                  {errList.length > 0 && <div><b>مجموعة علاجية سريعة</b><div className="chips">{errList.slice(0, 5).map(([k]) => {
                    const ids = info.filter((x) => (x.p?.errors?.[k] ?? 0) >= 2).map((x) => x.st.id)
                    const st = STAGES.find((x) => x.cat === k)
                    return ids.length ? <button key={k} type="button" className="mg-pick mg-chip" onClick={() => setNewTask({ ...newTask, who: ids, ...(st ? { stage: st.n } : {}) })}>{CAT_LABEL[k as Cat]} ({num(ids.length)})</button> : null
                  })}</div></div>}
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
                    <div className="field" style={{ minWidth: 170 }}><label htmlFor="spt-due">آخر موعد (اختياري)</label><input id="spt-due" type="date" className="input" value={newTask.due} onChange={(e) => setNewTask({ ...newTask, due: e.target.value })} /></div>
                    <div className="field" style={{ flex: 1 }}><label htmlFor="spt-note">رسالة للطلاب (اختياري)</label><input id="spt-note" className="input" maxLength={120} value={newTask.note} onChange={(e) => setNewTask({ ...newTask, note: e.target.value })} /></div>
                  </div>
                  <div className="mms-open-go">
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={createTask}>أرسل المهمة</button>
                    <button type="button" className="btn btn-ghost" onClick={() => setNewTask(null)}>إلغاء</button>
                  </div>
                </div>
              )}
            </section>
            <div className="mms-table">
              <div className="mms-h"><span>الطالب</span><span>يتدرّب على</span><span>أكثر أخطائه</span><span>⭐</span><span>آخر جولة</span></div>
              {info.map(({ st, p, stage, stars, last, week, stuck: sk, top }) => {
                const s = stageOf(stage), lv = LEVELS[s.level - 1]
                return (
                  <div key={st.id} className={'mms-r' + (sk ? ' stuck' : '')} role="button" tabIndex={0} onClick={() => setWho(st.id)} onKeyDown={(e) => e.key === 'Enter' && setWho(st.id)}>
                    <span><b>{st.fullName}</b>{week > 0 && <small>{num(week)} جولات هذا الأسبوع</small>}{!p?.placed_at && <small>🧭 لم يُنهِ تحديد المستوى</small>}</span>
                    <span>{stage > MAX_STAGE ? '🌟 أتقن كل المتاح' : <><i className="mms-badge" style={{ background: lv.color }}>{num(stage)}</i> {s.title}</>}</span>
                    <span>{top.length ? top.map(([k, v]) => <small key={k} className="spr-tag">{CAT_LABEL[k as Cat]} ({num(v)})</small>) : <small className="muted">—</small>}</span>
                    <span>{num(stars)}</span>
                    <span>{last ? <>{num(Math.round((last.correct / last.total) * 100))}٪ · {last.stage ? `درجة ${num(last.stage)}` : 'تحديد المستوى'}<small>{formatLongDate(new Date(last.created_at))}</small></> : <small className="muted">لم يبدأ</small>}</span>
                  </div>
                )
              })}
            </div>
          </>
        )}
      {who != null && (() => {
        const p = rows?.p.find((x) => x.student_id === who)
        const ss = (rows?.s ?? []).filter((x) => x.student_id === who)
        const errs = Object.entries(p?.errors ?? {}).filter(([k]) => SHOW(k)).sort((a, b) => b[1] - a[1])
        const mx = Math.max(1, ...errs.map(([, v]) => v))
        const wrongs = ss.flatMap((x) => (x.wrong ?? []).map((w) => ({ ...w, at: x.created_at }))).slice(0, 12)
        const showGiven = (id: string, g: unknown) => { const it = ITEM.get(id); return it?.t === 'pick' ? it.w[Number(g)] ?? '—' : Array.isArray(g) ? g.join(' ـ ') : String(g ?? '') || '—' }
        return (
          <Dialog open title={nameOf(who)} onClose={() => setWho(null)}>
            <div className="spr-stu">
              <p className="muted" style={{ margin: 0 }}>{p?.placed_at ? `تحديد المستوى: يبدأ من الدرجة ${num(p.place ?? 1)} (${stageOf(p.place ?? 1).title})` : 'لم يُنهِ امتحان تحديد المستوى بعد.'}</p>
              {errs.length > 0 && (<>
                <b>🎯 خريطة أخطائه</b>
                {errs.map(([k, v]) => <div key={k} className="spr-bar"><span>{CAT_LABEL[k as Cat] ?? k}</span><i style={{ width: `${(v / mx) * 100}%` }} /><b>{num(v)}</b></div>)}
              </>)}
              {wrongs.length > 0 && (<>
                <b>✍️ آخر ما كتبه خطأً</b>
                <div className="spr-wrong">{wrongs.map((w, k) => { const it = ITEM.get(w.id); const r = it ? judge(it, '', stageOf(Number(w.id.split('-')[0])).cat).right : ''; return <div key={k}><span className="no">✗ {showGiven(w.id, w.given)}</span><span className="ok">✓ {r}</span></div> })}</div>
              </>)}
              <b>⭐ الدرجات</b>
              <div className="mms-stu">
                {STAGES.map((x) => {
                  const n = p?.stars?.[String(x.n)] ?? 0
                  return (
                    <div key={x.n} className={n ? 'got' : ''}>
                      <span className="mms-badge" style={{ background: LEVELS[x.level - 1].color }}>{num(x.n)}</span>
                      <span>{x.title}</span>
                      <span className="mms-st">{n ? '★'.repeat(n) + '☆'.repeat(3 - n) : saved.includes(x.n) || p?.place === x.n ? 'مفتوحة' : '—'}</span>
                      {n > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => reset(who, x.n, 'أُعيدت الدرجة')}>↺ أعد الدرجة</button>}
                    </div>
                  )
                })}
              </div>
              <div className="chips">
                {p?.placed_at && <button type="button" className="btn btn-soft btn-sm" onClick={() => reset(who, 0, 'سيعيد الطالب امتحان تحديد المستوى')}>🧭 أعد تحديد المستوى</button>}
                {errs.length > 0 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => reset(who, -1, 'مُسحت خريطة الأخطاء')}>امسح خريطة الأخطاء</button>}
              </div>
            </div>
          </Dialog>
        )
      })()}
      {toast.node}
    </>
  )
}
