/** أدوات التاريخ — تعتمد التاريخ المحلي وليس UTC */
export function todayISO(d = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(iso: string, n: number): string {
  const d = parseLocal(iso)
  d.setDate(d.getDate() + n)
  return todayISO(d)
}

export function daysFromToday(iso: string): number {
  const ms = parseLocal(iso).getTime() - parseLocal(todayISO()).getTime()
  return Math.round(ms / 86400000)
}

export function relativeDay(iso: string): string {
  const n = daysFromToday(iso)
  if (n === 0) return 'اليوم'
  if (n === 1) return 'غدًا'
  if (n === -1) return 'أمس'
  if (n > 1) return `بعد ${n.toLocaleString('ar-EG')} أيام`
  return `منذ ${Math.abs(n).toLocaleString('ar-EG')} أيام`
}

export function formatLongDate(d = new Date()): string {
  return d.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

export function formatTime(d: Date): string {
  return d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })
}

export const WEEK_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس']

export const num = (n: number) => n.toLocaleString('ar-EG')
