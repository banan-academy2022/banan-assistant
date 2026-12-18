/**
 * مهام التسجيل الصوتي من جهة المعلمة:
 * إنشاء مهمة (تسميع / قراءة / شرح) لصف ← الطلاب يسجّلون من حساباتهم ← المعلمة تستمع وتكتب ملاحظة أو إشادة.
 * العلامة (اختيارية) للطاقم فقط ولا تصل للطالب. التسجيلات خاصة: تُشغَّل داخل الموقع بروابط مؤقتة.
 */
import { Mic, Plus, Star, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '../../auth/AuthContext'
import { ConfirmDialog, Dialog, EmptyState, ErrorMessage, FormField, LoadingState, Panel, Row, SelectField, StatusBadge, Tabs } from '../../components/ui'
import { supabase } from '../../lib/supabase'
import { num } from '../../lib/dates'
import { loadAcademic, nameOf, useLoader, useToast } from '../../pages/admin/shared'
import type { AcademicData } from '../../pages/admin/shared'

const sb = () => { if (!supabase) throw new Error('غير متصل بقاعدة البيانات.'); return supabase }
interface RecTask { id: number; teacherId: string; classId: number; subjectId: number | null; title: string; prompt: string | null; kind: string; maxSecs: number; dueDate: string | null; status: 'open' | 'closed'; createdAt: string }
interface Rec { id: number; taskId: number; studentId: number; path: string; secs: number | null; createdAt: string; feedback: string | null; praise: boolean; mark: number | null; reviewedAt: string | null }
const KINDS = [{ value: 'recite', label: '📖 تسميع' }, { value: 'read', label: '📰 قراءة' }, { value: 'explain', label: '🧪 شرح' }, { value: 'other', label: '🎙️ أخرى' }]
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

const recApi = {
  async tasks(): Promise<RecTask[]> {
    const { data, error } = await sb().from('rec_tasks').select('*').order('created_at', { ascending: false }).limit(200)
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => ({ id: r.id, teacherId: r.teacher_id, classId: r.class_id, subjectId: r.subject_id, title: r.title, prompt: r.prompt, kind: r.kind, maxSecs: r.max_secs, dueDate: r.due_date, status: r.status, createdAt: r.created_at }))
  },
  async recs(taskIds: number[]): Promise<Rec[]> {
    if (!taskIds.length) return []
    const { data, error } = await sb().from('recordings').select('*').in('task_id', taskIds)
    if (error) throw new Error(error.message)
    return (data ?? []).map((r) => ({ id: r.id, taskId: r.task_id, studentId: r.student_id, path: r.path, secs: r.secs, createdAt: r.created_at, feedback: r.feedback, praise: r.praise, mark: r.mark, reviewedAt: r.reviewed_at }))
  },
  async create(t: { classId: number; subjectId: number | null; title: string; prompt: string; kind: string; maxSecs: number; dueDate: string | null }) {
    const { error } = await sb().from('rec_tasks').insert({ class_id: t.classId, subject_id: t.subjectId, title: t.title.trim(), prompt: t.prompt.trim() || null, kind: t.kind, max_secs: t.maxSecs, due_date: t.dueDate })
    if (error) throw new Error(/row-level/i.test(error.message) ? 'لا تملكين صلاحية إنشاء مهمة لهذا الصف.' : error.message)
  },
  async setStatus(id: number, status: 'open' | 'closed') { const { error } = await sb().from('rec_tasks').update({ status }).eq('id', id); if (error) throw new Error(error.message) },
  async remove(id: number, paths: string[]) {
    if (paths.length) await sb().storage.from('recordings').remove(paths)
    const { error } = await sb().from('rec_tasks').delete().eq('id', id); if (error) throw new Error(error.message)
  },
  async review(id: number, p: { feedback: string; praise: boolean; mark: number | null }, uid: string) {
    const { error } = await sb().from('recordings').update({ feedback: p.feedback.trim() || null, praise: p.praise, mark: p.mark, reviewed_by: uid, reviewed_at: new Date().toISOString() }).eq('id', id)
    if (error) throw new Error(error.message)
  },
  async url(path: string) { const { data } = await sb().storage.from('recordings').createSignedUrl(path, 1800); return data?.signedUrl ?? null },
}

export function RecordingsPage() {
  const { user } = useAuth()
  const manager = user?.role === 'admin' || user?.role === 'assistant'
  const { data: d } = useLoader(loadAcademic)
  const { data, error, reload } = useLoader(async () => { const tasks = await recApi.tasks(); return { tasks, recs: await recApi.recs(tasks.map((t) => t.id)) } })
  const [mine, setMine] = useState<'mine' | 'all'>('mine')
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState<RecTask | null>(null)
  const [del, setDel] = useState<RecTask | null>(null)
  const toast = useToast()
  if (error) return <ErrorMessage message={error} onRetry={reload} />
  if (!data || !d) return <LoadingState rows={4} />
  if (open) return <TaskView t={open} d={d} recs={data.recs.filter((r) => r.taskId === open.id)} onBack={() => { setOpen(null); reload() }} onChanged={reload} />
  const rows = data.tasks.filter((t) => mine === 'all' || t.teacherId === user?.id)
  const classSize = (c: number) => d.students.filter((s) => s.classId === c && s.status === 'active').length
  return (
    <>
      <div className="rx-bar">
        {manager ? <Tabs tabs={[{ id: 'mine', label: 'مهامي' }, { id: 'all', label: 'كل المهام' }]} value={mine} onChange={setMine} /> : <span />}
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> مهمة تسجيل جديدة</button>
      </div>
      {!rows.length ? <EmptyState icon={Mic} title="لا توجد مهام تسجيل بعد" text="اطلبي من طلاب صفّك تسجيل تسميع أو قراءة أو شرح، واستمعي لهم بهدوء وأعطيهم ملاحظتك." /> : (
        <Panel title="مهام التسجيل">
          {rows.map((t) => {
            const rs = data.recs.filter((r) => r.taskId === t.id), wait = rs.filter((r) => !r.reviewedAt).length
            return (
              <Row key={t.id} title={`${KINDS.find((k) => k.value === t.kind)?.label.split(' ')[0] ?? '🎙️'} ${t.title}`} onClick={() => setOpen(t)}
                sub={`${d.classes.find((c) => c.id === t.classId)?.name ?? '—'} · وصل ${num(rs.length)} من ${num(classSize(t.classId))}${t.dueDate ? ` · حتى ${t.dueDate}` : ''}${mine === 'all' ? ` · ${nameOf(d.staff, t.teacherId)}` : ''}`}
                trailing={<>
                  {wait > 0 && <StatusBadge tone="warn">{num(wait)} بانتظار الاستماع</StatusBadge>}
                  {t.status === 'closed' && <StatusBadge tone="neutral">مغلقة</StatusBadge>}
                  {(t.teacherId === user?.id || manager) && (
                    <span role="button" tabIndex={0} className="icon-btn" aria-label="حذف" title="حذف المهمة" onClick={(e) => { e.stopPropagation(); setDel(t) }}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); setDel(t) } }}><Trash2 size={17} /></span>
                  )}
                </>} />
            )
          })}
        </Panel>
      )}
      {adding && <NewTask d={d} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); toast.ok('وصلت المهمة لحسابات الطلاب ✓'); reload() }} />}
      <ConfirmDialog open={!!del} danger title="حذف مهمة التسجيل" confirmLabel="حذف" message={`ستُحذف «${del?.title ?? ''}» وكل تسجيلات الطلاب فيها نهائيًا.`}
        onClose={() => setDel(null)} onConfirm={async () => { if (!del) return; try { await recApi.remove(del.id, data.recs.filter((r) => r.taskId === del.id).map((r) => r.path)); toast.ok('حُذفت'); reload() } catch (e) { toast.fail(e) } setDel(null) }} />
      {toast.node}
    </>
  )
}

function NewTask({ d, onClose, onSaved }: { d: AcademicData; onClose: () => void; onSaved: () => void }) {
  const { user } = useAuth()
  const manager = user?.role === 'admin' || user?.role === 'assistant'
  const mineT = d.teaching.filter((a) => a.teacherId === user?.id && !a.endDate)
  const classes = d.classes.filter((c) => c.status === 'active' && (manager || mineT.some((a) => a.classId === c.id)))
  const [classId, setClassId] = useState(classes[0]?.id ?? 0)
  const subs = d.subjects.filter((s) => (manager ? d.links.some((l) => l.classId === classId && l.subjectId === s.id) : mineT.some((a) => a.classId === classId && a.subjectId === s.id)))
  const [subjectId, setSubjectId] = useState<number | null>(subs[0]?.id ?? null)
  useEffect(() => { if (!subs.some((s) => s.id === subjectId)) setSubjectId(subs[0]?.id ?? null) }, [classId]) // eslint-disable-line react-hooks/exhaustive-deps
  const [title, setTitle] = useState('')
  const [prompt, setPrompt] = useState('')
  const [kind, setKind] = useState('recite')
  const [maxSecs, setMaxSecs] = useState(120)
  const [due, setDue] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async () => {
    if (!title.trim()) return setErr('اكتبي عنوان المهمة.')
    if (!classId) return setErr('اختاري الصف.')
    setBusy(true); setErr('')
    try { await recApi.create({ classId, subjectId, title, prompt, kind, maxSecs, dueDate: due || null }); onSaved() } catch (e) { setErr(e instanceof Error ? e.message : String(e)) } finally { setBusy(false) }
  }
  return (
    <Dialog open title="مهمة تسجيل جديدة" onClose={onClose}
      footer={<><button type="button" className="btn btn-ghost" onClick={onClose}>إلغاء</button><button type="button" className="btn btn-primary" disabled={busy} onClick={save}>{busy ? 'يُرسل…' : 'أرسل للطلاب'}</button></>}>
      <div className="rx-form">
        <div className="nt-chips">{KINDS.map((k) => <button key={k.value} type="button" className={`chip-btn${kind === k.value ? ' on' : ''}`} onClick={() => setKind(k.value)}>{k.label}</button>)}</div>
        <SelectField id="rx-c" label="الصف" value={classId} onChange={(e) => setClassId(Number(e.target.value))} options={classes.map((c) => ({ value: c.id, label: c.name }))} />
        {subs.length > 0 && <SelectField id="rx-s" label="المادة" value={subjectId ?? ''} onChange={(e) => setSubjectId(Number(e.target.value) || null)} options={subs.map((s) => ({ value: s.id, label: s.name }))} />}
        <FormField id="rx-t" label="العنوان" placeholder="مثال: تسميع سورة الضحى" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} />
        <div className="field">
          <label htmlFor="rx-p">التعليمات أو النص (يظهر للطالب)</label>
          <textarea id="rx-p" className="input" rows={4} maxLength={2000} placeholder="مثال: اقرأ الفقرة التالية بصوت واضح…" value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        </div>
        <div className="field"><label>أقصى مدّة للتسجيل</label>
          <div className="nt-chips">{[60, 120, 180, 300].map((s) => <button key={s} type="button" className={`chip-btn${maxSecs === s ? ' on' : ''}`} onClick={() => setMaxSecs(s)}>{num(s / 60)} د</button>)}</div>
        </div>
        <FormField id="rx-d" label="آخر موعد (اختياري)" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        {err && <p className="field-error">{err}</p>}
      </div>
    </Dialog>
  )
}

function TaskView({ t, d, recs, onBack, onChanged }: { t: RecTask; d: AcademicData; recs: Rec[]; onBack: () => void; onChanged: () => void }) {
  const toast = useToast()
  const [status, setStatus] = useState(t.status)
  const studs = d.students.filter((s) => s.classId === t.classId && s.status === 'active')
  const sent = studs.filter((s) => recs.some((r) => r.studentId === s.id))
  const missing = studs.filter((s) => !recs.some((r) => r.studentId === s.id))
  return (
    <>
      <div className="rx-bar">
        <button type="button" className="btn btn-ghost" onClick={onBack}>→ رجوع</button>
        <button type="button" className="btn btn-soft" onClick={async () => { const n = status === 'open' ? 'closed' : 'open'; try { await recApi.setStatus(t.id, n); setStatus(n); onChanged() } catch (e) { toast.fail(e) } }}>{status === 'open' ? 'أغلق المهمة' : 'أعد فتحها'}</button>
      </div>
      <h2 style={{ margin: '6px 0' }}>{t.title}</h2>
      <p className="muted" style={{ marginTop: 0 }}>{d.classes.find((c) => c.id === t.classId)?.name} · وصل {num(sent.length)} من {num(studs.length)}</p>
      {t.prompt && <div className="rx-prompt-s">{t.prompt}</div>}
      {missing.length > 0 && <p className="muted">لم يسجّل بعد: {missing.map((s) => s.fullName).join('، ')}</p>}
      <div className="rx-list">
        {sent.map((s) => <RecCard key={s.id} name={s.fullName} r={recs.find((r) => r.studentId === s.id)!} onSaved={() => { toast.ok('وصلت ملاحظتك للطالب ✓'); onChanged() }} />)}
      </div>
      {toast.node}
    </>
  )
}

function RecCard({ name, r, onSaved }: { name: string; r: Rec; onSaved: () => void }) {
  const { user } = useAuth()
  const toast = useToast()
  const [url, setUrl] = useState<string | null>(null)
  const [fb, setFb] = useState(r.feedback ?? '')
  const [praise, setPraise] = useState(r.praise)
  const [mark, setMark] = useState(r.mark == null ? '' : String(r.mark))
  const [busy, setBusy] = useState(false)
  useEffect(() => { recApi.url(r.path).then(setUrl).catch(() => {}) }, [r.path])
  const save = async () => {
    setBusy(true)
    try { await recApi.review(r.id, { feedback: fb, praise, mark: mark === '' ? null : Number(mark) }, user!.id); onSaved() } catch (e) { toast.fail(e) } finally { setBusy(false) }
  }
  return (
    <div className={`card rx-card${r.reviewedAt ? ' done' : ''}`}>
      <div className="rx-head"><b>{name}</b><small className="muted">{r.secs ? mmss(r.secs) : ''}{r.reviewedAt ? ' · ✓ استمعتِ' : ' · جديد'}</small></div>
      {url ? <audio controls preload="none" src={url} controlsList="nodownload" onContextMenu={(e) => e.preventDefault()} /> : <small className="muted">يُحمّل…</small>}
      <textarea className="input" rows={2} maxLength={300} placeholder="ملاحظتك للطالب (تصله على حسابه)" value={fb} onChange={(e) => setFb(e.target.value)} />
      <div className="rx-actions">
        <button type="button" className={`chip-btn${praise ? ' on' : ''}`} onClick={() => setPraise(!praise)}><Star size={14} /> إشادة</button>
        <label className="rx-mark">العلامة (للطاقم فقط) <input className="input" type="number" min={0} max={100} step={0.5} inputMode="decimal" value={mark} onChange={(e) => setMark(e.target.value)} /></label>
        <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={save}>{r.reviewedAt ? 'تحديث' : 'تمّ الاستماع ✓'}</button>
      </div>
      {toast.node}
    </div>
  )
}
