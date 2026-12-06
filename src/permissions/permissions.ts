import type { RoleId } from '../data/types'

/**
 * كتالوج الصلاحيات: وحدة × إجراء (عرض، إضافة، تعديل، اعتماد، أرشفة).
 * المصدر الفعلي للصلاحيات في الوضع الحقيقي هو قاعدة البيانات (role_permissions + user_permissions)
 * وتُفرض هناك بسياسات RLS. ما في الواجهة هنا للعرض والتنظيم فقط.
 */
export type Action = 'view' | 'add' | 'edit' | 'approve' | 'archive'

export const ACTION_LABELS: Record<Action, string> = {
  view: 'العرض', add: 'الإضافة', edit: 'التعديل', approve: 'الاعتماد', archive: 'الأرشفة',
}

export interface PermModule {
  key: string
  label: string
  actions: Action[]
  /** صلاحيات حساسة لا تُمنح إلا بقرار صريح */
  sensitive?: boolean
}

export const PERMISSION_MODULES: PermModule[] = [
  { key: 'students', label: 'الطلاب', actions: ['view', 'add', 'edit', 'archive'] },
  { key: 'classes', label: 'الصفوف', actions: ['view', 'add', 'edit', 'archive'] },
  { key: 'subjects', label: 'المواد الدراسية', actions: ['view', 'add', 'edit', 'archive'] },
  { key: 'staff', label: 'متابعة المعلمات والطاقم', actions: ['view'] },
  { key: 'assignments', label: 'التكليفات التدريسية', actions: ['view', 'add', 'edit'] },
  { key: 'supervision', label: 'إسناد الطلاب للمشرفين', actions: ['view', 'edit'] },
  { key: 'followup_assign', label: 'تكليفات معلمة المتابعة', actions: ['edit'], sensitive: true },
  { key: 'academic_settings', label: 'الإعدادات الأكاديمية', actions: ['edit'], sensitive: true },
  { key: 'homework', label: 'الواجبات والمهام', actions: ['view', 'add', 'edit', 'approve'] },
  { key: 'exams', label: 'الامتحانات والعلامات', actions: ['view', 'add', 'edit', 'approve'] },
  { key: 'timetable', label: 'الجداول الدراسية', actions: ['view', 'edit'] },
  { key: 'calendar', label: 'التقويم الأكاديمي', actions: ['view', 'edit'] },
  { key: 'reports', label: 'التقارير الأكاديمية', actions: ['view'] },
  { key: 'library', label: 'المكتبة الذكية', actions: ['view', 'add'] },
  { key: 'users', label: 'الحسابات', actions: ['view', 'add', 'edit'], sensitive: true },
  { key: 'audit', label: 'سجل العمليات', actions: ['view'], sensitive: true },
]

export type Permission = string

export const ALL_PERMISSIONS: Permission[] = PERMISSION_MODULES.flatMap((m) => m.actions.map((a) => `${m.key}.${a}`))

/** الأدوار القابلة لضبط صلاحياتها من الإدارة (الإدارة نفسها تملك كل شيء) */
export const CONFIGURABLE_ROLES: RoleId[] = ['assistant', 'followup', 'supervisor', 'teacher']

/** صلاحيات افتراضية للوضع التجريبي فقط (تطابق القيم المبدئية في قاعدة البيانات) */
const DEMO_DEFAULTS: Record<RoleId, Permission[]> = {
  admin: ALL_PERMISSIONS,
  assistant: ['students.view', 'classes.view', 'subjects.view', 'staff.view', 'assignments.view', 'supervision.view',
    'reports.view', 'timetable.view', 'timetable.edit', 'exams.view', 'homework.view', 'calendar.view'],
  teacher: ['homework.view', 'homework.add', 'homework.edit', 'exams.view', 'exams.add', 'timetable.view', 'library.view'],
  supervisor: ['homework.view', 'exams.view'],
  followup: ['homework.view', 'exams.view'],
}

export function demoPermissions(role: RoleId): Set<Permission> {
  return new Set(DEMO_DEFAULTS[role])
}

export function can(perms: Set<Permission>, needed?: Permission | Permission[]): boolean {
  if (!needed) return true
  const list = Array.isArray(needed) ? needed : [needed]
  return list.some((p) => perms.has(p))
}
