/** خطة الامتحان: الأنواع والمواعيد، مشترك بين شاشة الطالب وشاشات الطاقم. الخادم: دالة exam-plan */
export interface ExHead { id: number; class: number; unit: number; subj: string; title: string; day: string; parts: { id: number; title: string }[] }
/** خطوة كما يراها الطاقم. res نتيجة الاختبار المبدئي بالكلام، بلا علامة */
export interface ExStep { id: string; s: number; k: 'do' | 'test' | 'mix'; t: string; st: 'done' | 'now' | 'later'; secs?: number | null; res?: 'first' | 'after' | 'stuck' | 'fix' | null; ideas?: string[] }
export interface ExKid { plan: number; student: number; name: string; n: number; ok: number; steps: ExStep[] }
const N = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])
/** كم يومًا بقي للامتحان. ١: ليلة الامتحان، فيصير التحضير أول مهام اليوم وشرطًا */
export function daysTo(d: string): number { const t = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hebron' }); return Math.round((Date.parse(d + 'T12:00:00Z') - Date.parse(t + 'T12:00:00Z')) / 86400_000) }
/** «غدًا»، «بعد يومين»… */
export function inDays(d: string): string {
  const n = daysTo(d)
  return n <= 0 ? 'اليوم' : n === 1 ? 'غدًا' : n === 2 ? 'بعد يومين' : `بعد ${N(n)} ${n < 11 ? 'أيام' : 'يومًا'}`
}
export const dayName = (d: string) => { const x = new Date(d + 'T12:00:00'); return `${x.toLocaleDateString('ar', { weekday: 'long' })} ${N(x.getDate())}/${N(x.getMonth() + 1)}` }
