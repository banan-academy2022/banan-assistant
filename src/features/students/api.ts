/** طبقة بيانات «بنان للطلاب» من جهة الطاقم: الحسابات، إرسال المهام، والنتائج. */
import { supabase } from '../../lib/supabase'
import { grade, toQuestions } from './grade'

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
  create: (studentIds: number[]) => fn<Credential[]>('students-admin', { action: 'create', studentIds }),
  reset: (studentIds: number[]) => fn<Credential[]>('students-admin', { action: 'reset', studentIds }),
}

export type Mode = 'live' | 'task'
export interface Assignment {
  id: number; materialId: number; title: string; mode: Mode; classId: number | null; subjectId: number | null
  opensAt: string; closesAt: string | null; status: 'open' | 'closed'; showResults: boolean; createdBy: string | null; createdAt: string
  timeLimit: number | null
  kind?: string
}
export interface Submission {
  studentId: number; startedAt: string; submittedAt: string | null; score: number | null; max: number | null
  needsReview: boolean; detail: Record<string, { ok: boolean | null; got: number; of: number }> | null; answers: Record<string, unknown>
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const toA = (r: any): Assignment => ({
  id: r.id, materialId: r.material_id, title: r.title, mode: r.mode, classId: r.class_id, subjectId: r.subject_id,
  opensAt: r.opens_at, closesAt: r.closes_at, status: r.status, showResults: r.show_results, createdBy: r.created_by, createdAt: r.created_at,
  timeLimit: r.time_limit_min ?? null, kind: r.generated_materials?.kind,
})
/* eslint-enable @typescript-eslint/no-explicit-any */

export const assignApi = {
  async create(p: { materialId: number; title: string; mode: Mode; classId: number | null; subjectId: number | null; studentIds: number[]; opensAt: string; closesAt: string | null; showResults: boolean; timeLimit?: number | null }) {
    const { data: u } = await sb().auth.getUser()
    const a = await q<{ id: number }>(sb().from('assignments').insert({
      material_id: p.materialId, title: p.title, mode: p.mode, class_id: p.classId, subject_id: p.subjectId,
      opens_at: p.opensAt, closes_at: p.closesAt, show_results: p.showResults, time_limit_min: p.timeLimit ?? null, created_by: u.user?.id,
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
  async submissions(id: number): Promise<Submission[]> {
    const rows = await q<any[]>(sb().from('submissions').select('*').eq('assignment_id', id)) // eslint-disable-line @typescript-eslint/no-explicit-any
    return rows.map((r) => ({ studentId: r.student_id, startedAt: r.started_at, submittedAt: r.submitted_at, score: r.score, max: r.max_score, needsReview: r.needs_review, detail: r.detail, answers: r.answers }))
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
  /** بعد حذف سؤال من المادة: نعيد تصحيح كل تسليمات المهام المرسلة منها (مع إبقاء ما صحّحته المعلمة يدويًا) */
  async regradeMaterial(materialId: number, content: Record<string, unknown>): Promise<number> {
    const as = await q<{ id: number }[]>(sb().from('assignments').select('id').eq('material_id', materialId))
    if (!as.length) return 0
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const subs = await q<any[]>(sb().from('submissions').select('id, answers, detail').in('assignment_id', as.map((a) => a.id)).not('submitted_at', 'is', null))
    const qs = toQuestions(content)
    let n = 0
    for (const s of subs) {
      const g = grade(qs, s.answers ?? {})
      const old = (s.detail ?? {}) as Record<string, { ok: boolean | null; got: number; of: number }>
      let score = g.score, review = false
      for (const qq of qs) if (qq.type === 'short') {
        const o = old[qq.id]
        if (o && o.ok !== null) { g.detail[qq.id] = o; score += Number(o.got) || 0 } else review = true
      }
      const { error } = await sb().from('submissions').update({ score: Math.round(score * 100) / 100, max_score: g.max, needs_review: review, detail: g.detail }).eq('id', s.id)
      if (!error) n++
    }
    return n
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
