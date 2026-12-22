/** طبقة بيانات «بنان للطلاب» من جهة الطاقم: الحسابات، إرسال المهام، والنتائج. */
import { supabase } from '../../lib/supabase'
import { grade, settle, shortItems, toQuestions } from './grade'
import type { Mark, Q } from './grade'

const sb = () => {
  if (!supabase) throw new Error('هذه الميزة تعمل في النسخة المتصلة بقاعدة البيانات فقط.')
  return supabase
}
async function q<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(/row-level|permission/i.test(error.message) ? 'لا تملك صلاحية تنفيذ هذا الإجراء.' : error.message)
  return data as T
}
async function fn<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb().functions.invoke(name, { body })
  if (error) {
    let msg = 'تعذّر الاتصال بالخادم.'
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error } catch { /* */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data as T
}

export interface Credential { studentId: number; name: string; username?: string; password?: string; error?: string }
export interface Account { studentId: number; username: string; lastLogin: string | null }

export const accountsApi = {
  async list(): Promise<Account[]> {
    const rows = await q<{ student_id: number; username: string; last_login: string | null }[]>(sb().from('student_accounts').select('student_id, username, last_login'))
    return rows.map((r) => ({ studentId: r.student_id, username: r.username, lastLogin: r.last_login }))
  },
  create: (studentIds: number[], fixed?: string) => fn<Credential[]>('students-admin', { action: 'create', studentIds, fixed }),
  reset: (studentIds: number[], fixed?: string) => fn<Credential[]>('students-admin', { action: 'reset', studentIds, fixed }),
}

export type Mode = 'live' | 'task'
export interface Assignment {
  id: number; materialId: number; title: string; mode: Mode; classId: number | null; subjectId: number | null
  opensAt: string; closesAt: string | null; status: 'open' | 'closed'; showResults: boolean; createdBy: string | null; createdAt: string
  timeLimit: number | null
  kind?: string
  analysis?: Record<string, any> | null // eslint-disable-line @typescript-eslint/no-explicit-any
}
export interface Submission {
  studentId: number; startedAt: string; submittedAt: string | null; score: number | null; max: number | null
  needsReview: boolean; detail: Record<string, Mark> | null; answers: Record<string, unknown>
  /** ملاحظة المعلمة للطالب (تصله بدون علامة) */
  feedback?: string | null
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const toA = (r: any): Assignment => ({
  id: r.id, materialId: r.material_id, title: r.title, mode: r.mode, classId: r.class_id, subjectId: r.subject_id,
  opensAt: r.opens_at, closesAt: r.closes_at, status: r.status, showResults: r.show_results, createdBy: r.created_by, createdAt: r.created_at,
  timeLimit: r.time_limit_min ?? null, kind: r.generated_materials?.kind, analysis: r.analysis ?? null,
})
/* eslint-enable @typescript-eslint/no-explicit-any */

export const assignApi = {
  async create(p: { materialId: number; title: string; mode: Mode; classId: number | null; subjectId: number | null; studentIds: number[]; opensAt: string; closesAt: string | null; showResults: boolean; timeLimit?: number | null; counts?: boolean; markKind?: string | null; shortMode?: 'device' | 'paper' }) {
    const { data: u } = await sb().auth.getUser()
    const a = await q<{ id: number }>(sb().from('assignments').insert({
      material_id: p.materialId, title: p.title, mode: p.mode, class_id: p.classId, subject_id: p.subjectId,
      opens_at: p.opensAt, closes_at: p.closesAt, show_results: p.showResults, time_limit_min: p.timeLimit ?? null, created_by: u.user?.id,
      counts: !!p.counts && !!p.markKind, short_mode: p.shortMode ?? 'device', mark_kind: p.counts ? p.markKind ?? null : null,
    }).select('id').single())
    try {
      await q(sb().from('assignment_students').insert(p.studentIds.map((s) => ({ assignment_id: a.id, student_id: s }))).select('assignment_id'))
    } catch (e) {
      await sb().from('assignments').delete().eq('id', a.id)
      throw e
    }
    return a.id
  },
  async list(): Promise<Assignment[]> {
    return (await q<unknown[]>(sb().from('assignments').select('*, generated_materials(kind)').order('created_at', { ascending: false }).limit(100))).map(toA)
  },
  async targets(id: number): Promise<number[]> {
    return (await q<{ student_id: number }[]>(sb().from('assignment_students').select('student_id').eq('assignment_id', id))).map((r) => r.student_id)
  },
  async setFeedback(assignmentId: number, studentId: number, text: string) {
    await q(sb().from('submissions').update({ feedback: text.trim() || null }).eq('assignment_id', assignmentId).eq('student_id', studentId).select('id').single())
  },
  async submissions(id: number): Promise<Submission[]> {
    const rows = await q<any[]>(sb().from('submissions').select('*').eq('assignment_id', id)) // eslint-disable-line @typescript-eslint/no-explicit-any
    return rows.map((r) => ({ studentId: r.student_id, startedAt: r.started_at, submittedAt: r.submitted_at, score: r.score, max: r.max_score, needsReview: r.needs_review, detail: r.detail, answers: r.answers, feedback: r.feedback ?? null }))
  },
  /** تسليم تلقائي لطالب انتهت مدته الشخصية دون أن يسلّم: تُصحَّح إجاباته المحفوظة */
  async finalize(assignmentId: number, studentId: number, row: { answers: Record<string, unknown>; score: number; max_score: number; needs_review: boolean; detail: unknown }) {
    await sb().from('submissions').update({ ...row, submitted_at: new Date().toISOString() }).eq('assignment_id', assignmentId).eq('student_id', studentId).is('submitted_at', null)
  },
  async setStatus(id: number, status: 'open' | 'closed') {
    await q(sb().from('assignments').update({ status, ...(status === 'closed' ? { closes_at: new Date().toISOString() } : { closes_at: null }) }).eq('id', id).select('id').single())
  },
  /** تعديل الوقت أثناء الامتحان: موعد الإغلاق والمدة لكل طالب؛ تمديد مهمة مغلقة يعيد فتحها */
  async setTime(id: number, p: { closesAt: string | null; timeLimit: number | null }) {
    const open = !p.closesAt || Date.parse(p.closesAt) > Date.now()
    await q(sb().from('assignments').update({ closes_at: p.closesAt, time_limit_min: p.timeLimit, ...(open ? { status: 'open' } : {}) }).eq('id', id).select('id').single())
  },
  async setShow(id: number, show: boolean) {
    await q(sb().from('assignments').update({ show_results: show }).eq('id', id).select('id').single())
  },
  async remove(id: number) { await q(sb().from('assignments').delete().eq('id', id).select('id')) },
  /** بعد تعديل المادة (حذف سؤال أو تغيير إجابة): نعيد تصحيح كل التسليمات؛ يبقى ما صحّحته المعلمة يدويًا، والمفتوحة تُصحَّح آليًا من جديد */
  async regradeMaterial(materialId: number, content: Record<string, unknown>): Promise<number> {
    const as = await q<{ id: number }[]>(sb().from('assignments').select('id').eq('material_id', materialId))
    if (!as.length) return 0
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const subs = await q<any[]>(sb().from('submissions').select('id, answers, detail').in('assignment_id', as.map((a) => a.id)).not('submitted_at', 'is', null))
    const qs = toQuestions(content)
    const keepOf = (d: Record<string, Mark> | null) => Object.fromEntries(Object.entries(d ?? {}).filter(([, m]) => m?.manual))
    const items = subs.flatMap((s) => shortItems(qs, s.answers ?? {}, `${s.id}|`).filter((it) => !keepOf(s.detail)[it.k.split('|')[1]]))
    const ai = items.length ? await aiShort(items).catch(() => null) : null
    let n = 0
    for (const s of subs) {
      const g = grade(qs, s.answers ?? {})
      const mine = ai ? Object.fromEntries(Object.entries(ai).filter(([k]) => k.startsWith(`${s.id}|`)).map(([k, v]) => [k.split('|')[1], v])) : null
      const r = settle(qs, s.answers ?? {}, g.detail, mine, keepOf(s.detail))
      const { error } = await sb().from('submissions').update({ score: r.score, max_score: r.max, needs_review: r.review, detail: r.detail }).eq('id', s.id)
      if (!error) n++
    }
    return n
  },
  /** تصحيح آلي للأسئلة المفتوحة التي لم تُصحَّح بعد في مهمة */
  async aiGradePending(assignmentId: number, qs: Q[], subs: Submission[]): Promise<number> {
    const pending = subs.filter((s) => s.submittedAt && s.needsReview)
    const items = pending.flatMap((s) => shortItems(qs, s.answers ?? {}, `${s.studentId}|`).filter((it) => { const d = s.detail?.[it.k.split('|')[1]]; return !d || d.ok === null }))
    if (!items.length) {
      for (const s of pending) await this.saveMarks(assignmentId, s.studentId, settle(qs, s.answers ?? {}, { ...(s.detail ?? {}) }, null, {}))
      return 0
    }
    const ai = await aiShort(items)
    for (const s of pending) {
      const mine = Object.fromEntries(Object.entries(ai).filter(([k]) => k.startsWith(`${s.studentId}|`)).map(([k, v]) => [k.split('|')[1], v]))
      await this.saveMarks(assignmentId, s.studentId, settle(qs, s.answers ?? {}, { ...(s.detail ?? {}) }, mine, {}))
    }
    return items.length
  },
  /** تحليل الامتحان للإدارة: إحصاءات مجمّعة بلا أسماء ← تقرير، ويُحفظ مع المهمة */
  async analyze(id: number, stats: Record<string, unknown>) {
    const r = await fn<Record<string, unknown>>('exam-ai', { action: 'report', stats })
    await sb().from('assignments').update({ analysis: r }).eq('id', id)
    return r
  },
  /** حفظ علامات طالب بعد تصحيح يدوي أو آلي */
  async saveMarks(assignmentId: number, studentId: number, r: { score: number; max: number; review: boolean; detail: Record<string, Mark> }) {
    await q(sb().from('submissions').update({ score: r.score, max_score: r.max, needs_review: r.review, detail: r.detail }).eq('assignment_id', assignmentId).eq('student_id', studentId).select('id').single())
  },
  /** كل مهام صف مع محتوى موادها وتسليماتها — لتقرير المهارات التراكمي */
  async forClass(classId: number): Promise<{ a: Assignment; content: Record<string, unknown>; subs: Submission[] }[]> {
    const rows = await q<any[]>(sb().from('assignments').select('*, generated_materials(kind, content)').eq('class_id', classId).order('created_at', { ascending: false }).limit(200)) // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!rows.length) return []
    const subs = await q<any[]>(sb().from('submissions').select('assignment_id, student_id, started_at, submitted_at, score, max_score, needs_review, detail').in('assignment_id', rows.map((r) => r.id)).not('submitted_at', 'is', null)) // eslint-disable-line @typescript-eslint/no-explicit-any
    return rows.map((r) => ({
      a: toA(r), content: r.generated_materials?.content ?? {},
      subs: subs.filter((x) => x.assignment_id === r.id).map((x) => ({ studentId: x.student_id, startedAt: x.started_at, submittedAt: x.submitted_at, score: x.score, max: x.max_score, needsReview: x.needs_review, detail: x.detail, answers: {} })),
    }))
  },
  async material(id: number): Promise<Record<string, unknown>> {
    return (await q<{ content: Record<string, unknown> }>(sb().from('generated_materials').select('content').eq('id', id).single())).content
  },
}

/** يرسل للذكاء الاصطناعي نص السؤال والإجابة النموذجية وإجابة الطالب فقط (المفتاح رقم داخلي لا اسم) */
async function aiShort(items: { k: string; q: string; model: string; ans: string; of: number }[]): Promise<Record<string, { got: number; why?: string }>> {
  return (await fn<{ r: Record<string, { got: number; why?: string }> }>('exam-ai', { action: 'grade_short', items })).r ?? {}
}
