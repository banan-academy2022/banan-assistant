/**
 * طبقة الوصول لبيانات المرحلة الثانية (الوضع الحقيقي فقط).
 * كل استعلام يمر عبر سياسات RLS في قاعدة البيانات؛ الواجهة لا تملك أي صلاحية إضافية.
 * لا يوجد هنا أي مفتاح خدمة (service key) — المفتاح المستخدم «منشور» وآمن في المتصفح.
 */
import { supabase } from '../lib/supabase'
import type { RoleId } from './types'

export type DbRole = 'admin' | 'academic_assistant' | 'teacher' | 'supervisor' | 'followup'
export const ROLE_TO_DB: Record<RoleId, DbRole> = {
  admin: 'admin', assistant: 'academic_assistant', teacher: 'teacher', supervisor: 'supervisor', followup: 'followup',
}
export const DB_TO_ROLE: Record<string, RoleId> = {
  admin: 'admin', academic_assistant: 'assistant', teacher: 'teacher', supervisor: 'supervisor', followup: 'followup',
}

export interface Account {
  id: string; fullName: string; username: string; role: RoleId; phone: string | null
  active: boolean; mustChange: boolean; isPrimary: boolean; createdAt: string
}
export interface StaffName { id: string; fullName: string; role: RoleId; active: boolean }
export interface AcademicYear { id: number; name: string; startDate: string; endDate: string; status: 'planned' | 'active' | 'closed' }
export interface AcademicTerm extends AcademicYear { yearId: number }
export interface ClassRow {
  id: number; name: string; gradeLevel: number | null; section: string | null; sortOrder: number
  yearId: number | null; status: 'active' | 'archived'
}
export interface SubjectRow { id: number; name: string; sortOrder: number; status: 'active' | 'archived' }
export interface StudentRow {
  id: number; code: string; fullName: string; classId: number | null; status: 'active' | 'inactive' | 'archived'
  birthDate: string | null; enrollmentDate: string | null; photoPath: string | null; notes: string | null; createdAt: string
}
export interface Enrollment { id: number; studentId: number; classId: number; yearId: number | null; startDate: string; endDate: string | null }
export interface TeachingAssignment {
  id: number; teacherId: string; classId: number; subjectId: number; yearId: number | null
  startDate: string; endDate: string | null; isShared: boolean
}
export interface SupervisorAssignment { id: number; supervisorId: string; studentId: number; isPrimary: boolean; startDate: string; endDate: string | null }
export interface FollowupAssignment { id: number; followupId: string; classId: number | null; studentId: number | null; startDate: string; endDate: string | null }
export interface AuditEntry { id: number; actorId: string | null; action: string; entity: string; entityId: string | null; changes: Record<string, unknown> | null; createdAt: string }
export interface Overview {
  students: number; classes: number; teachers: number; supervisors: number
  students_without_class: number; students_without_supervisor: number
  teachers_without_assignments: number; subjects_without_classes: number; inactive_accounts: number
}

const sb = () => {
  if (!supabase) throw new Error('هذه الميزة تعمل في النسخة المتصلة بقاعدة البيانات فقط.')
  return supabase
}

/** تحويل أخطاء قاعدة البيانات إلى رسائل عربية مفهومة */
function friendly(msg: string): string {
  if (/duplicate key|unique/i.test(msg)) {
    if (msg.includes('teaching_assignments')) return 'هذا التكليف موجود مسبقًا.'
    if (msg.includes('class_subjects')) return 'المادة مرتبطة بهذا الصف مسبقًا.'
    if (msg.includes('classes_name')) return 'يوجد صف بهذا الاسم في نفس العام.'
    if (msg.includes('subjects_name')) return 'توجد مادة بهذا الاسم.'
    if (msg.includes('academic_years_one_active') || msg.includes('academic_terms_one_active')) return 'يوجد عنصر نشط آخر.'
    if (msg.includes('academic_years_name') || msg.includes('academic_terms')) return 'الاسم مستخدم مسبقًا.'
    if (msg.includes('followup_assignments')) return 'هذا التكليف موجود مسبقًا.'
    return 'السجل موجود مسبقًا.'
  }
  if (/row-level security|permission denied/i.test(msg)) return 'لا تملك صلاحية تنفيذ هذا الإجراء.'
  if (/check constraint/i.test(msg)) return 'بعض القيم غير صالحة. راجع الحقول.'
  if (/fetch|network/i.test(msg)) return 'تعذّر الاتصال بالخادم. تحقق من الإنترنت ثم أعد المحاولة.'
  return msg
}

async function q<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(friendly(error.message))
  return data as T
}

/* ============ الحسابات ============ */
type ProfileDb = { id: string; full_name: string; username: string | null; role: string; phone: string | null; active: boolean; must_change_password: boolean; is_primary: boolean; created_at: string }
const toAccount = (r: ProfileDb): Account => ({
  id: r.id, fullName: r.full_name, username: r.username ?? '', role: DB_TO_ROLE[r.role] ?? 'teacher', phone: r.phone,
  active: r.active, mustChange: r.must_change_password, isPrimary: r.is_primary, createdAt: r.created_at,
})

export const accounts = {
  async list(): Promise<Account[]> {
    const rows = await q<ProfileDb[]>(sb().from('profiles').select('id, full_name, username, role, phone, active, must_change_password, is_primary, created_at').order('created_at'))
    return rows.map(toAccount)
  },
  async create(a: { username: string; fullName: string; role: RoleId; phone?: string; tempPassword: string }) {
    return q<string>(sb().rpc('admin_create_user', {
      p_username: a.username, p_full_name: a.fullName, p_role: ROLE_TO_DB[a.role], p_phone: a.phone || null, p_temp_password: a.tempPassword,
    }))
  },
  async update(id: string, patch: { fullName?: string; phone?: string | null; role?: RoleId; active?: boolean; username?: string }) {
    const body: Record<string, unknown> = {}
    if (patch.fullName !== undefined) body.full_name = patch.fullName
    if (patch.phone !== undefined) body.phone = patch.phone || null
    if (patch.role) body.role = ROLE_TO_DB[patch.role]
    if (patch.active !== undefined) body.active = patch.active
    if (patch.username) body.username = patch.username.toLowerCase()
    await q(sb().from('profiles').update(body).eq('id', id).select('id').single())
  },
  async resetPassword(id: string, tempPassword: string) {
    await q(sb().rpc('admin_reset_password', { p_user: id, p_temp_password: tempPassword }))
  },
  async staffNames(): Promise<StaffName[]> {
    const rows = await q<{ id: string; full_name: string; role: string; active: boolean }[]>(sb().rpc('staff_names'))
    return rows.map((r) => ({ id: r.id, fullName: r.full_name, role: DB_TO_ROLE[r.role] ?? 'teacher', active: r.active }))
  },
}

/** كلمة مرور مؤقتة عشوائية لكل موظف (٨ خانات)، تُعرض مرة واحدة ويُطلب تغييرها عند أول دخول */
export function generateTempPassword(): string {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789'
  return Array.from(crypto.getRandomValues(new Uint32Array(8)), (n) => abc[n % abc.length]).join('')
}

/* ============ الصلاحيات ============ */
export const permissionsApi = {
  async mine(): Promise<string[]> {
    return q<string[]>(sb().rpc('my_permissions'))
  },
  async forRole(role: RoleId): Promise<string[]> {
    const rows = await q<{ permission: string }[]>(sb().from('role_permissions').select('permission').eq('role', ROLE_TO_DB[role]))
    return rows.map((r) => r.permission)
  },
  async setRole(role: RoleId, permission: string, on: boolean) {
    if (on) await q(sb().from('role_permissions').insert({ role: ROLE_TO_DB[role], permission }))
    else await q(sb().from('role_permissions').delete().eq('role', ROLE_TO_DB[role]).eq('permission', permission))
  },
  async forUser(userId: string): Promise<string[]> {
    const rows = await q<{ permission: string }[]>(sb().from('user_permissions').select('permission').eq('user_id', userId))
    return rows.map((r) => r.permission)
  },
  async setUser(userId: string, permission: string, on: boolean) {
    if (on) await q(sb().from('user_permissions').insert({ user_id: userId, permission }))
    else await q(sb().from('user_permissions').delete().eq('user_id', userId).eq('permission', permission))
  },
}

/* ============ الأعوام والفصول ============ */
type YearDb = { id: number; name: string; start_date: string; end_date: string; status: AcademicYear['status'] }
export const academic = {
  async years(): Promise<AcademicYear[]> {
    const rows = await q<YearDb[]>(sb().from('academic_years').select('id, name, start_date, end_date, status').order('start_date', { ascending: false }))
    return rows.map((r) => ({ id: r.id, name: r.name, startDate: r.start_date, endDate: r.end_date, status: r.status }))
  },
  async terms(): Promise<AcademicTerm[]> {
    const rows = await q<(YearDb & { academic_year_id: number })[]>(sb().from('academic_terms').select('id, name, start_date, end_date, status, academic_year_id').order('start_date'))
    return rows.map((r) => ({ id: r.id, yearId: r.academic_year_id, name: r.name, startDate: r.start_date, endDate: r.end_date, status: r.status }))
  },
  async addYear(y: { name: string; startDate: string; endDate: string }) {
    await q(sb().from('academic_years').insert({ name: y.name, start_date: y.startDate, end_date: y.endDate }))
  },
  async addTerm(t: { yearId: number; name: string; startDate: string; endDate: string }) {
    await q(sb().from('academic_terms').insert({ academic_year_id: t.yearId, name: t.name, start_date: t.startDate, end_date: t.endDate }))
  },
  async activateYear(id: number) { await q(sb().rpc('set_active_year', { p_year: id })) },
  async activateTerm(id: number) { await q(sb().rpc('set_active_term', { p_term: id })) },
  async closeYear(id: number) { await q(sb().from('academic_years').update({ status: 'closed' }).eq('id', id)) },
}

/* ============ الصفوف والمواد ============ */
type ClassDb = { id: number; name: string; grade_level: number | null; section: string | null; sort_order: number; academic_year_id: number | null; status: ClassRow['status'] }
const toClass = (r: ClassDb): ClassRow => ({ id: r.id, name: r.name, gradeLevel: r.grade_level, section: r.section, sortOrder: r.sort_order, yearId: r.academic_year_id, status: r.status })

export const classesApi = {
  async list(): Promise<ClassRow[]> {
    const rows = await q<ClassDb[]>(sb().from('classes').select('id, name, grade_level, section, sort_order, academic_year_id, status').order('sort_order').order('name'))
    return rows.map(toClass)
  },
  async save(c: Partial<ClassRow> & { name: string }) {
    const body = { name: c.name.trim(), grade_level: c.gradeLevel ?? null, section: c.section?.trim() || null, sort_order: c.sortOrder ?? 0, academic_year_id: c.yearId ?? null, status: c.status ?? 'active' }
    if (c.id) await q(sb().from('classes').update(body).eq('id', c.id).select('id').single())
    else await q(sb().from('classes').insert(body))
  },
  async links(): Promise<{ classId: number; subjectId: number }[]> {
    const rows = await q<{ class_id: number; subject_id: number }[]>(sb().from('class_subjects').select('class_id, subject_id'))
    return rows.map((r) => ({ classId: r.class_id, subjectId: r.subject_id }))
  },
  async link(classId: number, subjectId: number, on: boolean) {
    if (on) await q(sb().from('class_subjects').insert({ class_id: classId, subject_id: subjectId }))
    else await q(sb().from('class_subjects').delete().eq('class_id', classId).eq('subject_id', subjectId))
  },
}

export const subjectsApi = {
  async list(): Promise<SubjectRow[]> {
    const rows = await q<{ id: number; name: string; sort_order: number; status: SubjectRow['status'] }[]>(sb().from('subjects').select('id, name, sort_order, status').order('sort_order').order('name'))
    return rows.map((r) => ({ id: r.id, name: r.name, sortOrder: r.sort_order, status: r.status }))
  },
  async save(s: Partial<SubjectRow> & { name: string }) {
    const body = { name: s.name.trim(), sort_order: s.sortOrder ?? 0, status: s.status ?? 'active' }
    if (s.id) await q(sb().from('subjects').update(body).eq('id', s.id).select('id').single())
    else await q(sb().from('subjects').insert(body))
  },
}

/* ============ الطلاب ============ */
type StudentDb = { id: number; student_code: string; full_name: string; class_id: number | null; status: StudentRow['status']; birth_date: string | null; enrollment_date: string | null; photo_path: string | null; notes: string | null; created_at: string }
const toStudent = (r: StudentDb): StudentRow => ({ id: r.id, code: r.student_code, fullName: r.full_name, classId: r.class_id, status: r.status, birthDate: r.birth_date, enrollmentDate: r.enrollment_date, photoPath: r.photo_path, notes: r.notes, createdAt: r.created_at })
const STUDENT_COLS = 'id, student_code, full_name, class_id, status, birth_date, enrollment_date, photo_path, notes, created_at'

export const studentsApi = {
  async list(): Promise<StudentRow[]> {
    const rows = await q<StudentDb[]>(sb().from('students').select(STUDENT_COLS).not('full_name', 'like', 'طالب افتراضي%').order('full_name'))
    return rows.map(toStudent)
  },
  async get(id: number): Promise<StudentRow | null> {
    const r = await q<StudentDb | null>(sb().from('students').select(STUDENT_COLS).eq('id', id).maybeSingle())
    return r ? toStudent(r) : null
  },
  async create(s: { fullName: string; classId: number | null; birthDate?: string | null; enrollmentDate?: string | null }): Promise<number> {
    const r = await q<{ id: number }>(sb().from('students').insert({
      full_name: s.fullName.trim(), class_id: s.classId, birth_date: s.birthDate || null, enrollment_date: s.enrollmentDate || null,
    }).select('id').single())
    return r.id
  },
  async update(id: number, patch: Partial<Pick<StudentRow, 'fullName' | 'classId' | 'birthDate' | 'enrollmentDate' | 'status' | 'photoPath'>>) {
    const body: Record<string, unknown> = {}
    if (patch.fullName !== undefined) body.full_name = patch.fullName.trim()
    if (patch.classId !== undefined) body.class_id = patch.classId
    if (patch.birthDate !== undefined) body.birth_date = patch.birthDate || null
    if (patch.enrollmentDate !== undefined) body.enrollment_date = patch.enrollmentDate || null
    if (patch.status !== undefined) body.status = patch.status
    if (patch.photoPath !== undefined) body.photo_path = patch.photoPath
    await q(sb().from('students').update(body).eq('id', id).select('id').single())
  },
  async enrollments(studentId: number): Promise<Enrollment[]> {
    const rows = await q<{ id: number; student_id: number; class_id: number; academic_year_id: number | null; start_date: string; end_date: string | null }[]>(
      sb().from('student_enrollments').select('id, student_id, class_id, academic_year_id, start_date, end_date').eq('student_id', studentId).order('created_at', { ascending: false }))
    return rows.map((r) => ({ id: r.id, studentId: r.student_id, classId: r.class_id, yearId: r.academic_year_id, startDate: r.start_date, endDate: r.end_date }))
  },
  async uploadPhoto(studentId: number, file: File) {
    if (file.size > 2 * 1024 * 1024) throw new Error('حجم الصورة يجب ألا يتجاوز ٢ ميغابايت.')
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw new Error('الصيغ المسموحة: JPG أو PNG أو WEBP.')
    const path = `${studentId}/photo-${Date.now()}.${file.type.split('/')[1]}`
    const { error } = await sb().storage.from('student-photos').upload(path, file, { upsert: true, contentType: file.type })
    if (error) throw new Error(friendly(error.message))
    await studentsApi.update(studentId, { photoPath: path })
  },
  async photoUrl(path: string): Promise<string | null> {
    const { data } = await sb().storage.from('student-photos').createSignedUrl(path, 3600)
    return data?.signedUrl ?? null
  },
}

/* ============ التكليفات التدريسية ============ */
type TaDb = { id: number; teacher_id: string; class_id: number; subject_id: number; academic_year_id: number | null; start_date: string; end_date: string | null; is_shared: boolean }
export const teachingApi = {
  async list(includeEnded = false): Promise<TeachingAssignment[]> {
    let query = sb().from('teaching_assignments').select('id, teacher_id, class_id, subject_id, academic_year_id, start_date, end_date, is_shared')
    if (!includeEnded) query = query.is('end_date', null)
    const rows = await q<TaDb[]>(query.order('start_date', { ascending: false }))
    return rows.map((r) => ({ id: r.id, teacherId: r.teacher_id, classId: r.class_id, subjectId: r.subject_id, yearId: r.academic_year_id, startDate: r.start_date, endDate: r.end_date, isShared: r.is_shared }))
  },
  /** يعيد 'shared' إذا كانت المادة مسندة لمعلمة أخرى ويلزم تأكيد التدريس المشترك */
  async add(a: { teacherId: string; classId: number; subjectId: number; shared?: boolean }): Promise<'ok' | 'shared'> {
    const { error } = await sb().from('teaching_assignments').insert({ teacher_id: a.teacherId, class_id: a.classId, subject_id: a.subjectId, is_shared: !!a.shared })
    if (error) {
      if (error.message.includes('SHARED_REQUIRED')) return 'shared'
      throw new Error(friendly(error.message))
    }
    return 'ok'
  },
  async end(id: number) {
    await q(sb().from('teaching_assignments').update({ end_date: new Date().toLocaleDateString('en-CA') }).eq('id', id).select('id').single())
  },
}

/* ============ المشرفون ============ */
export const supervisionApi = {
  async list(includeEnded = false): Promise<SupervisorAssignment[]> {
    let query = sb().from('supervisor_assignments').select('id, supervisor_id, student_id, is_primary, start_date, end_date')
    if (!includeEnded) query = query.is('end_date', null)
    const rows = await q<{ id: number; supervisor_id: string; student_id: number; is_primary: boolean; start_date: string; end_date: string | null }[]>(query.order('start_date', { ascending: false }))
    return rows.map((r) => ({ id: r.id, supervisorId: r.supervisor_id, studentId: r.student_id, isPrimary: r.is_primary, startDate: r.start_date, endDate: r.end_date }))
  },
  async forStudent(studentId: number): Promise<SupervisorAssignment[]> {
    const rows = await q<{ id: number; supervisor_id: string; student_id: number; is_primary: boolean; start_date: string; end_date: string | null }[]>(
      sb().from('supervisor_assignments').select('id, supervisor_id, student_id, is_primary, start_date, end_date').eq('student_id', studentId).order('created_at', { ascending: false }))
    return rows.map((r) => ({ id: r.id, supervisorId: r.supervisor_id, studentId: r.student_id, isPrimary: r.is_primary, startDate: r.start_date, endDate: r.end_date }))
  },
  async assign(supervisorId: string, studentIds: number[]): Promise<number> {
    return q<number>(sb().rpc('assign_students_to_supervisor', { p_supervisor: supervisorId, p_students: studentIds }))
  },
  async end(studentId: number) { await q(sb().rpc('end_supervision', { p_student: studentId })) },
}

/* ============ معلمة المتابعة ============ */
export const followupApi = {
  async list(): Promise<FollowupAssignment[]> {
    const rows = await q<{ id: number; followup_id: string; class_id: number | null; student_id: number | null; start_date: string; end_date: string | null }[]>(
      sb().from('followup_assignments').select('id, followup_id, class_id, student_id, start_date, end_date').is('end_date', null))
    return rows.map((r) => ({ id: r.id, followupId: r.followup_id, classId: r.class_id, studentId: r.student_id, startDate: r.start_date, endDate: r.end_date }))
  },
  async add(followupId: string, target: { classId?: number; studentId?: number }) {
    await q(sb().from('followup_assignments').insert({ followup_id: followupId, class_id: target.classId ?? null, student_id: target.studentId ?? null }))
  },
  async end(id: number) {
    await q(sb().from('followup_assignments').update({ end_date: new Date().toLocaleDateString('en-CA') }).eq('id', id).select('id').single())
  },
}

/* ============ المؤشرات والسجل ============ */
export const overviewApi = {
  async get(): Promise<Overview> { return q<Overview>(sb().rpc('admin_overview')) },
}

export const auditApi = {
  async list(limit = 200): Promise<AuditEntry[]> {
    const rows = await q<{ id: number; actor_id: string | null; action: string; entity: string; entity_id: string | null; changes: Record<string, unknown> | null; created_at: string }[]>(
      sb().from('audit_log').select('id, actor_id, action, entity, entity_id, changes, created_at').order('created_at', { ascending: false }).limit(limit))
    return rows.map((r) => ({ id: r.id, actorId: r.actor_id, action: r.action, entity: r.entity, entityId: r.entity_id, changes: r.changes, createdAt: r.created_at }))
  },
}

/* ============ أدوات عرض ============ */
export const STUDENT_STATUS: Record<StudentRow['status'], { label: string; tone: 'ok' | 'neutral' | 'warn' }> = {
  active: { label: 'نشط', tone: 'ok' }, inactive: { label: 'غير نشط', tone: 'warn' }, archived: { label: 'مؤرشف', tone: 'neutral' },
}

export function byId<T extends { id: number | string }>(rows: T[]): Map<T['id'], T> {
  return new Map(rows.map((r) => [r.id, r]))
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })
}
