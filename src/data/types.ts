/**
 * نموذج البيانات المستقبلي لنظام أكاديمية بنان.
 * هذه الأنواع هي العقد بين الواجهة وطبقة البيانات،
 * ويجب أن تطابق جداول قاعدة البيانات عند ربطها (مثل Supabase/PostgreSQL).
 */

export type RoleId = 'admin' | 'assistant' | 'teacher' | 'supervisor' | 'followup'

export type ID = string
export type ISODate = string // YYYY-MM-DD
export type ISODateTime = string

/** المستخدمون والأدوار — الدور يُحدَّد من الإدارة فقط ولا يملك المستخدم تغييره */
export interface User {
  id: ID
  fullName: string
  email: string
  role: RoleId
  title?: string
  active: boolean
  createdAt: ISODateTime
  username?: string
  /** يلزم تغيير كلمة المرور المؤقتة قبل استخدام النظام */
  mustChange?: boolean
}

export interface Subject {
  id: ID
  name: string
}

export interface SchoolClass {
  id: ID
  name: string // مثل: الأولى، الثانية، الثالث (أ)
  gradeLevel: number
  section?: string
  homeroomTeacherId?: ID
}

export interface Student {
  id: ID
  fullName: string
  classId: ID
  active: boolean
}

export interface Teacher {
  userId: ID
  subjectIds: ID[]
  workDays: number[] // 0 = الأحد ... 4 = الخميس
}

export interface Supervisor {
  userId: ID
}

/** إسناد معلمة إلى مادة في صف */
export interface TeacherAssignment {
  id: ID
  teacherId: ID
  classId: ID
  subjectId: ID
}

/** إسناد طالب إلى مشرف — أساس تقييد وصول المشرف إلى طلابه فقط */
export interface SupervisorAssignment {
  id: ID
  supervisorId: ID
  studentId: ID
}

export type HomeworkStatus = 'assigned' | 'submitted' | 'late' | 'missing'

export interface Homework {
  id: ID
  classId: ID
  subjectId: ID
  teacherId: ID
  title: string
  dueDate: ISODate
}

export interface HomeworkSubmission {
  homeworkId: ID
  studentId: ID
  status: HomeworkStatus
}

export type ExamType = 'daily' | 'twoMonth' | 'final' | 'retake'

export interface Examination {
  id: ID
  classId: ID
  subjectId: ID
  teacherId: ID
  type: ExamType
  date: ISODate
  title: string
}

export type AssessmentType = 'dailyExam' | 'worksheet' | 'dictation' | 'recitation' | 'quiz' | 'twoMonthExam' | 'finalExam'

/** العلامة الخام تُخزَّن كما هي: العلامة المحصَّلة من العلامة الكلية */
export interface Grade {
  id: ID
  studentId: ID
  subjectId: ID
  assessmentType: AssessmentType
  examinationId?: ID
  score: number
  maxScore: number
  recordedBy: ID
  recordedAt: ISODateTime
  seenBySupervisorAt?: ISODateTime
}

export type NoteAuthorRole = 'teacher' | 'supervisor' | 'followup'
export type NotePriority = 'normal' | 'followUp' | 'escalate'

export interface AcademicNote {
  id: ID
  studentId: ID
  authorId: ID
  authorRole: NoteAuthorRole
  date: ISODate
  text: string
  priority: NotePriority
  resolved: boolean
}

export interface FollowUpRecord {
  id: ID
  followupTeacherId: ID
  classId?: ID
  studentId?: ID
  date: ISODate
  summary: string
  /** تقارير الإدارة سرية: لا تظهر إلا لمعلمة المتابعة والإدارة */
  confidential: boolean
}

export interface TimetableSlot {
  id: ID
  classId: ID
  subjectId: ID
  teacherId: ID
  day: number // 0..4
  period: number // 1..6
}

export type NotificationKind = 'info' | 'task' | 'alert' | 'success'

export interface AppNotification {
  id: ID
  userId: ID
  kind: NotificationKind
  title: string
  body?: string
  createdAt: ISODateTime
  read: boolean
}

export interface AttendanceRecord {
  id: ID
  userId: ID
  date: ISODate
  checkIn?: ISODateTime
  checkOut?: ISODateTime
  lateMinutes: number
}

/** صف حساب للإدارة — role = 'pending' لمن ينتظر تحديد الصلاحية */
export interface ProfileRow {
  id: ID
  fullName: string
  phone?: string | null
  role: RoleId | 'pending'
  active: boolean
  createdAt: ISODateTime
}

export interface FollowUpReport {
  id: ID
  title: string
  body: string
  status: 'new' | 'seen' | 'closed'
  createdAt: ISODateTime
}
