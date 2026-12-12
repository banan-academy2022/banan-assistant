/**
 * لوحة الطاقم لـ«لغتي المتقدّمة»: إعدادات الصفّ (جهاز الصفّ آيباد/لاب توب، المستويات، هدف السرعة، المسارات، تصحيح الجهريّة آليًّا)،
 * صندوق التصحيح (الكتابة والقراءة الجهريّة)، لوحة الصفّ، وخريطة مهارات الفهم.
 */
import { Trophy } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Dialog, EmptyState, LoadingState, Notice } from '../../components/ui'
import { Tabs } from '../../components/ui/Extra'
import { formatLongDate, num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { loadAcademic, useLoader, useToast } from '../../pages/admin/shared'
import { GRADE_LABEL, MASTER_MARK, MASTER_STARS, PROMPTS, READ, RUBRIC, SKILL_FIX, SKILL_LABEL, SPEED, SPELL, STEPS, VOCAB, XSETS, speedBand } from './bank'
import type { Grade, Skill } from './bank'
import { JourneyBoard, LevelsBoard } from './JourneyBoard'
import { LTASKS } from './levels'
import '../mental/mental-staff.css'
import './lit-staff.css'

interface Timing { lt?: Record<string, number>; read?: number; write?: number; silent?: number; aloud?: number; q?: { spell?: number; ex?: number; read?: number }; open?: { days: number[]; from: string; to: string } | null; daily?: number }
interface Cls { device: 'tablet' | 'laptop'; grades: number[] | null; speed_target: number; tracks: string[]; ai_aloud: boolean; timing: Timing; reveal: { instant?: boolean; score?: boolean; marks?: boolean } }
interface Prog { student_id: number; read: Record<string, number>; skills: Record<string, [number, number]>; spell: Record<string, number>; ex: Record<string, number>; steps: Record<string, { sent?: boolean }>; speed: { id: string; wpm: number; acc: number; at: string }[]; best_wpm: number }
interface W { id: number; student_id: number; prompt_id: string; blocks: string[]; body: string; words: number; status: 'new' | 'reviewed' | 'redo'; scores: Record<string, number> | null; mark: number | null; feedback: string | null; ai: Record<string, unknown> | null; created_at: string }
interface A { id: number; student_id: number; passage_id: string; path: string | null; secs: number; status: 'new' | 'reviewed' | 'passed' | 'retry'; errors: number[]; wcpm: number | null; acc: number | null; note: string | null; ai: { errors?: { i: number; word: string; said: string; type: string }[]; fluency?: string; note?: string } | null; attempt: number; created_at: string }
const DEF: Cls = { device: 'tablet', grades: null, speed_target: 100, tracks: ['read', 'speed', 'vocab', 'spell', 'write'], ai_aloud: false, timing: {}, reveal: {} }
const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت']
const TRACKS = [{ k: 'read', l: '📖 فهم المقروء' }, { k: 'speed', l: '⏱️ سرعة القراءة' }, { k: 'vocab', l: '📚 الثروة اللغويّة' }, { k: 'spell', l: '✍️ الإملاء المتقدّم' }, { k: 'write', l: '🧭 طريق الكاتب والكتابة' }]
const gradeOf = (name: string) => /خامس/.test(name) ? 5 : /سادس/.test(name) ? 6 : /سابع/.test(name) ? 7 : null
const titleOf = (pid: string) => LTASKS.find((t) => t.id === pid) ? `🏆 المستوى ${num(LTASKS.find((t) => t.id === pid)!.n)}: ${LTASKS.find((t) => t.id === pid)!.task.title}` : STEPS.find((s) => s.id === pid) ? `🧭 خطوة ${num(STEPS.find((s) => s.id === pid)!.n)}: ${STEPS.find((s) => s.id === pid)!.task.title}` : `🖋️ ${PROMPTS.find((p) => p.id === pid)?.title ?? pid}`
const pwords = (t: string) => t.split(/\s+/).filter((w) => /[ء-ي]/.test(w))

export function LitReport() {
  const toast = useToast()
  const { data: d } = useLoader(loadAcademic)
  const [classId, setClassId] = useState<number | null>(null)
  const [cfg, setCfg] = useState<Cls>(DEF), [saved, setSaved] = useState<Cls>(DEF)
  const [rows, setRows] = useState<{ p: Prog[]; w: W[]; a: A[] } | null>(null)
  const [tab, setTab] = useState<'inbox' | 'levels' | 'journey' | 'wjourney' | 'board' | 'skills' | 'cfg'>('inbox')
  const [ver, setVer] = useState(0)
  const [ew, setEw] = useState<W | null>(null)
  const [ea, setEa] = useState<A | null>(null)
  useEffect(() => {
    if (classId == null || !d || !supabase) return
    setRows(null)
    supabase.from('lit_class').select('device, grades, speed_target, tracks, ai_aloud, timing, reveal').eq('class_id', classId).maybeSingle().then(({ data }) => { const c = { ...DEF, ...(data ?? {}) } as Cls; setCfg(c); setSaved(c) })
    const ids = d.students.filter((x) => x.classId === classId && x.status === 'active').map((x) => x.id)
    if (!ids.length) { setRows({ p: [], w: [], a: [] }); return }
    Promise.all([
      supabase.from('lit_progress').select('*').in('student_id', ids),
      supabase.from('lit_writing').select('*').in('student_id', ids).order('created_at', { ascending: false }).limit(300),
      supabase.from('lit_aloud').select('*').in('student_id', ids).order('created_at', { ascending: false }).limit(300),
    ]).then(([a, b, c]) => { const e = a.error ?? b.error ?? c.error; if (e) throw new Error(e.message); setRows({ p: (a.data ?? []) as Prog[], w: (b.data ?? []) as W[], a: (c.data ?? []) as A[] }) })
      .catch((e) => { toast.fail(e); setRows({ p: [], w: [], a: [] }) })
  }, [classId, d, ver]) // eslint-disable-line react-hooks/exhaustive-deps
  const studs = useMemo(() => d?.students.filter((x) => x.classId === classId && x.status === 'active') ?? [], [d, classId])
  if (!d) return <LoadingState rows={3} />
  const classes = d.classes.filter((c) => c.status === 'active')
  const cname = classes.find((c) => c.id === classId)?.name ?? ''
  const grades = (cfg.grades?.length ? cfg.grades : gradeOf(cname) ? [gradeOf(cname)!] : [5, 6, 7]) as Grade[]
  const nameOf = (id: number) => studs.find((x) => x.id === id)?.fullName ?? ''
  const dirty = JSON.stringify(cfg) !== JSON.stringify(saved)
  const setT = (x: Partial<Timing>) => setCfg((c) => ({ ...c, timing: { ...c.timing, ...x } }))
  const save = async () => {
    if (!supabase || classId == null) return
    const { error } = await supabase.from('lit_class').upsert({ class_id: classId, device: cfg.device, grades: cfg.grades?.length ? cfg.grades : null, speed_target: cfg.speed_target, tracks: cfg.tracks, ai_aloud: cfg.ai_aloud, timing: cfg.timing, reveal: cfg.reveal, updated_at: new Date().toISOString() })
    if (error) toast.fail(new Error(/row-level/i.test(error.message) ? 'الإعدادات للإدارة ولمعلّمي هذا الصفّ فقط.' : error.message))
    else { setSaved(cfg); toast.ok('حُفظت إعدادات الصفّ') }
  }

  const info = studs.map((st) => {
    const p = rows?.p.find((x) => x.student_id === st.id)
    const sk = p?.skills ?? {}
    const tot = Object.values(sk).reduce((a, [r, t]) => [a[0] + r, a[1] + t], [0, 0])
    const weak = (Object.entries(sk) as [Skill, [number, number]][]).filter(([, [, t]]) => t >= 3).map(([k, [r, t]]) => ({ k, pc: r / t })).sort((a, b) => a.pc - b.pc)[0]
    const al = rows?.a.find((x) => x.student_id === st.id && (x.status === 'reviewed' || x.status === 'passed'))
    // 🎯 الإتقان: تدريب بنجمتين فأكثر + كتابة صُحّحت بعلامة ٧/١٠ فأكثر
    const doneSteps = STEPS.filter((s) => s.practice.every((x) => (p?.ex?.[x] ?? 0) >= MASTER_STARS) && !!rows?.w.some((w) => w.student_id === st.id && w.prompt_id === s.id && w.status === 'reviewed' && Number(w.mark ?? 0) >= MASTER_MARK)).length
    const lastW = p?.speed?.[p.speed.length - 1]?.wpm
    return { st, p, comp: tot[1] ? Math.round((tot[0] / tot[1]) * 100) : null, weak, al, doneSteps, lastW,
      spell: Object.values(p?.spell ?? {}).reduce((a, b) => a + b, 0), vocab: VOCAB.reduce((a, v) => a + (p?.ex?.[v.id] ?? 0), 0),
      pend: rows?.w.filter((w) => w.student_id === st.id && w.status === 'new').length ?? 0 }
  })
  const pendW = (rows?.w ?? []).filter((w) => w.status === 'new')
  const pendA = (rows?.a ?? []).filter((a) => a.status === 'new' || (a.status === 'retry' && a.attempt >= 3))
  // خريطة مهارات الصفّ
  const classSk = (Object.keys(SKILL_LABEL) as Skill[]).map((k) => {
    let r = 0, t = 0; const weakWho: string[] = []
    for (const x of info) { const v = x.p?.skills?.[k]; if (!v) continue; r += v[0]; t += v[1]; if (v[1] >= 3 && v[0] / v[1] < 0.6) weakWho.push(x.st.fullName.split(' ')[0]) }
    return { k, pc: t ? Math.round((r / t) * 100) : null, t, weakWho }
  })

  return (
    <>
      {toast.node}
      <Notice tone="info" icon={Trophy}>«لغتي المتقدّمة» للصفوف الخامس والسادس والسابع: فهم المقروء بالمهارات، وسرعة القراءة (صامتة وجهريّة)، والثروة اللغويّة، والإملاء المتقدّم، و«طريق الكاتب» بتسع خطوات متدرّجة، وورشة كتابة حرّة. الكتابة والتسجيلات تصل إليكم هنا للتصحيح.</Notice>
      <div className="chips" style={{ margin: '12px 0' }}>
        {classes.map((c) => <button key={c.id} type="button" className="mg-cat" aria-selected={classId === c.id} onClick={() => setClassId(c.id)}>{c.name}</button>)}
      </div>
      {classId == null ? <EmptyState icon={Trophy} title="اختر صفًّا" text="ستظهر الكتابات والتسجيلات بانتظار التصحيح، ولوحة الصفّ." />
        : !rows ? <LoadingState rows={4} /> : (
          <>
            <Tabs tabs={[{ id: 'inbox' as const, label: '📥 للتصحيح', count: pendW.length + pendA.length }, { id: 'levels' as const, label: '🏆 المستويات' }, { id: 'journey' as const, label: '📖 درجات الفهم' }, { id: 'wjourney' as const, label: '✍️ درجات التعبير' }, { id: 'board' as const, label: '📊 لوحة الصفّ' }, { id: 'skills' as const, label: '🎯 مهارات الفهم' }, { id: 'cfg' as const, label: '⚙️ إعدادات الصفّ' }]} value={tab} onChange={setTab} />
            <div style={{ marginTop: 14 }}>
              {tab === 'inbox' && (
                <div className="lsr-inbox">
                  <section className="mms-open">
                    <div className="mms-open-h"><b>🖋️ كتابات بانتظار التصحيح ({num(pendW.length)})</b><small>اضغط لتصحيحها بالمعيار، ويمكنك الاستعانة باقتراح الذكاء الاصطناعيّ ثمّ الاعتماد أو التعديل</small></div>
                    {!pendW.length ? <p className="muted">لا توجد كتابات جديدة 👌</p> : pendW.map((w) => (
                      <button type="button" key={w.id} className="lsr-row" onClick={() => setEw(w)}>
                        <b>{nameOf(w.student_id)}</b><span>{titleOf(w.prompt_id)}</span><small>{num(w.words)} كلمة · {formatLongDate(new Date(w.created_at))}</small><i>صحّح ←</i>
                      </button>
                    ))}
                  </section>
                  <section className="mms-open">
                    <div className="mms-open-h"><b>🎙️ قراءات جهريّة للاستماع ({num(pendA.length)})</b><small>{cfg.ai_aloud ? 'يصحّحها الذكاء الاصطناعيّ فورًا؛ تظهر هنا القراءات التي لم يُتح تصحيحها آليًّا، ومن تعثّر ٣ مرّات.' : 'استمع، واضغط على الكلمات التي أخطأ فيها؛ نحسب الطلاقة تلقائيًّا.'}</small></div>
                    {!pendA.length ? <p className="muted">لا توجد تسجيلات جديدة 👌</p> : pendA.map((a) => (
                      <button type="button" key={a.id} className="lsr-row" onClick={() => setEa(a)}>
                        <b>{nameOf(a.student_id)}</b><span>{SPEED.find((p) => p.id === a.passage_id)?.title}</span><small>{num(a.secs)} ث{a.status === 'retry' ? ` · ⚠️ تعثّر (المحاولة ${num(a.attempt)})` : ''} · {formatLongDate(new Date(a.created_at))}</small><i>استمع ←</i>
                      </button>
                    ))}
                  </section>
                  {(rows.a.some((a) => a.status === 'passed' || a.status === 'reviewed') || rows.w.some((w) => w.status !== 'new')) && (
                    <section className="mms-open">
                      <div className="mms-open-h"><b>🗂️ آخر ما صُحّح</b></div>
                      {[...rows.w.filter((w) => w.status !== 'new').slice(0, 8).map((w) => ({ t: w.created_at, n: <button type="button" key={'w' + w.id} className="lsr-row done" onClick={() => setEw(w)}><b>{nameOf(w.student_id)}</b><span>{titleOf(w.prompt_id)}</span><small>{w.status === 'redo' ? '✏️ مطلوب إعادة' : `✅ ${num(Number(w.mark ?? 0))}/١٠`}</small><i>فتح</i></button> })),
                        ...rows.a.filter((a) => a.status === 'passed' || a.status === 'reviewed').slice(0, 8).map((a) => ({ t: a.created_at, n: <button type="button" key={'a' + a.id} className="lsr-row done" onClick={() => setEa(a)}><b>{nameOf(a.student_id)}</b><span>🎙️ {SPEED.find((p) => p.id === a.passage_id)?.title}</span><small>{a.status === 'passed' ? '🤖' : '👩‍🏫'} {num(a.wcpm ?? 0)} ك/د · دقّة {num(a.acc ?? 0)}٪</small><i>فتح</i></button> }))]
                        .sort((x, y) => y.t.localeCompare(x.t)).slice(0, 10).map((x) => x.n)}
                    </section>
                  )}
                </div>
              )}
              {tab === 'levels' && <LevelsBoard rows={(rows?.p ?? []) as unknown as { student_id: number; journey?: Record<string, unknown> }[]} studs={studs.map((x) => ({ id: x.id, name: x.fullName }))} ws={(rows?.w ?? []) as unknown as { student_id: number; prompt_id: string; status: string; mark: number | null }[]} />}
              {tab === 'journey' && <JourneyBoard rows={(rows?.p ?? []) as unknown as { student_id: number; journey?: Record<string, unknown> }[]} studs={studs.map((x) => ({ id: x.id, name: x.fullName }))} />}
              {tab === 'wjourney' && <JourneyBoard skill="w" ws={(rows?.w ?? []) as unknown as { student_id: number; prompt_id: string; status: string; mark: number | null }[]} rows={(rows?.p ?? []) as unknown as { student_id: number; journey?: Record<string, unknown> }[]} studs={studs.map((x) => ({ id: x.id, name: x.fullName }))} />}
              {tab === 'board' && (
                <div className="lsr-table-wrap">
                  <table className="lsr-table">
                    <thead><tr><th>الطالب</th><th>الفهم</th><th>أضعف مهارة</th><th>السرعة الصامتة</th><th>الجهريّة</th><th>المفردات ⭐</th><th>الإملاء ⭐</th><th>طريق الكاتب</th><th>للتصحيح</th></tr></thead>
                    <tbody>{info.map((x) => {
                      const band = x.lastW ? speedBand(x.lastW, cfg.speed_target) : null
                      return (
                        <tr key={x.st.id}>
                          <td><b>{x.st.fullName}</b></td>
                          <td>{x.comp == null ? '—' : <span className={'lsr-pc ' + (x.comp >= 80 ? 'ok' : x.comp >= 60 ? 'mid' : 'low')}>{num(x.comp)}٪</span>}</td>
                          <td>{x.weak ? `${SKILL_LABEL[x.weak.k]} (${num(Math.round(x.weak.pc * 100))}٪)` : '—'}</td>
                          <td>{x.lastW ? <>{band?.icon} {num(x.lastW)} <small>(أفضل {num(x.p?.best_wpm ?? 0)})</small></> : '—'}</td>
                          <td>{x.al ? `${num(x.al.wcpm ?? 0)} ك/د · ${num(x.al.acc ?? 0)}٪` : '—'}</td>
                          <td>{num(x.vocab)}</td>
                          <td>{num(x.spell)}</td>
                          <td><span className="lsr-steps">{STEPS.map((s, k) => <i key={s.id} className={k < x.doneSteps ? 'on' : ''} />)}</span> {num(x.doneSteps)}/٩</td>
                          <td>{x.pend ? <b className="lsr-badge">{num(x.pend)}</b> : ''}</td>
                        </tr>
                      )
                    })}</tbody>
                  </table>
                  <p className="muted">هدف السرعة الحاليّ لهذا الصفّ: {num(cfg.speed_target)} كلمة في الدقيقة (يُغيَّر من الإعدادات). الجهريّة: الكلمات الصحيحة في الدقيقة ونسبة الدقّة.</p>
                </div>
              )}
              {tab === 'skills' && (
                <section className="mms-open">
                  <div className="mms-open-h"><b>🎯 مهارات الفهم في الصفّ</b><small>من كلّ أسئلة «فهم المقروء» التي حلّها الطلّاب</small></div>
                  {classSk.map((s) => (
                    <div key={s.k} className="lsr-sk">
                      <div className="lsr-sk-h"><b>{SKILL_LABEL[s.k]}</b><span className={'lsr-pc ' + (s.pc == null ? '' : s.pc >= 80 ? 'ok' : s.pc >= 60 ? 'mid' : 'low')}>{s.pc == null ? 'لا بيانات' : `${num(s.pc)}٪`}</span>
                        {s.pc != null && s.pc < 60 && <em>مشكلة جماعيّة</em>}</div>
                      {s.pc != null && <div className="bar"><i style={{ width: `${s.pc}%` }} /></div>}
                      {s.weakWho.length > 0 && <small>يحتاجون دعمًا: {s.weakWho.join('، ')}</small>}
                      {s.pc != null && s.pc < 75 && <small className="fix">💡 {SKILL_FIX[s.k]}</small>}
                    </div>
                  ))}
                </section>
              )}
              {tab === 'cfg' && (
                <div className="lsr-cfg">
                  <section className="mms-open">
                    <div className="mms-open-h"><b>💻 جهاز الصفّ</b><small>ينطبق على كلّ أنشطة طلّاب هذا الصفّ: الامتحانات والمهامّ، وسلّم القراءة والإملاء، ولغتي المتقدّمة</small></div>
                    <div className="lsr-seg">
                      <button type="button" aria-pressed={cfg.device === 'tablet'} onClick={() => setCfg({ ...cfg, device: 'tablet' })}>📱 آيباد<small>أزرار كبيرة ولوحة حروف خاصّة</small></button>
                      <button type="button" aria-pressed={cfg.device === 'laptop'} onClick={() => setCfg({ ...cfg, device: 'laptop' })}>💻 لاب توب<small>كتابة بالكيبورد، اختيار بالأرقام، والنصّ بجانب الأسئلة</small></button>
                    </div>
                  </section>
                  <section className="mms-open">
                    <div className="mms-open-h"><b>📚 مستوى المحتوى</b><small>افتراضيًّا حسب اسم الصفّ ({gradeOf(cname) ? GRADE_LABEL[gradeOf(cname) as Grade] : 'الكلّ'}). يمكنكم إضافة مستوى أدنى للمتعثّرين أو أعلى للمتميّزين.</small></div>
                    <div className="lsr-checks">{([5, 6, 7] as Grade[]).map((g) => (
                      <label key={g}><input type="checkbox" checked={grades.includes(g)} onChange={(e) => { const s = new Set(grades); if (e.target.checked) s.add(g); else s.delete(g); setCfg({ ...cfg, grades: [...s].sort() }) }} /> الصفّ {GRADE_LABEL[g]}</label>
                    ))}</div>
                  </section>
                  <section className="mms-open">
                    <div className="mms-open-h"><b>🧩 المسارات الظاهرة للطلّاب</b></div>
                    <div className="lsr-checks">{TRACKS.map((t) => (
                      <label key={t.k}><input type="checkbox" checked={cfg.tracks.includes(t.k)} onChange={(e) => setCfg({ ...cfg, tracks: e.target.checked ? [...cfg.tracks, t.k] : cfg.tracks.filter((x) => x !== t.k) })} /> {t.l}</label>
                    ))}</div>
                  </section>
                  <section className="mms-open">
                    <div className="mms-open-h"><b>⏱️ هدف سرعة القراءة الصامتة</b><small>كلمة في الدقيقة. اقتراح: الخامس ٩٠–١١٠، السادس ١٠٠–١٢٠، السابع ١١٠–١٣٠</small></div>
                    <input className="lsr-num" type="number" min={40} max={250} step={5} value={cfg.speed_target} onChange={(e) => setCfg({ ...cfg, speed_target: Math.min(250, Math.max(40, Number(e.target.value) || 100)) })} />
                  </section>
                  <section className="mms-open">
                    <div className="mms-open-h"><b>⏱️ التحكّم بالوقت</b><small>صفر أو فارغ = بلا حدّ. العدّاد يظهر للطالب، وعند انتهائه يُسلَّم النشاط تلقائيًّا.</small></div>
                    <div className="lsr-time">
                      <b>🏆 اختبارات الإتقان في المستويات (دقائق للاختبار كاملًا)</b>
                      <small className="muted" style={{ gridColumn: '1 / -1' }}>التدريبات بلا عدّاد حتّى يتعلّم الطالب ويرجع إلى النصّ. عند انتهاء وقت الاختبار يُسلَّم تلقائيًّا. القيم المعروضة هي المقترحة، وصفر = بلا حدّ.</small>
                      {LT_ROWS.map(([k, label]) => <NumIn key={k} label={label} v={cfg.timing.lt?.[k] ?? LT_DEF[k]} on={(n) => setT({ lt: { ...LT_DEF, ...cfg.timing.lt, [k]: n } })} />)}
                      <b>وقت كلّ نشاط (التدريبات الإضافيّة)</b>
                      <NumIn label="📖 نصّ الفهم (دقائق)" v={cfg.timing.read} on={(n) => setT({ read: n })} />
                      <NumIn label="✍️ الكتابة (دقائق)" v={cfg.timing.write} on={(n) => setT({ write: n })} />
                      <NumIn label="🤫 القراءة الصامتة (ثوانٍ)" v={cfg.timing.silent} on={(n) => setT({ silent: n })} />
                      <NumIn label="🎙️ القراءة الجهريّة (ثوانٍ)" v={cfg.timing.aloud} on={(n) => setT({ aloud: n })} />
                      <b>ثوانٍ لكلّ سؤال (التدريبات الإضافيّة)</b>
                      <NumIn label="✍️ الإملاء" v={cfg.timing.q?.spell} on={(n) => setT({ q: { ...cfg.timing.q, spell: n } })} />
                      <NumIn label="📚 المفردات وتدريبات الكتابة" v={cfg.timing.q?.ex} on={(n) => setT({ q: { ...cfg.timing.q, ex: n } })} />
                      <NumIn label="📖 أسئلة الفهم" v={cfg.timing.q?.read} on={(n) => setT({ q: { ...cfg.timing.q, read: n } })} />
                      <b>الحدّ اليوميّ</b>
                      <NumIn label="دقائق التدريب لكلّ طالب يوميًّا" v={cfg.timing.daily} on={(n) => setT({ daily: n })} />
                      <b>أوقات الفتح (بتوقيت فلسطين)</b>
                      <label className="lsr-toggle"><input type="checkbox" checked={!!cfg.timing.open} onChange={(e) => setT({ open: e.target.checked ? { days: [0, 1, 2, 3, 4], from: '08:00', to: '14:00' } : null })} /> الأنشطة مفتوحة في أوقات محدّدة فقط</label>
                      {cfg.timing.open && (
                        <div className="lsr-open">
                          <div className="lsr-checks">{DAYS.map((dn, k) => <label key={k}><input type="checkbox" checked={cfg.timing.open!.days.includes(k)} onChange={(e) => setT({ open: { ...cfg.timing.open!, days: e.target.checked ? [...cfg.timing.open!.days, k].sort() : cfg.timing.open!.days.filter((x) => x !== k) } })} /> {dn}</label>)}</div>
                          <label>من <input type="time" value={cfg.timing.open.from} onChange={(e) => setT({ open: { ...cfg.timing.open!, from: e.target.value } })} /></label>
                          <label>إلى <input type="time" value={cfg.timing.open.to} onChange={(e) => setT({ open: { ...cfg.timing.open!, to: e.target.value } })} /></label>
                        </div>
                      )}
                    </div>
                  </section>
                  <section className="mms-open">
                    <div className="mms-open-h"><b>👁️ ما يظهر للطالب</b><small>عند الإخفاء يرى الطالب «اجتزت / تدرّب أكثر» فقط ليعرف هل ينتقل، والتفاصيل عندكم.</small></div>
                    <div className="lsr-checks col">
                      <label><input type="checkbox" checked={cfg.reveal.instant !== false} onChange={(e) => setCfg({ ...cfg, reveal: { ...cfg.reveal, instant: e.target.checked } })} /> الصحّ والخطأ والإجابة الصحيحة بعد كلّ سؤال</label>
                      <label><input type="checkbox" checked={cfg.reveal.score !== false} onChange={(e) => setCfg({ ...cfg, reveal: { ...cfg.reveal, score: e.target.checked } })} /> العلامة والنجوم والسرعة في آخر الجولة</label>
                      <label><input type="checkbox" checked={cfg.reveal.marks !== false} onChange={(e) => setCfg({ ...cfg, reveal: { ...cfg.reveal, marks: e.target.checked } })} /> علامات الكتابة ومعيار التصحيح</label>
                    </div>
                  </section>
                  <section className="mms-open">
                    <div className="mms-open-h"><b>🤖 تصحيح القراءة الجهريّة بالذكاء الاصطناعيّ</b><small>يستمع إلى قراءة الطالب ويقارنها بالنصّ كلمة كلمة؛ إن زادت الأخطاء على ٤٪ يرفضها ويُظهر له أخطاءه ليعيد القراءة ضمن وقت محاولته الأولى.</small></div>
                    <label className="lsr-toggle"><input type="checkbox" checked={cfg.ai_aloud} onChange={(e) => setCfg({ ...cfg, ai_aloud: e.target.checked })} /> تفعيل التصحيح الآليّ لهذا الصفّ</label>
                    <p className="muted">🔒 يُرسَل صوت الطالب ونصّ القراءة فقط إلى Gemini دون اسمه. يُفضَّل تفعيله بعد تفعيل الدفع في Google AI Studio، لأنّ الخطّة المجانيّة قد تستعمل البيانات لتحسين خدماتها. التسجيلات تُحذف تلقائيًّا بعد ٦٠ يومًا.</p>
                  </section>
                  <button type="button" className="btn btn-primary" disabled={!dirty} onClick={save}>حفظ الإعدادات</button>
                </div>
              )}
            </div>
          </>
        )}
      {ew && <WritingDialog w={ew} name={nameOf(ew.student_id)} grade={grades[grades.length - 1]} onClose={(ch) => { setEw(null); if (ch) setVer((v) => v + 1) }} toast={toast} />}
      {ea && <AloudDialog a={ea} name={nameOf(ea.student_id)} onClose={(ch) => { setEa(null); if (ch) setVer((v) => v + 1) }} toast={toast} />}
    </>
  )
}

type Toast = ReturnType<typeof useToast>
function WritingDialog({ w, name, grade, onClose, toast }: { w: W; name: string; grade: Grade; onClose: (changed: boolean) => void; toast: Toast }) {
  const step = STEPS.find((s) => s.id === w.prompt_id) ?? LTASKS.find((t) => t.id === w.prompt_id), pr = PROMPTS.find((p) => p.id === w.prompt_id)
  const [sc, setSc] = useState<Record<string, number>>(() => ({ content: 0, org: 0, lang: 0, mech: 0, ...(w.scores ?? {}) }))
  const [fb, setFb] = useState(w.feedback ?? '')
  const [ai, setAi] = useState<Record<string, unknown> | null>(w.ai)
  const [busy, setBusy] = useState(false)
  const total = RUBRIC.reduce((a, r) => a + Number(sc[r.k] ?? 0), 0)
  const suggest = async () => {
    if (!supabase) return
    setBusy(true)
    try {
      const { data, error } = await supabase.functions.invoke('exam-ai', { body: { action: 'essay', grade: GRADE_LABEL[grade], task: step ? `${step.task.title}: ${step.task.task}` : `${pr?.title}: ${pr?.task}`, goal: step?.goal ?? pr?.kind ?? '', blocks: step?.task.blocks.map((b) => b.label).join('، ') ?? '', text: step ? step.task.blocks.map((b, k) => `[${b.label}] ${w.blocks[k] ?? ''}`).join('\n') : w.body } })
      if (error) { let m = 'تعذّر الاتصال.'; try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) m = j.error } catch { /* */ } throw new Error(m) }
      if (data?.error) throw new Error(data.error)
      setAi(data)
      const s = data.scores ?? {}; setSc({ content: Number(s.content ?? 0), org: Number(s.org ?? 0), lang: Number(s.lang ?? 0), mech: Number(s.mech ?? 0) })
      const errs = (data.errors ?? []) as { wrong: string; right: string }[]
      setFb([data.feedback, errs.length ? `تصحيحات: ${errs.slice(0, 8).map((e) => `«${e.wrong}» ← «${e.right}»`).join('، ')}` : ''].filter(Boolean).join('\n'))
    } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  const save = async (status: 'reviewed' | 'redo') => {
    if (!supabase) return
    setBusy(true)
    const { data: u } = await supabase.auth.getUser()
    const { error } = await supabase.from('lit_writing').update({ status, scores: sc, mark: total, feedback: fb.trim() || null, ai, reviewed_at: new Date().toISOString(), reviewed_by: u.user?.id ?? null }).eq('id', w.id)
    setBusy(false)
    if (error) toast.fail(new Error(/row-level/i.test(error.message) ? 'التصحيح للإدارة ولمعلّمي هذا الصفّ فقط.' : error.message))
    else { toast.ok(status === 'redo' ? 'طُلبت إعادة الكتابة من الطالب' : 'اعتُمد التصحيح ووصل للطالب'); onClose(true) }
  }
  const strengths = (ai?.strengths as string[] | undefined) ?? [], improve = (ai?.improve as string[] | undefined) ?? []
  return (
    <Dialog open title={`${name} · ${titleOf(w.prompt_id)}`} onClose={() => onClose(false)}
      footer={<><button type="button" className="btn" disabled={busy} onClick={() => save('redo')}>✏️ اطلب إعادة الكتابة</button><button type="button" className="btn btn-primary" disabled={busy} onClick={() => save('reviewed')}>اعتماد ({num(total)}/١٠){total >= MASTER_MARK ? ' 🏅 أتقن' : ''}</button></>}>
      <div className="lsr-w">
        {step && <p className={'lsr-master' + (total >= MASTER_MARK ? ' ok' : '')}>🎯 الإتقان {num(MASTER_MARK)} من ١٠ فأكثر: {total >= MASTER_MARK ? 'تنفتح له الخطوة التالية عند الاعتماد.' : 'أقلّ من ذلك يُطلب منه إعادة الكتابة ولا تنفتح الخطوة التالية.'}</p>}
        <p className="muted">{step ? step.task.task : pr?.task} · {num(w.words)} كلمة</p>
        <div className="lsr-wtext">{step ? step.task.blocks.map((b, k) => <p key={k}><b>{b.label}:</b> {w.blocks[k] || <em>—</em>}</p>) : w.body.split('\n').map((x, k) => <p key={k}>{x}</p>)}</div>
        <button type="button" className="btn" disabled={busy} onClick={suggest}>🤖 {busy ? '…' : 'اقتراح تصحيح بالذكاء الاصطناعيّ'}</button>
        {(strengths.length > 0 || improve.length > 0) && (
          <div className="lsr-ai">{strengths.map((x) => <span key={x} className="ok">👍 {x}</span>)}{improve.map((x) => <span key={x}>🔧 {x}</span>)}</div>
        )}
        <div className="lsr-rub">{RUBRIC.map((r) => (
          <label key={r.k}><span>{r.label}</span>
            <select value={sc[r.k] ?? 0} onChange={(e) => setSc({ ...sc, [r.k]: Number(e.target.value) })}>
              {Array.from({ length: r.max * 2 + 1 }, (_, k) => k / 2).map((v) => <option key={v} value={v}>{num(v)} / {num(r.max)}</option>)}
            </select></label>
        ))}</div>
        <label className="lsr-fb">ملاحظتك للطالب<textarea rows={4} value={fb} onChange={(e) => setFb(e.target.value)} placeholder="ابدأ بما أحسن فيه، ثمّ أهمّ ما يحسّنه…" /></label>
      </div>
    </Dialog>
  )
}

function AloudDialog({ a, name, onClose, toast }: { a: A; name: string; onClose: (changed: boolean) => void; toast: Toast }) {
  const P = SPEED.find((p) => p.id === a.passage_id)
  const words = useMemo(() => pwords(P?.text ?? ''), [P])
  const [url, setUrl] = useState<string | null>(null)
  const [errs, setErrs] = useState<Set<number>>(() => new Set(a.errors ?? []))
  const [note, setNote] = useState(a.note ?? a.ai?.note ?? '')
  const [busy, setBusy] = useState(false)
  useEffect(() => { if (a.path && supabase) supabase.storage.from('lit-audio').createSignedUrl(a.path, 3600).then(({ data }) => setUrl(data?.signedUrl ?? null)) }, [a.path])
  const wcpm = Math.round((words.length - errs.size) / (a.secs / 60)), acc = words.length ? Math.round(((words.length - errs.size) / words.length) * 100) : 0
  const aiBy = new Map((a.ai?.errors ?? []).map((e) => [e.i, e]))
  const save = async () => {
    if (!supabase) return
    setBusy(true)
    const { data: u } = await supabase.auth.getUser()
    const { error } = await supabase.from('lit_aloud').update({ status: 'reviewed', errors: [...errs].sort((x, y) => x - y), wcpm, acc, note: note.trim() || null, reviewed_at: new Date().toISOString(), reviewed_by: u.user?.id ?? null }).eq('id', a.id)
    setBusy(false)
    if (error) toast.fail(new Error(/row-level/i.test(error.message) ? 'للإدارة ولمعلّمي هذا الصفّ فقط.' : error.message))
    else { toast.ok('حُفظ تقييم القراءة'); onClose(true) }
  }
  return (
    <Dialog open title={`🎙️ ${name} · ${P?.title ?? ''}`} onClose={() => onClose(false)}
      footer={<button type="button" className="btn btn-primary" disabled={busy} onClick={save}>حفظ التقييم</button>}>
      <div className="lsr-w">
        {a.path ? (url ? <audio controls src={url} style={{ width: '100%' }} /> : <p className="muted">…</p>) : <p className="muted">حُذف التسجيل (أقدم من ٦٠ يومًا).</p>}
        <p className="muted">اضغط على كلّ كلمة أخطأ فيها الطالب (حذفها أو أبدلها أو نطقها خطأً).{a.ai?.errors?.length ? ' الكلمات المعلَّمة مسبقًا اقترحها الذكاء الاصطناعيّ.' : ''}</p>
        <div className="lsr-words">{words.map((w, i) => (
          <button type="button" key={i} className={errs.has(i) ? 'bad' : ''} title={aiBy.get(i)?.said ? `قال: ${aiBy.get(i)!.said}` : undefined} onClick={() => setErrs((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n })}>{w}</button>
        ))}</div>
        <div className="lsr-stats"><span>⏱ {num(a.secs)} ث</span><span>❌ {num(errs.size)} أخطاء</span><span>🎯 دقّة {num(acc)}٪</span><span>🗣️ {num(wcpm)} كلمة صحيحة/د</span>{a.ai?.fluency && <span>الطلاقة: {a.ai.fluency}</span>}</div>
        <label className="lsr-fb">ملاحظتك للطالب<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="مثال: قراءتك واضحة، انتبه للتوقّف عند الفاصلة…" /></label>
      </div>
    </Dialog>
  )
}
void READ; void SPELL; void XSETS

const LT_DEF: Record<string, number> = { c: 20, v: 10, g: 10, f: 10, e: 10, w: 15, ew: 20 }
const LT_ROWS: [string, string][] = [['c', '📖 فهم المقروء'], ['v', '📚 الثروة اللغويّة'], ['g', '📐 القواعد'], ['f', '🗣️ الفصحى'], ['e', '🔤 الإملاء'], ['w', '✍️ ورشة الكتابة'], ['ew', '🔤 ثوانٍ لكلّ كلمة في اختبار الإملاء']]
function NumIn({ label, v, on }: { label: string; v?: number; on: (n: number) => void }) {
  return <label className="lsr-numin"><span>{label}</span><input type="number" min={0} max={999} value={v ?? 0} onChange={(e) => on(Math.max(0, Math.min(999, Number(e.target.value) || 0)))} /></label>
}
