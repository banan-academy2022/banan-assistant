/** التشخيص بالمهارات: تصنيف مهارات اللغة العربية، وتجميع نتائج الطلاب حسب المهارة. */
import type { Q } from './grade'

/** مسار «المهارات الأساسية» (علاج وإثراء): مستقل عن الكتب والمواد */
export const CORE_SKILLS: { domain: string; icon: string; skills: string[] }[] = [
  { domain: 'فهم المقروء', icon: '📖', skills: ['الفهم الحرفي', 'الاستنتاج', 'الفكرة الرئيسة', 'المفردات في السياق', 'ترتيب الأحداث', 'إبداء الرأي'] },
  { domain: 'الثروة اللغوية', icon: '💬', skills: ['المترادف', 'الضد', 'معنى الكلمة من السياق', 'الجذر والمشتقات', 'الحقول المعجمية', 'المفرد والجمع'] },
  { domain: 'الإملاء', icon: '✍️', skills: ['همزة أول الكلمة', 'الهمزة المتوسطة', 'الهمزة المتطرفة', 'التاء المربوطة والمفتوحة', 'الألف اللينة', 'اللام الشمسية والقمرية', 'التنوين', 'المد', 'حروف تُكتب ولا تُلفظ'] },
  { domain: 'الكتابة والتعبير', icon: '📝', skills: ['ترتيب الجملة', 'أدوات الربط', 'علامات الترقيم', 'توسيع الجملة', 'اختيار الكلمة المناسبة'] },
  { domain: 'الحساب', icon: '🔢', skills: ['القيمة المنزلية', 'الجمع مع الحمل', 'الطرح مع الاستلاف', 'حقائق الضرب', 'القسمة', 'الكسور البسيطة', 'المسائل الكلامية', 'الحساب الذهني'] },
]
/** للتوافق مع ما سبق */
export const ARABIC_SKILLS = CORE_SKILLS
const DOMAIN = new Map(ARABIC_SKILLS.flatMap((d) => d.skills.map((s) => [s, d.domain] as const)))
/** المهارة قد تأتي «المجال: المهارة» من الاقتراح الآلي */
export function splitSkill(label: string): { domain: string; skill: string } {
  const m = label.match(/^(.+?)\s*[:：]\s*(.+)$/)
  if (m) return { domain: m[1].trim(), skill: m[2].trim() }
  return { domain: DOMAIN.get(label) ?? 'المهارات', skill: label }
}

export interface Score { got: number; of: number }
export const pctOf = (s?: Score) => (s && s.of > 0 ? Math.round((s.got / s.of) * 100) : null)
export const tone = (p: number | null) => (p == null ? '' : p >= 80 ? 'hi' : p >= 50 ? 'mid' : 'lo')

type Sub = { studentId: number; submittedAt: string | null; detail: Record<string, { ok: boolean | null; got: number; of: number }> | null }

/** يجمع علامات كل طالب لكل مهارة من تسليمات مهمة واحدة أو عدة مهام */
export function aggregate(items: { qs: Q[]; subs: Sub[] }[]) {
  const skills: string[] = []
  const per = new Map<number, Map<string, Score>>()
  const cls = new Map<string, Score>()
  const add = (m: Map<string, Score>, k: string, got: number, of: number) => { const v = m.get(k) ?? { got: 0, of: 0 }; v.got += got; v.of += of; m.set(k, v) }
  for (const { qs, subs } of items) {
    const skillOf = new Map(qs.filter((q) => q.skill && q.type !== 'short').map((q) => [q.id, q.skill!]))
    for (const q of qs) if (q.skill && q.type !== 'short' && !skills.includes(q.skill)) skills.push(q.skill)
    for (const s of subs) {
      if (!s.submittedAt || !s.detail) continue
      const m = per.get(s.studentId) ?? new Map<string, Score>()
      for (const [id, r] of Object.entries(s.detail)) {
        const k = skillOf.get(id)
        if (!k || r.ok === null) continue
        add(m, k, Number(r.got) || 0, Number(r.of) || 0)
        add(cls, k, Number(r.got) || 0, Number(r.of) || 0)
      }
      per.set(s.studentId, m)
    }
  }
  // ترتيب المهارات حسب المجال
  const order = (k: string) => { const d = splitSkill(k).domain; const i = ARABIC_SKILLS.findIndex((x) => x.domain === d); return i < 0 ? 99 : i }
  skills.sort((a, b) => order(a) - order(b))
  return { skills, per, cls }
}

/** نقاط القوة والضعف لطالب: الضعف أقل من ٦٠٪، والقوة ٨٠٪ فأكثر */
export function profile(m: Map<string, Score> | undefined) {
  const rows = [...(m ?? new Map()).entries()].map(([k, v]) => ({ k, p: pctOf(v)!, n: v.of })).filter((r) => r.p != null)
  return {
    weak: rows.filter((r) => r.p < 60).sort((a, b) => a.p - b.p),
    strong: rows.filter((r) => r.p >= 80).sort((a, b) => b.p - a.p),
    mid: rows.filter((r) => r.p >= 60 && r.p < 80),
  }
}
