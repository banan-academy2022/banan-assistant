import type { RoleId } from '../data/types'

export interface RoleDef {
  id: RoleId
  label: string
  /** عنوان اللوحة */
  dashboardTitle: string
  /** الوحدات الظاهرة كبطاقات رئيسية بالترتيب المعتمد */
  modules: string[]
}

export const ROLES: Record<RoleId, RoleDef> = {
  admin: {
    id: 'admin',
    label: 'الإدارة',
    dashboardTitle: 'لوحة الإدارة',
    modules: [
      'students', 'staff', 'supervisors', 'homework', 'exams', 'timetable', 'teacherNotes',
      'supervisorNotes', 'followupReports', 'calendar', 'reports', 'materials', 'library', 'backups', 'settings',
    ],
  },
  teacher: {
    id: 'teacher',
    label: 'المعلمة',
    dashboardTitle: 'لوحة المعلمة',
    modules: ['myClasses', 'materials', 'homework', 'exams', 'studentNotes', 'supervisorNotes', 'mySchedule', 'smartLibrary'],
  },
  supervisor: {
    id: 'supervisor',
    label: 'المشرف',
    dashboardTitle: 'لوحة المشرف',
    modules: ['myStudents', 'homework', 'upcomingExams', 'results', 'teacherNotes', 'academicFollowup'],
  },
  assistant: {
    id: 'assistant',
    label: 'المساعد الأكاديمي',
    dashboardTitle: 'لوحة المساعد الأكاديمي',
    modules: ['students', 'staffFollowup', 'materials', 'homework', 'exams', 'retakes', 'timetable', 'calendar', 'academicReports'],
  },
  followup: {
    id: 'followup',
    label: 'معلمة المتابعة',
    dashboardTitle: 'لوحة معلمة المتابعة',
    modules: ['followClasses', 'followStudents', 'followHomework', 'followExams', 'followLog', 'adminReports'],
  },
}
