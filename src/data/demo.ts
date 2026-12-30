/**
 * بيانات تجريبية للمعاينة فقط.
 * لا تمثل طلاب الأكاديمية أو طاقمها أو إحصاءاتها الحقيقية.
 * تُحذف عند ربط قاعدة البيانات.
 */
import type {
  AcademicNote, AppNotification, Examination, Homework, HomeworkSubmission, SchoolClass,
  Student, Subject, SupervisorAssignment, TeacherAssignment, TimetableSlot, User,
} from './types'
import { addDays, todayISO } from '../lib/dates'

const t = todayISO()
const now = new Date().toISOString()

export const DEMO_PASSWORD = 'demo1234'

export const demoUsers: User[] = [
  { id: 'u-admin', fullName: 'حساب الإدارة التجريبي', email: 'admin@demo.banan', username: 'admin', role: 'admin', title: 'مدير الأكاديمية', active: true, createdAt: now },
  { id: 'u-assistant', fullName: 'حساب المساعد الأكاديمي التجريبي', email: 'assistant@demo.banan', role: 'assistant', title: 'المساعد الأكاديمي', active: true, createdAt: now },
  { id: 'u-teacher', fullName: 'حساب المعلمة التجريبي', email: 'teacher@demo.banan', role: 'teacher', title: 'معلمة رياضيات', active: true, createdAt: now },
  { id: 'u-supervisor', fullName: 'حساب المشرف التجريبي', email: 'supervisor@demo.banan', role: 'supervisor', title: 'مشرف طلاب', active: true, createdAt: now },
  { id: 'u-followup', fullName: 'حساب معلمة المتابعة التجريبي', email: 'followup@demo.banan', role: 'followup', title: 'معلمة المتابعة', active: true, createdAt: now },
  // حسابات إضافية لاحتساب أعداد الطاقم في المعاينة
  { id: 'u-t2', fullName: 'معلمة تجريبية ٢', email: 't2@demo.banan', role: 'teacher', active: true, createdAt: now },
  { id: 'u-t3', fullName: 'معلمة تجريبية ٣', email: 't3@demo.banan', role: 'teacher', active: true, createdAt: now },
  { id: 'u-s2', fullName: 'مشرف تجريبي ٢', email: 's2@demo.banan', role: 'supervisor', active: true, createdAt: now },
]

export const demoSubjects: Subject[] = [
  { id: 'sub-ar', name: 'اللغة العربية' },
  { id: 'sub-math', name: 'الرياضيات' },
  { id: 'sub-sci', name: 'العلوم' },
  { id: 'sub-en', name: 'اللغة الإنجليزية' },
]

export const demoClasses: SchoolClass[] = [
  { id: 'c-a', name: 'صف تجريبي (أ)', gradeLevel: 3, section: 'أ' },
  { id: 'c-b', name: 'صف تجريبي (ب)', gradeLevel: 3, section: 'ب' },
  { id: 'c-c', name: 'صف تجريبي (ج)', gradeLevel: 4 },
  { id: 'c-d', name: 'صف تجريبي (د)', gradeLevel: 5 },
]

const arabicDigits = (n: number) => n.toLocaleString('ar-EG')

export const demoStudents: Student[] = Array.from({ length: 16 }, (_, i) => ({
  id: `st-${i + 1}`,
  fullName: `طالب تجريبي ${arabicDigits(i + 1)}`,
  classId: demoClasses[i % demoClasses.length].id,
  active: true,
}))

export const demoTeacherAssignments: TeacherAssignment[] = [
  { id: 'ta-1', teacherId: 'u-teacher', classId: 'c-a', subjectId: 'sub-math' },
  { id: 'ta-2', teacherId: 'u-teacher', classId: 'c-b', subjectId: 'sub-math' },
  { id: 'ta-3', teacherId: 'u-t2', classId: 'c-a', subjectId: 'sub-ar' },
  { id: 'ta-4', teacherId: 'u-t3', classId: 'c-c', subjectId: 'sub-sci' },
]

/** المشرف التجريبي مسند إليه ٦ طلاب من صفوف مختلفة */
export const demoSupervisorAssignments: SupervisorAssignment[] = ['st-1', 'st-2', 'st-5', 'st-7', 'st-11', 'st-16'].map(
  (studentId, i) => ({ id: `sa-${i}`, supervisorId: 'u-supervisor', studentId }),
)

export const demoHomework: Homework[] = [
  { id: 'hw-1', classId: 'c-a', subjectId: 'sub-math', teacherId: 'u-teacher', title: 'تمارين الضرب', dueDate: addDays(t, -1) },
  { id: 'hw-2', classId: 'c-b', subjectId: 'sub-math', teacherId: 'u-teacher', title: 'مسائل كلامية', dueDate: addDays(t, 1) },
  { id: 'hw-3', classId: 'c-a', subjectId: 'sub-ar', teacherId: 'u-t2', title: 'كتابة فقرة', dueDate: t },
  { id: 'hw-4', classId: 'c-c', subjectId: 'sub-sci', teacherId: 'u-t3', title: 'ورقة عمل النباتات', dueDate: addDays(t, -2) },
]

export const demoSubmissions: HomeworkSubmission[] = [
  { homeworkId: 'hw-1', studentId: 'st-1', status: 'missing' },
  { homeworkId: 'hw-1', studentId: 'st-5', status: 'submitted' },
  { homeworkId: 'hw-1', studentId: 'st-9', status: 'late' },
  { homeworkId: 'hw-4', studentId: 'st-3', status: 'missing' },
  { homeworkId: 'hw-4', studentId: 'st-7', status: 'missing' },
  { homeworkId: 'hw-3', studentId: 'st-13', status: 'submitted' },
]

export const demoExams: Examination[] = [
  { id: 'ex-1', classId: 'c-a', subjectId: 'sub-math', teacherId: 'u-teacher', type: 'daily', date: addDays(t, 1), title: 'امتحان يومي — الضرب' },
  { id: 'ex-2', classId: 'c-b', subjectId: 'sub-en', teacherId: 'u-t2', type: 'twoMonth', date: addDays(t, 3), title: 'امتحان الشهرين' },
  { id: 'ex-3', classId: 'c-d', subjectId: 'sub-sci', teacherId: 'u-t3', type: 'daily', date: addDays(t, 2), title: 'امتحان يومي — المادة' },
  { id: 'ex-4', classId: 'c-c', subjectId: 'sub-ar', teacherId: 'u-t2', type: 'retake', date: addDays(t, 5), title: 'إعادة امتحان' },
]

export const demoNotes: AcademicNote[] = [
  { id: 'n-1', studentId: 'st-1', authorId: 'u-teacher', authorRole: 'teacher', date: t, text: 'يحتاج إلى دعم في جدول الضرب.', priority: 'followUp', resolved: false },
  { id: 'n-2', studentId: 'st-7', authorId: 'u-t3', authorRole: 'teacher', date: addDays(t, -1), text: 'لم يُحضر أدواته لليوم الثاني.', priority: 'normal', resolved: false },
  { id: 'n-3', studentId: 'st-11', authorId: 'u-supervisor', authorRole: 'supervisor', date: addDays(t, -2), text: 'تحسن ملحوظ في الانضباط.', priority: 'normal', resolved: true },
  { id: 'n-4', studentId: 'st-3', authorId: 'u-t2', authorRole: 'teacher', date: t, text: 'تكرار عدم تسليم الواجبات.', priority: 'escalate', resolved: false },
]

export const demoNotifications: AppNotification[] = [
  { id: 'nt-1', userId: '*', kind: 'info', title: 'هذه نسخة تجريبية', body: 'البيانات المعروضة للمعاينة فقط.', createdAt: now, read: false },
  { id: 'nt-2', userId: 'u-admin', kind: 'alert', title: 'ملاحظة تحتاج تصعيدًا', body: 'ملاحظة معلمة مصنفة «تصعيد».', createdAt: now, read: false },
  { id: 'nt-3', userId: 'u-teacher', kind: 'task', title: 'تذكير برفع خطة الأسبوع القادم', createdAt: now, read: false },
  { id: 'nt-4', userId: 'u-supervisor', kind: 'task', title: 'نتائج جديدة بانتظار الاطلاع', createdAt: now, read: false },
  { id: 'nt-5', userId: 'u-followup', kind: 'info', title: 'تقرير الإدارة الشهري مستحق قريبًا', createdAt: now, read: true },
  { id: 'nt-6', userId: 'u-assistant', kind: 'task', title: 'امتحان إعادة يحتاج جدولة', createdAt: now, read: false },
]

const PERIOD_SUBJECTS = ['sub-math', 'sub-ar', 'sub-sci', 'sub-en']
export const demoTimetable: TimetableSlot[] = demoClasses.flatMap((c, ci) =>
  Array.from({ length: 5 }, (_, day) =>
    Array.from({ length: 6 }, (_, p) => {
      const subjectId = PERIOD_SUBJECTS[(day + p + ci) % 4]
      const teacherId = subjectId === 'sub-math' && (c.id === 'c-a' || c.id === 'c-b') ? 'u-teacher' : 'u-t2'
      return { id: `tt-${c.id}-${day}-${p}`, classId: c.id, subjectId, teacherId, day, period: p + 1 }
    }),
  ).flat(),
)
