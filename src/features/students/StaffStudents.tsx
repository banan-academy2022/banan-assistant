/**
 * «بنان للطلاب» من جهة الطاقم:
 * - SendToStudents: إرسال مادة (كويز/لعبة/امتحان/ورقة عمل) لصف أو لطلاب محددين، مباشرة في الحصة أو مهمة بوقت.
 * - AssignmentsPage: المهام المرسلة ونتائجها (تتحدث تلقائيًا أثناء الحصة).
 * - AccountsPage: حسابات الطلاب (للإدارة والمساعد الأكاديمي).
 */
import { CheckCircle2, Circle, Clock, KeyRound, Printer, Radio, RefreshCw, Send, Timer, Trash2, UserPlus, Users, XCircle, Eye, EyeOff } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { Checkbox, ConfirmDialog, Dialog, EmptyState, ErrorMessage, LoadingState, Notice, Panel, Row, SelectField, StatusBadge, Tabs } from '../../components/ui'
import { loadAcademic, nameOf, useLoader, useToast } from '../../pages/admin/shared'
import type { AcademicData } from '../../pages/admin/shared'
import { num } from '../../lib/dates'
import { accountsApi, assignApi } from './api'
import type { Account, Assignment, Credential, Mode, Submission } from './api'
import { grade, qLabels, settle, toQuestions } from './grade'
import type { Mark } from './grade'
import { QuestionsManager } from '../materials/MaterialsPage'
import { materialsApi } from '../materials/api'
import type { Material } from '../materials/api'
import { ClassWeak, SkillMatrix, StudentProfile } from './SkillsReport'
import { ExamAnalysis } from './ExamAnalysis'
import { aggregate, pctOf, splitSkill } from './skills'
import './students.css'

const STUDENT_SITE = 'https://students.banan-academy.com'
const fmt = (s: string | null) => (s ? new Date(s).toLocaleString('ar-EG', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—')
const localInput = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
export const SENDABLE = new Set(['quiz', 'exam', 'worksheet', 'game'])
/** نشاط HTML رفعته المعلمة (مادة نوعها aid وصيغتها html) */
export const isHtmlAct = (c: Record<string, unknown>) => c.format === 'html'

/* ================= إرسال مادة للطلاب ================= */
export function SendToStudents({ material, onClose }: { material: { id: number; title: string; kind: string; classId: number | null; subjectId: number; content: Record<string, unknown> }; onClose: () => void }) {
  const toast = useToast()
  const { data: d } = useLoader(loadAcademic)
  const { data: accs } = useLoader(() => accountsApi.list())
  const [mode, setMode] = useState<Mode>(material.kind === 'game' || material.kind === 'quiz' ? 'live' : 'task')
  const [classId, setClassId] = useState<number | null>(material.classId)
  const [who, setWho] = useState<'all' | 'some'>('all')
  const [picked, setPicked] = useState<number[]>([])
  // مدة الامتحان: من المكتوب بالامتحان إن وُجد (مثل «٤٥ دقيقة»)
  const durMin = Number(String(material.content.duration ?? '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d+/)?.[0] ?? 0)
  const needLimit = material.kind === 'exam' || material.kind === 'quiz'
  const [minutes, setMinutes] = useState(String(durMin || 15))
  const [opens, setOpens] = useState(localInput(new Date()))
  const [closes, setCloses] = useState(localInput(new Date(Date.now() + 2 * 86400000)))
  const [show, setShow] = useState(true)
  const [limit, setLimit] = useState(durMin ? String(durMin) : material.content.format === 'reading' ? '15' : '')
  const [busy, setBusy] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  // تُحتسب علامة بدفتر العلامات (نظام بنان) ولا مهارات بس
  const hasShort = useMemo(() => toQuestions(material.content).some((q) => q.type === 'short'), [material.content])
  const [shortMode, setShortMode] = useState<'device' | 'paper'>('device')
  const htmlAct = isHtmlAct(material.content)
  const [counts, setCounts] = useState(!htmlAct && (material.kind === 'exam' || material.kind === 'worksheet'))
  const [markKind, setMarkKind] = useState(material.kind === 'worksheet' ? 'worksheet' : material.kind === 'quiz' ? 'quiz' : 'daily')
  const nQ = useMemo(() => toQuestions(material.content).length, [material.content])
  // اختيار الطلاب حسب المهارات: من نتائجهم السابقة في هذا الصف
  const [classAgg, setClassAgg] = useState<ReturnType<typeof aggregate> | null>(null)
  useEffect(() => {
    setClassAgg(null)
    if (!classId || who !== 'some') return
    assignApi.forClass(classId).then((rows) => setClassAgg(aggregate(rows.map((x) => ({ qs: toQuestions(x.content), subs: x.subs }))))).catch(() => setClassAgg(aggregate([])))
  }, [classId, who])
  const matSkills = useMemo(() => [...new Set(toQuestions(material.content).map((q) => q.skill).filter(Boolean) as string[])], [material.content])
  const weakIn = (keys: string[]) => {
    if (!classAgg) return []
    return students.filter((st) => {
      const m = classAgg.per.get(st.id)
      const vals = keys.map((k) => pctOf(m?.get(k))).filter((x): x is number => x != null)
      return vals.length > 0 && vals.reduce((a, b) => a + b, 0) / vals.length < 60
    }).map((st) => st.id)
  }
  const students = (d?.students ?? []).filter((s) => s.status === 'active' && s.classId === classId)
  const withAcc = new Set((accs ?? []).map((a) => a.studentId))
  const targets = who === 'all' ? students.map((s) => s.id) : picked
  const noAcc = targets.filter((id) => !withAcc.has(id)).length

  const send = async () => {
    if (!targets.length) return
    setBusy(true)
    try {
      const now = new Date()
      const opensAt = mode === 'live' ? now.toISOString() : new Date(opens).toISOString()
      const closesAt = mode === 'live' ? new Date(now.getTime() + (Number(minutes) || 15) * 60000).toISOString() : new Date(closes).toISOString()
      await assignApi.create({ materialId: material.id, title: material.title, mode, classId, subjectId: material.subjectId, studentIds: targets, opensAt, closesAt, showResults: show, timeLimit: mode === 'task' && Number(limit) > 0 ? Math.min(300, Math.round(Number(limit))) : null, counts: counts && !!material.subjectId && !!classId, markKind, shortMode })
      toast.ok(mode === 'live' ? 'بدأ النشاط — يظهر الآن على أجهزة الطلاب' : 'أُرسلت المهمة للطلاب')
      setTimeout(onClose, 900)
    } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }

  return (
    <Dialog open title="أرسل للطلاب" onClose={onClose}>
      {!d ? <LoadingState rows={3} /> : (
        <div className="ss-form">
          {htmlAct ? <small className="muted">✨ نشاط تفاعلي: يفتحه الطالب على جهازه، ويضغط «انتهيت» عند إنهائه. لا علامة له.</small> : nQ === 0 ? <Notice tone="warn">هذه المادة لا تحتوي أسئلة يحلّها الطالب على الجهاز.</Notice> : <small className="muted">{num(nQ)} سؤالًا تُصحَّح تلقائيًا.</small>}
          <div>
            <b>طريقة الحل</b>
            <div className="ss-modes">
              <button type="button" className="mg-pick" aria-pressed={mode === 'live'} onClick={() => setMode('live')}><Radio size={22} /><b>الآن في الحصة</b><small>كل طالب على جهازه، والنتائج تظهر لك مباشرة</small></button>
              <button type="button" className="mg-pick" aria-pressed={mode === 'task'} onClick={() => setMode('task')}><Timer size={22} /><b>مهمة بوقت محدد</b><small>تُفتح وتُغلق في موعد تحدده</small></button>
            </div>
          </div>
          <SelectField id="ss-class" label="الصف" value={classId ?? ''} onChange={(e) => { setClassId(Number(e.target.value) || null); setPicked([]) }}
            options={d.classes.filter((c) => c.status === 'active').map((c) => ({ value: String(c.id), label: c.name }))} placeholder="اختر الصف" />
          {classId && (
            <div>
              <Tabs tabs={[{ id: 'all', label: `كل الصف (${num(students.length)})` }, { id: 'some', label: 'طلاب محددون' }]} value={who} onChange={setWho} />
              {who === 'some' && classAgg && classAgg.skills.length > 0 && (
                <div className="ss-byskill">
                  <small className="muted">اختر حسب نقاط الضعف (أقل من ٦٠٪ في نتائجهم السابقة):</small>
                  <div className="chips">
                    {matSkills.some((k) => classAgg.skills.includes(k)) && (
                      <button type="button" className="mg-pick mg-chip" onClick={() => setPicked(weakIn(matSkills))}>الضعاف في مهارات هذه المادة ({num(weakIn(matSkills).length)})</button>
                    )}
                    {classAgg.skills.map((k) => ({ k, n: weakIn([k]).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 12).map(({ k, n }) => (
                      <button key={k} type="button" className="mg-pick mg-chip" onClick={() => setPicked(weakIn([k]))}>{splitSkill(k).skill} ({num(n)})</button>
                    ))}
                  </div>
                </div>
              )}
              {who === 'some' && (
                <div className="ss-pick">
                  {students.map((s) => (
                    <Checkbox key={s.id} checked={picked.includes(s.id)} onChange={(v) => setPicked((p) => (v ? [...p, s.id] : p.filter((x) => x !== s.id)))}
                      label={s.fullName} sub={withAcc.has(s.id) ? undefined : 'لا يوجد حساب'} />
                  ))}
                </div>
              )}
            </div>
          )}
          {mode === 'live' ? (
            <div className="field" style={{ maxWidth: 200 }}><label htmlFor="ss-min">مدة النشاط (دقائق)</label>
              <input id="ss-min" className="input" type="number" min={2} max={120} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></div>
          ) : (
            <div className="mg-range">
              <div className="field" style={{ width: 220 }}><label htmlFor="ss-o">يُفتح</label><input id="ss-o" className="input" type="datetime-local" value={opens} onChange={(e) => setOpens(e.target.value)} /></div>
              <div className="field" style={{ width: 220 }}><label htmlFor="ss-c">يُغلق</label><input id="ss-c" className="input" type="datetime-local" value={closes} onChange={(e) => setCloses(e.target.value)} /></div>
              <div className={`field ss-dur${needLimit && !(Number(limit) > 0) ? ' need' : ''}`} style={{ width: 260 }}><label htmlFor="ss-l">{needLimit ? 'مدة الامتحان (دقائق) *' : 'مدة الحل لكل طالب (دقائق)'}</label>
                <input id="ss-l" className="input" type="number" min={1} max={300} inputMode="numeric" placeholder={needLimit ? 'يجب أن تحدّديها' : 'بدون حد'} value={limit} onChange={(e) => setLimit(e.target.value)} />
                <div className="chips">{[10, 15, 20, 30, 40, 45, 60].map((m) => <button key={m} type="button" className="mg-pick mg-chip" aria-pressed={Number(limit) === m} onClick={() => setLimit(String(m))}>{m}</button>)}</div>
                <small className="muted">{needLimit ? 'يبدأ العدّاد لحظة فتح الطالب الامتحان، وعند انتهاء الوقت يُغلق وتُرسَل إجاباته تلقائيًا.' : 'اختياري: يبدأ العدّاد من لحظة فتح الطالب المهمة.'}</small></div>
            </div>
          )}
          {hasShort && (
            <div className="ss-counts">
              <b>الأسئلة المفتوحة (الإنشائية)</b>
              <div className="ss-modes">
                <button type="button" className="mg-pick" aria-pressed={shortMode === 'device'} onClick={() => setShortMode('device')}><b>💻 يكتبها على الجهاز</b><small>يصحّحها الذكاء الاصطناعي، وأنتِ تراجعين وتعدّلين</small></button>
                <button type="button" className="mg-pick" aria-pressed={shortMode === 'paper'} onClick={() => setShortMode('paper')}><b>✍️ يحلّها على ورقة</b><small>يظهر السؤال على الجهاز، ويكون الحل على الورقة، وأنتِ تضعين العلامة</small></button>
              </div>
            </div>
          )}
          {!htmlAct && <div className="ss-counts">
            <b>العلامة</b>
            <div className="ss-modes">
              <button type="button" className="mg-pick" aria-pressed={counts} onClick={() => setCounts(true)}><b>تُحتسب علامة</b><small>تُضاف تلقائيًا مسودّةً في دفتر العلامات، فتراجعينها وترسلينها</small></button>
              <button type="button" className="mg-pick" aria-pressed={!counts} onClick={() => setCounts(false)}><b>مهارات فقط</b><small>للمتابعة والتدريب، ولا تدخل في العلامات</small></button>
            </div>
            {counts && (
              <div className="chips">
                {[['daily', 'امتحان يومي'], ['worksheet', 'ورقة عمل'], ['quiz', 'كويز'], ['dictation', 'إملاء'], ['recitation', 'تسميع'], ['midterm', 'امتحان الشهرين'], ['final', 'الامتحان النهائي']].map(([k, l]) => (
                  <button key={k} type="button" className="mg-pick mg-chip" aria-pressed={markKind === k} onClick={() => setMarkKind(k)}>{l}</button>
                ))}
              </div>
            )}
          </div>}
          <div className="ss-review">
            <Checkbox checked={reviewed} onChange={setReviewed} label={htmlAct ? 'جرّبتُ النشاط وهو يعمل جيدًا' : 'راجعتُ الأسئلة والإجابات الصحيحة، وهي سليمة'} />
            <small className="muted">المواد يكتبها الذكاء الاصطناعي وقد تحتوي أخطاء؛ افتح المادة وراجعها قبل إرسالها للطلاب.</small>
          </div>
          {!htmlAct && <Checkbox checked={show} onChange={setShow} label="يرى الطالب علامته بعد التسليم (يمكنك تغييرها لاحقًا من صفحة النتائج)" />}
          {noAcc > 0 && <Notice tone="warn">{num(noAcc)} من الطلاب المختارين ليس لهم حساب بعد — أنشئ حساباتهم من «حسابات الطلاب».</Notice>}
          <button type="button" className="btn btn-primary" disabled={busy || !targets.length || (nQ === 0 && !htmlAct) || !reviewed || (mode === 'task' && needLimit && !(Number(limit) > 0)) || (mode === 'live' && !(Number(minutes) > 0))} onClick={send}>
            <Send size={18} /> {busy ? 'جارٍ الإرسال…' : mode === 'live' ? 'ابدأ الآن' : 'أرسل المهمة'}
          </button>
        </div>
      )}
      {toast.node}
    </Dialog>
  )
}

/* ================= المهام والنتائج ================= */
function stateOf(a: Assignment) {
  const now = Date.now()
  if (a.status === 'closed' || (a.closesAt && Date.parse(a.closesAt) < now)) return { id: 'closed', label: 'مغلقة', tone: 'neutral' as const }
  if (Date.parse(a.opensAt) > now) return { id: 'upcoming', label: 'لم تبدأ', tone: 'warn' as const }
  return { id: 'open', label: a.mode === 'live' ? 'جارية الآن' : 'مفتوحة', tone: 'ok' as const }
}

export function AssignmentsPage() {
  const { user } = useAuth()
  const { data: d } = useLoader(loadAcademic)
  const { data: list, error, reload } = useLoader(() => assignApi.list())
  const [open, setOpen] = useState<Assignment | null>(null)
  const [mine, setMine] = useState<'mine' | 'all'>('mine')
  const [del, setDel] = useState<Assignment | null>(null)
  const toast = useToast()
  const manager = user?.role === 'admin' || user?.role === 'assistant'
  if (error) return <ErrorMessage message={error} onRetry={reload} />
  if (!list || !d) return <LoadingState rows={4} />
  const rows = list.filter((a) => mine === 'all' || a.createdBy === user?.id)
  if (open) return <Results a={open} d={d} onBack={() => { setOpen(null); reload() }} />
  return (
    <>
      <Notice tone="info" icon={Users}>رابط الطلاب: <b dir="ltr">{STUDENT_SITE}</b> — يدخل كل طالب باسم المستخدم وكلمة السر.</Notice>
      <div style={{ margin: '12px 0' }}><Tabs tabs={[{ id: 'mine', label: 'مهامي' }, { id: 'all', label: 'كل المهام' }]} value={mine} onChange={setMine} /></div>
      {!rows.length ? <EmptyState icon={Send} title="لا توجد مهام بعد" text="افتح أي كويز أو لعبة أو امتحان من «أنشئ» واضغط «أرسل للطلاب»." /> : (
        <Panel title="المهام المرسلة">
          {rows.map((a) => {
            const st = stateOf(a)
            return (
              <Row key={a.id} title={a.title} onClick={() => setOpen(a)}
                sub={`${d.classes.find((c) => c.id === a.classId)?.name ?? '—'} · ${a.mode === 'live' ? 'في الحصة' : 'مهمة'} · ${fmt(a.createdAt)}${mine === 'all' ? ` · ${nameOf(d.staff, a.createdBy)}` : ''}`}
                trailing={<>
                  <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
                  {(a.createdBy === user?.id || manager) && (
                    <span role="button" tabIndex={0} aria-label="حذف المهمة" title="حذف المهمة" className="icon-btn" onClick={(e) => { e.stopPropagation(); setDel(a) }}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); setDel(a) } }}><Trash2 size={17} /></span>
                  )}
                </>} />
            )
          })}
        </Panel>
      )}
      <ConfirmDialog open={!!del} title="حذف المهمة" danger confirmLabel="حذف" message={`ستختفي «${del?.title ?? ''}» من أجهزة الطلاب فورًا، وتُحذف كل تسليماتهم وعلاماتهم فيها نهائيًا. الامتحان نفسه يبقى محفوظًا في المواد.`}
        onClose={() => setDel(null)} onConfirm={async () => { if (!del) return; try { await assignApi.remove(del.id); toast.ok('حُذفت المهمة'); reload() } catch (e) { toast.fail(e) } setDel(null) }} />
      {toast.node}
    </>
  )
}

function Results({ a, d, onBack }: { a: Assignment; d: AcademicData; onBack: () => void }) {
  const toast = useToast()
  const { user } = useAuth()
  const [subs, setSubs] = useState<Submission[] | null>(null)
  const [targets, setTargets] = useState<number[]>([])
  const [content, setContent] = useState<Record<string, unknown> | null>(null)
  const [cur, setCur] = useState(a)
  const [del, setDel] = useState(false)
  const [timeDlg, setTimeDlg] = useState(false)
  const [qmMat, setQmMat] = useState<Material | null>(null)
  const [view, setView] = useState<'students' | 'questions' | 'skills' | 'analysis'>('students')
  const [prof, setProf] = useState<number | null>(null)
  const [focus, setFocus] = useState<number | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const aiTried = useRef(false)
  const st = stateOf(cur)
  const canEdit = cur.createdBy === user?.id || user?.role === 'admin' || user?.role === 'assistant'
  const isMgr = user?.role === 'admin' || user?.role === 'assistant'
  const load = async () => { try { setSubs(await assignApi.submissions(a.id)) } catch (e) { toast.fail(e) } }
  useEffect(() => {
    assignApi.targets(a.id).then(setTargets).catch(() => {})
    assignApi.material(a.materialId).then(setContent).catch(() => {})
    load()
    const t = setInterval(load, st.id === 'open' ? 4000 : 60000)
    return () => clearInterval(t)
  }, [a.id, st.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const qs = useMemo(() => (content ? toQuestions(content) : []), [content])
  // من انتهت مدته الشخصية ولم يسلّم: نصحّح ما حفظه تلقائيًا حتى تكتمل النتائج دون انتظار عودته
  useEffect(() => {
    if (!subs || !qs.length || !canEdit) return
    const closedAt = cur.status === 'closed' ? Date.parse(cur.closesAt ?? '') || Date.now() : cur.closesAt ? Date.parse(cur.closesAt) : Infinity
    const late = subs.filter((s) => !s.submittedAt && (Date.now() > closedAt + 180000 || (cur.timeLimit != null && Date.now() > Date.parse(s.startedAt) + cur.timeLimit * 60000 + 120000)))
    if (!late.length) return
    Promise.all(late.map((s) => { const g = grade(qs, s.answers ?? {}); return assignApi.finalize(a.id, s.studentId, { answers: s.answers ?? {}, score: g.score, max_score: g.max, needs_review: g.review, detail: g.detail }) }))
      .then(load).catch(() => {})
  }, [subs, qs]) // eslint-disable-line react-hooks/exhaustive-deps
  // الأسئلة المفتوحة التي لم تُصحَّح (مثلًا تعذّر التصحيح الآلي لحظة التسليم): نصحّحها آليًا عند فتح النتائج
  const pendingAi = (subs ?? []).filter((s) => s.submittedAt && s.needsReview)
  const runAi = async (silent = false) => {
    if (!pendingAi.length || aiBusy) return
    setAiBusy(true)
    try { const k = await assignApi.aiGradePending(a.id, qs, subs ?? []); await load(); if (!silent) toast.ok(k ? `صُحّحت ${num(k)} إجابة مفتوحة آليًا. راجعها وعدّل ما تريد.` : 'لا توجد إجابات مفتوحة تحتاج تصحيحًا') }
    catch (e) { if (!silent) toast.fail(e) } finally { setAiBusy(false) }
  }
  useEffect(() => { if (canEdit && qs.length && pendingAi.length && !aiTried.current) { aiTried.current = true; runAi(true) } }, [subs, qs]) // eslint-disable-line react-hooks/exhaustive-deps
  const agg = useMemo(() => aggregate([{ qs, subs: subs ?? [] }]), [qs, subs])
  const byStudent = new Map((subs ?? []).map((s) => [s.studentId, s]))
  const done = (subs ?? []).filter((s) => s.submittedAt)
  const avg = done.length ? done.reduce((x, s) => x + (Number(s.score) / (Number(s.max) || 1)), 0) / done.length : 0
  const pct = (s: Submission) => Math.round((Number(s.score) / (Number(s.max) || 1)) * 100)
  const name = (id: number) => d.students.find((s) => s.id === id)?.fullName ?? '—'
  const took = (s: Submission) => s.submittedAt ? Math.max(0, (Date.parse(s.submittedAt) - Date.parse(s.startedAt)) / 60000) : null
  const mins = (m: number) => (m < 1 ? 'أقل من دقيقة' : `${num(Math.round(m))} د`)
  const timeUp = (s: Submission) => !s.submittedAt && cur.timeLimit != null && Date.now() > Date.parse(s.startedAt) + cur.timeLimit * 60000 + 120000
  const avgTook = done.length ? done.reduce((x, s) => x + (took(s) ?? 0), 0) / done.length : 0

  return (
    <div className="ss-res">
      <div className="ss-res-head">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>→ رجوع إلى المهام</button>
        <h2>{cur.title}</h2>
        <div className="chips" style={{ alignItems: 'center' }}>
          <StatusBadge tone={st.tone}>{st.label}</StatusBadge>
          <span className="muted">{cur.mode === 'live' ? 'في الحصة' : 'مهمة'} · يُغلق {fmt(cur.closesAt)}{cur.timeLimit ? ` · ${num(cur.timeLimit)} دقيقة لكل طالب` : ''}</span>
          {canEdit && (st.id === 'open'
            ? <button type="button" className="btn btn-soft btn-sm" onClick={async () => { await assignApi.setStatus(a.id, 'closed'); setCur({ ...cur, status: 'closed', closesAt: new Date().toISOString() }) }}><XCircle size={16} /> أغلق الامتحان الآن</button>
            : <button type="button" className="btn btn-soft btn-sm" onClick={async () => { await assignApi.setStatus(a.id, 'open'); setCur({ ...cur, status: 'open', closesAt: null }) }}><RefreshCw size={16} /> إعادة فتح</button>)}
          {canEdit
            ? <button type="button" className={'btn btn-sm ' + (cur.showResults ? 'btn-soft' : 'btn-primary')} onClick={async () => { await assignApi.setShow(a.id, !cur.showResults); setCur({ ...cur, showResults: !cur.showResults }) }}>
                {cur.showResults ? <><EyeOff size={16} /> أخفِ العلامة عن الطلاب</> : <><Eye size={16} /> أظهر العلامة للطلاب</>}</button>
            : <span className="muted">{cur.showResults ? 'العلامة ظاهرة للطلاب' : 'العلامة مخفية عن الطلاب'}</span>}
          {canEdit && <button type="button" className="btn btn-soft btn-sm" onClick={() => materialsApi.get(a.materialId).then(setQmMat).catch((e) => toast.fail(e))}><Trash2 size={16} /> الأسئلة والإجابات</button>}
          {canEdit && pendingAi.length > 0 && <button type="button" className="btn btn-primary btn-sm" disabled={aiBusy} onClick={() => runAi()}>{aiBusy ? 'جارٍ التصحيح…' : `🤖 صحّح المفتوحة آليًا (${num(pendingAi.length)})`}</button>}
          {canEdit && <button type="button" className="btn btn-soft btn-sm" onClick={() => setTimeDlg(true)}><Clock size={16} /> تعديل الوقت</button>}
          {canEdit && <button type="button" className="btn btn-sm btn-danger-soft" onClick={() => setDel(true)}><Trash2 size={16} /> حذف المهمة</button>}
        </div>
      </div>
      <div className="ss-stats">
        <div><b>{num(done.length)}/{num(targets.length)}</b><small>سلّموا</small></div>
        <div><b>{num((subs ?? []).filter((s) => !s.submittedAt && !timeUp(s)).length)}</b><small>يحلّون الآن</small></div>
        <div><b>{done.length ? num(Math.round(avg * 100)) + '٪' : '—'}</b><small>متوسط الصف</small></div>
        <div><b>{done.length ? mins(avgTook) : '—'}</b><small>متوسط وقت الحل</small></div>
      </div>
      <Tabs tabs={[{ id: 'students', label: 'الطلاب' }, { id: 'questions', label: 'الأسئلة' }, ...(agg.skills.length ? [{ id: 'skills' as const, label: 'المهارات' }] : []), ...(isMgr ? [{ id: 'analysis' as const, label: '📊 تحليل الامتحان' }] : [])]} value={view} onChange={setView} />
      {view === 'analysis' && isMgr ? (
        <ExamAnalysis a={cur} qs={qs} subs={subs ?? []} targets={targets} name={name} title={cur.title} onSaved={(r) => setCur({ ...cur, analysis: r })} />
      ) : view === 'skills' ? (
        <>
          <ClassWeak agg={agg} />
          <SkillMatrix agg={agg} students={targets.map((id) => ({ id, name: name(id) }))} onPick={setProf} />
        </>
      ) : view === 'students' ? (
        <div className="ss-table">
          {targets.map((id) => {
            const s = byStudent.get(id)
            return (
              <button type="button" key={id} className="ss-trow" onClick={() => s?.submittedAt && setFocus(id)}>
                <span className="ss-name">{name(id)}</span>
                {!s ? <span className="ss-st muted"><Circle size={15} /> لم يبدأ</span>
                  : !s.submittedAt ? (timeUp(s)
                    ? <span className="ss-st muted"><Clock size={15} /> انتهى وقته · جارٍ تصحيح ما حفظه ({num(Object.keys(s.answers ?? {}).length)}/{num(qs.length)})</span>
                    : <span className="ss-st live"><Clock size={15} /> يحلّ الآن · {num(Object.keys(s.answers ?? {}).length)}/{num(qs.length)}</span>)
                  : <span className="ss-st"><CheckCircle2 size={15} /> {num(Number(s.score))}/{num(Number(s.max))} <i className={pct(s) >= 80 ? 'hi' : pct(s) >= 50 ? 'mid' : 'lo'}>{num(pct(s))}٪</i><small> · ⏱ {mins(took(s) ?? 0)}</small>{s.needsReview && <small> · يحتاج تصحيحًا</small>}</span>}
              </button>
            )
          })}
        </div>
      ) : (
        <div className="ss-table">
          {qs.map((q, i, all) => { const lb = qLabels(all)
            const answered = done.filter((s) => s.detail?.[q.id])
            const right = answered.filter((s) => s.detail?.[q.id]?.ok).length
            const p = answered.length ? Math.round((right / answered.length) * 100) : 0
            return (
              <div key={q.id} className="ss-qrow">
                <span className="ss-qn">{lb[i]}</span>
                <span className="ss-qt">{q.q}{q.skill && <small className="ss-skill">{q.skill}</small>}</span>
                {q.type === 'short' ? <small className="muted">سؤال مفتوح</small>
                  : <span className="ss-bar"><i style={{ width: p + '%' }} className={p >= 80 ? 'hi' : p >= 50 ? 'mid' : 'lo'} /><b>{answered.length ? num(p) + '٪' : '—'}</b></span>}
              </div>
            )
          })}
        </div>
      )}
      {prof != null && <StudentProfile name={name(prof)} m={agg.per.get(prof)} onClose={() => setProf(null)} />}
      {focus != null && byStudent.get(focus) && <StudentAnswers name={name(focus)} sub={byStudent.get(focus)!} qs={qs} canEdit={canEdit} assignmentId={a.id} onSaved={load} onClose={() => setFocus(null)} />}
      {qmMat && <QuestionsManager m={qmMat} onClose={() => { setQmMat(null); load(); assignApi.material(a.materialId).then(setContent).catch(() => {}) }} onChange={setQmMat} />}
      {timeDlg && <TimeDialog cur={cur} onClose={() => setTimeDlg(false)} onSaved={(p) => { setCur({ ...cur, ...p, ...(!p.closesAt || Date.parse(p.closesAt) > Date.now() ? { status: 'open' as const } : {}) }); setTimeDlg(false); toast.ok('عُدّل الوقت، ويصل للطلاب خلال ثوانٍ') }} />}
      <ConfirmDialog open={del} title="حذف المهمة" danger confirmLabel="حذف" message="ستختفي المهمة من أجهزة الطلاب فورًا، وتُحذف كل تسليماتهم وعلاماتهم فيها نهائيًا. الامتحان نفسه يبقى محفوظًا في المواد." onClose={() => setDel(false)}
        onConfirm={async () => { try { await assignApi.remove(a.id); onBack() } catch (e) { toast.fail(e) } }} />
      {toast.node}
    </div>
  )
}

function StudentAnswers({ name, sub, qs, canEdit, assignmentId, onSaved, onClose }: { name: string; sub: Submission; qs: ReturnType<typeof toQuestions>; canEdit: boolean; assignmentId: number; onSaved: () => Promise<void> | void; onClose: () => void }) {
  const toast = useToast()
  const [detail, setDetail] = useState<Record<string, Mark>>({ ...(sub.detail ?? {}) })
  const [busy, setBusy] = useState<string | null>(null)
  const total = settle(qs, sub.answers ?? {}, { ...detail }, null, {})
  const setMark = async (qid: string, of: number, got: number) => {
    const g = Math.max(0, Math.min(of, Math.round(got * 4) / 4))
    const next = { ...detail, [qid]: { ...(detail[qid] ?? {}), ok: g >= of ? true : g <= 0 ? false : false, got: g, of, manual: true, ai: false } as Mark }
    setDetail(next); setBusy(qid)
    try { await assignApi.saveMarks(assignmentId, sub.studentId, settle(qs, sub.answers ?? {}, { ...next }, null, {})); await onSaved() } catch (e) { toast.fail(e) } finally { setBusy(null) }
  }
  const show = (v: unknown, q: (typeof qs)[number]) => {
    if (v == null || v === '') return '—'
    if (q.type === 'mcq' || q.type === 'fill') return q.options?.[Number(v)] ?? '—'
    if (q.type === 'tf') return v ? 'صح' : 'خطأ'
    if (Array.isArray(v)) return v.join(' ← ')
    return String(v)
  }
  const [fb, setFb] = useState(sub.feedback ?? '')
  const [fbBusy, setFbBusy] = useState(false)
  const saveFb = async () => { setFbBusy(true); try { await assignApi.setFeedback(assignmentId, sub.studentId, fb); toast.ok('وصلت ملاحظتك للطالب ✓'); await onSaved() } catch (e) { toast.fail(e) } finally { setFbBusy(false) } }
  const correct = (q: (typeof qs)[number]) => (q.type === 'mcq' || q.type === 'fill' ? q.options?.[Number(q.answer)] : q.type === 'tf' ? (q.answer ? 'صح' : 'خطأ') : q.type === 'pick' ? (q.answer as string[]).join(' أو ') : Array.isArray(q.answer) ? (q.answer as string[]).join(' ← ') : String(q.answer ?? ''))
  return (
    <Dialog open title={`إجابات ${name} — ${num(total.score)}/${num(total.max)}${total.review ? ' *' : ''}`} onClose={onClose}>
      <div className="ss-fb">
        <label htmlFor="ss-fb">💬 ملاحظة للطالب (تصله على حسابه، بدون علامة)</label>
        <textarea id="ss-fb" className="input" rows={2} maxLength={300} placeholder="مثال: أحسنت في الفهم، انتبه للهمزات." value={fb} onChange={(e) => setFb(e.target.value)} />
        <button type="button" className="btn btn-soft btn-sm" disabled={fbBusy || fb === (sub.feedback ?? '')} onClick={saveFb}>أرسل الملاحظة</button>
      </div>
      <div className="ss-ans">
        {canEdit && <small className="muted">تستطيع تعديل علامة أي سؤال: كاملة، نصف، صفر، أو رقم تكتبه. العلامة التي تضعها بيدك لا يغيّرها أي تصحيح لاحق.</small>}
        {qs.map((q, i, all) => {
          const lb = qLabels(all)
          const r = detail[q.id]
          const got = Number(r?.got) || 0
          const part = r && r.ok !== null && got > 0 && got < q.points
          return (
            <div key={q.id} className={'ss-a ' + (r?.ok === true ? 'ok' : part ? 'pt' : r?.ok === false ? 'no' : 'rv')}>
              <b>{lb[i]} — {q.q}</b>
              <span>إجابته: {show(sub.answers?.[q.id], q)}</span>
              {(r?.ok !== true || q.type === 'short') && <span className="muted">{q.type === 'short' ? 'الإجابة النموذجية' : 'الصحيح'}: {correct(q) || '—'}</span>}
              <div className="ss-mark">
                <span className="ss-got">{r && r.ok !== null ? `${num(got)}/${num(q.points)}` : 'لم تُصحَّح'}</span>
                {r?.manual && <small className="ss-tag">✍️ تصحيح يدوي</small>}
                {r?.ai && <small className="ss-tag ai">🤖 {r.why || 'صُحّح آليًا'}</small>}
                {canEdit && (
                  <span className="ss-mbtns">
                    <button type="button" disabled={busy === q.id} onClick={() => setMark(q.id, q.points, q.points)}>كاملة</button>
                    <button type="button" disabled={busy === q.id} onClick={() => setMark(q.id, q.points, q.points / 2)}>نصف</button>
                    <button type="button" disabled={busy === q.id} onClick={() => setMark(q.id, q.points, 0)}>صفر</button>
                    <input type="number" min={0} max={q.points} step={0.25} inputMode="decimal" aria-label="علامة" placeholder={num(q.points)} defaultValue={r?.manual ? got : undefined}
                      onKeyDown={(e) => { if (e.key === 'Enter') setMark(q.id, q.points, Number((e.target as HTMLInputElement).value)) }}
                      onBlur={(e) => { const v = e.target.value; if (v !== '' && Number(v) !== got) setMark(q.id, q.points, Number(v)) }} />
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
      {toast.node}
    </Dialog>
  )
}

/* ================= حسابات الطلاب ================= */
export function AccountsPage() {
  const toast = useToast()
  const { data: d } = useLoader(loadAcademic)
  const { data: accs, reload } = useLoader(() => accountsApi.list())
  const [classId, setClassId] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [creds, setCreds] = useState<Credential[] | null>(null)
  const [reset, setReset] = useState<number[] | null>(null)
  if (!d || !accs) return <LoadingState rows={4} />
  const byId = new Map<number, Account>(accs.map((a) => [a.studentId, a]))
  const classes = d.classes.filter((c) => c.status === 'active')
  const students = d.students.filter((s) => s.status === 'active' && (classId == null || s.classId === classId))
  const missing = students.filter((s) => !byId.has(s.id))
  const create = async (ids: number[]) => {
    setBusy(true)
    try { setCreds(await accountsApi.create(ids)); reload() } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  return (
    <>
      <Notice tone="info" icon={KeyRound}>اسم المستخدم = حرف b ثم رقم الطالب، وكلمة السر ٦ أرقام تظهر مرة واحدة فقط — اطبع البطاقات وسلّمها للطلاب. رابط الدخول: <b dir="ltr">{STUDENT_SITE}</b></Notice>
      <div className="chips" style={{ margin: '12px 0', alignItems: 'center' }}>
        <button type="button" className="mg-cat" aria-selected={classId == null} onClick={() => setClassId(null)}>كل الصفوف</button>
        {classes.map((c) => <button key={c.id} type="button" className="mg-cat" aria-selected={classId === c.id} onClick={() => setClassId(c.id)}>{c.name}</button>)}
      </div>
      {missing.length > 0 && (
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => create(missing.map((s) => s.id))} style={{ marginBottom: 12 }}>
          <UserPlus size={18} /> {busy ? 'جارٍ الإنشاء…' : `أنشئ حسابات ${num(missing.length)} طالبًا`}
        </button>
      )}
      {classId != null && students.some((s) => byId.has(s.id)) && (
        <button type="button" className="btn btn-soft" style={{ margin: '0 8px 12px 0' }} onClick={() => setReset(students.filter((s) => byId.has(s.id)).map((s) => s.id))}>
          <KeyRound size={18} /> كلمات سر جديدة لكل طلاب الصف ({num(students.filter((s) => byId.has(s.id)).length)}) + بطاقات للطباعة
        </button>
      )}
      <Panel title={`الطلاب (${num(students.length)})`}>
        {students.map((s) => {
          const a = byId.get(s.id)
          return (
            <Row key={s.id} title={s.fullName}
              sub={`${d.classes.find((c) => c.id === s.classId)?.name ?? ''}${a ? ` · ${a.username}${a.lastLogin ? ' · آخر دخول ' + fmt(a.lastLogin) : ' · لم يدخل بعد'}` : ''}`}
              trailing={a
                ? <button type="button" className="btn btn-ghost btn-sm" onClick={() => setReset([s.id])}><KeyRound size={15} /> كلمة سر جديدة</button>
                : <button type="button" className="btn btn-soft btn-sm" disabled={busy} onClick={() => create([s.id])}><UserPlus size={15} /> إنشاء حساب</button>} />
          )
        })}
      </Panel>
      <ConfirmDialog open={!!reset} title="كلمة سر جديدة" confirmLabel="أنشئ كلمة سر جديدة" message={reset && reset.length > 1 ? `سيحصل ${num(reset.length)} طالبًا على كلمات سر جديدة مختلفة، وتتوقف القديمة عن العمل. اطبع البطاقات بعدها مباشرة.` : 'ستتوقف كلمة السر القديمة عن العمل.'}
        onClose={() => setReset(null)} onConfirm={async () => { const ids = reset!; setReset(null); try { setCreds(await accountsApi.reset(ids)) } catch (e) { toast.fail(e) } }} />
      {creds && <CredCards creds={creds} onClose={() => setCreds(null)} />}
      {toast.node}
    </>
  )
}

function CredCards({ creds, onClose }: { creds: Credential[]; onClose: () => void }) {
  const ok = creds.filter((c) => c.password)
  const print = () => {
    const w = window.open('', '_blank')
    if (!w) return
    const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
    w.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>بطاقات دخول الطلاب</title><style>
      body{font-family:Tahoma,sans-serif;margin:10mm}.g{display:grid;grid-template-columns:1fr 1fr;gap:6mm}
      .c{border:2px dashed #1f7a52;border-radius:10px;padding:5mm;break-inside:avoid}.c h3{margin:0 0 3mm;color:#0e5a3a}
      .c p{margin:1.5mm 0;font-size:15px}.c b{font-family:monospace;font-size:19px;letter-spacing:1px}.u{color:#555;font-size:12px}</style></head><body>
      <div class="g">${ok.map((c) => `<div class="c"><h3>${esc(c.name)}</h3><p>اسم المستخدم: <b dir="ltr">${esc(c.username!)}</b></p><p>كلمة السر: <b dir="ltr">${esc(c.password!)}</b></p><p class="u" dir="ltr">${esc(STUDENT_SITE)}</p></div>`).join('')}</div>
      <script>print()</` + `script></body></html>`)
    w.document.close()
  }
  return (
    <Dialog open title="بيانات الدخول — تظهر مرة واحدة" onClose={onClose}>
      <div className="ss-creds">
        <Notice tone="warn">احفظ أو اطبع هذه البيانات الآن؛ لن تظهر كلمات السر مرة أخرى.</Notice>
        {creds.map((c) => (
          <div key={c.studentId} className="ss-cred">
            <b>{c.name}</b>
            {c.error ? <span className="muted">{c.error}</span> : <span dir="ltr"><code>{c.username}</code> · <code>{c.password}</code></span>}
          </div>
        ))}
        {ok.length > 0 && <button type="button" className="btn btn-primary" onClick={print}><Printer size={18} /> اطبع البطاقات</button>}
      </div>
    </Dialog>
  )
}

/* تعديل الوقت أثناء الامتحان */
function TimeDialog({ cur, onClose, onSaved }: { cur: Assignment; onClose: () => void; onSaved: (p: { closesAt: string | null; timeLimit: number | null }) => void }) {
  const toast = useToast()
  const base = cur.status === 'open' && cur.closesAt && Date.parse(cur.closesAt) > Date.now() ? Date.parse(cur.closesAt) : Date.now()
  const [closes, setCloses] = useState(cur.closesAt && cur.status === 'open' ? localInput(new Date(cur.closesAt)) : localInput(new Date(Date.now() + 15 * 60000)))
  const [noEnd, setNoEnd] = useState(!cur.closesAt && cur.status === 'open')
  const [limit, setLimit] = useState(cur.timeLimit ? String(cur.timeLimit) : '')
  const [busy, setBusy] = useState(false)
  const add = (m: number) => { setNoEnd(false); setCloses(localInput(new Date(base + m * 60000))); if (limit) setLimit(String(Number(limit) + m)) }
  const save = async () => {
    const p = { closesAt: noEnd ? null : new Date(closes).toISOString(), timeLimit: Number(limit) > 0 ? Math.min(300, Math.round(Number(limit))) : null }
    setBusy(true)
    try { await assignApi.setTime(cur.id, p); onSaved(p) } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  return (
    <Dialog open title="تعديل وقت الامتحان" onClose={onClose}>
      <div style={{ display: 'grid', gap: 14 }}>
        <div>
          <b>تمديد سريع</b>
          <div className="chips" style={{ marginTop: 8 }}>
            {[5, 10, 15, 30].map((m) => <button key={m} type="button" className="btn btn-soft btn-sm" onClick={() => add(m)}>+ {num(m)} دقائق</button>)}
          </div>
        </div>
        <div className="field">
          <label htmlFor="td-c">يُغلق الامتحان في</label>
          <input id="td-c" className="input" type="datetime-local" value={closes} disabled={noEnd} onChange={(e) => setCloses(e.target.value)} />
          <Checkbox checked={noEnd} onChange={setNoEnd} label="بلا موعد إغلاق" />
        </div>
        <div className="field">
          <label htmlFor="td-l">مدة كل طالب من لحظة فتحه الامتحان (دقائق)</label>
          <input id="td-l" className="input" type="number" min={1} max={300} inputMode="numeric" placeholder="بلا حدّ" value={limit} onChange={(e) => setLimit(e.target.value)} />
        </div>
        <small className="muted">يصل التعديل لأجهزة الطلاب خلال ١٥ ثانية دون أن يفقدوا إجاباتهم.{cur.status === 'closed' ? ' تمديد امتحان مغلق يعيد فتحه.' : ''}</small>
        <div className="chips"><button type="button" className="btn btn-primary" disabled={busy} onClick={save}>{busy ? 'جارٍ الحفظ…' : 'احفظ الوقت'}</button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>إلغاء</button></div>
      </div>
      {toast.node}
    </Dialog>
  )
}
