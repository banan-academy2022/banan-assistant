import { supabase } from '../../lib/supabase'
import { CloudOff } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import {
  accounts, academic, classesApi, studentsApi, subjectsApi, supervisionApi, teachingApi,
} from '../../data/api'
import type {
  AcademicYear, ClassRow, StaffName, StudentRow, SubjectRow, SupervisorAssignment, TeachingAssignment,
} from '../../data/api'
import { isLive } from '../../lib/supabase'
import { EmptyState, Toast } from '../../components/ui'

/** كل البيانات الأكاديمية الأساسية؛ قاعدة البيانات تعيد لكل مستخدم ما يحق له فقط */
export interface AcademicData {
  classes: ClassRow[]
  subjects: SubjectRow[]
  students: StudentRow[]
  links: { classId: number; subjectId: number }[]
  teaching: TeachingAssignment[]
  supervision: SupervisorAssignment[]
  staff: StaffName[]
  years: AcademicYear[]
}

/** الصف التجريبي مؤرشف ومخفي عن الجميع، ويظهر نشطًا لمعلمته التجريبية وحدها */
export async function withDemo<C extends { id: number; name: string; status: string }>(classes: C[], teaching: { teacherId: string; classId: number; endDate?: string | null }[]): Promise<C[]> {
  if (!supabase || !classes.some((c) => c.status !== 'active' && c.name.includes('(تجريبي)'))) return classes
  const { data } = await supabase.auth.getSession(), me = data.session?.user.id
  return classes.map((c) => (c.status !== 'active' && c.name.includes('(تجريبي)') && teaching.some((t) => t.teacherId === me && t.classId === c.id && !t.endDate) ? { ...c, status: 'active' } : c))
}
export async function loadAcademic(): Promise<AcademicData> {
  const [classes, subjects, students, links, teaching, supervision, staff, years] = await Promise.all([
    classesApi.list(), subjectsApi.list(), studentsApi.list(), classesApi.links(), teachingApi.list(),
    supervisionApi.list(), accounts.staffNames(), academic.years(),
  ])
  return { classes: await withDemo(classes, teaching), subjects, students, links, teaching, supervision, staff, years }
}

/** تحميل مع إعادة تحميل يدوية بعد كل تعديل */
export function useLoader<T>(fn: () => Promise<T>) {
  const [data, setData] = useState<T | undefined>()
  const [error, setError] = useState<string>()
  const [loading, setLoading] = useState(true)
  const reload = useCallback(async () => {
    setError(undefined)
    try {
      setData(await fn())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'تعذّر التحميل')
    } finally {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => {
    reload()
  }, [reload])
  return { data, error, loading, reload }
}

/** رسالة قصيرة تختفي تلقائيًا */
export function useToast() {
  const [t, setT] = useState<{ msg: string; tone: 'ok' | 'danger' } | null>(null)
  useEffect(() => {
    if (!t) return
    const id = setTimeout(() => setT(null), 3200)
    return () => clearTimeout(id)
  }, [t])
  const node = t ? <Toast message={t.msg} tone={t.tone} onClose={() => setT(null)} /> : null
  return { node, ok: (msg: string) => setT({ msg, tone: 'ok' }), fail: (e: unknown) => setT({ msg: e instanceof Error ? e.message : String(e), tone: 'danger' }) }
}

export function LiveOnly({ children }: { children: ReactNode }) {
  if (isLive) return <>{children}</>
  return (
    <EmptyState icon={CloudOff} title="تعمل في النسخة المتصلة فقط"
      text="هذه الوحدة تحفظ بيانات حقيقية في قاعدة البيانات، لذلك لا تعمل في نسخة المعاينة التجريبية." />
  )
}

export const nameOf = (staff: StaffName[], id: string | null | undefined) => staff.find((s) => s.id === id)?.fullName ?? '—'

/** تجميع حسب الصف بترتيب الصفوف، مع مجموعة «دون صف» */
export function groupByClass<T>(items: T[], classOf: (t: T) => number | null, classes: ClassRow[]) {
  const groups: { key: string; title: string; items: T[] }[] = []
  const none = items.filter((i) => classOf(i) == null)
  if (none.length) groups.push({ key: 'none', title: 'دون صف', items: none })
  for (const c of classes) {
    const list = items.filter((i) => classOf(i) === c.id)
    if (list.length) groups.push({ key: String(c.id), title: c.name, items: list })
  }
  return groups
}

export const GRADE_OPTIONS = [
  { value: 0, label: 'التأسيس / ما قبل الأول' },
  ...Array.from({ length: 12 }, (_, i) => ({ value: i + 1, label: `المستوى ${(i + 1).toLocaleString('ar-EG')}` })),
]

export const today = () => new Date().toLocaleDateString('en-CA')

/** تطبيع الأسماء العربية لاكتشاف التكرار المحتمل */
export function normalizeName(s: string) {
  return s.trim().replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ')
}
