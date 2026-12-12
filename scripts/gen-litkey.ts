// يولّد مفتاح الإجابات (بصمات) لدالة الخادم lit من src/features/lit/bank.ts — شغّله بعد أي تعديل على البنك:
// npx tsx scripts/gen-litkey.ts
import { writeFileSync } from 'node:fs'
import { READ, SPEED, SPELL, XSETS, VOCAB, STEPS, PROMPTS, PROMPT_REQ, MASTER_STARS, MASTER_MARK } from '../src/features/lit/bank'
import { LEVELS, LTASKS, L_PASS_SETS, L_PRACT_PASS, L_TEST_PASS } from '../src/features/lit/levels'
import { NZ } from '../src/features/lit/journey'
import { JSKILLS, JPRACT, JTEST, JPRACT_PASS, JTEST_PASS, JBOX_DAYS } from '../src/features/lit/journey'
// بصمة FNV-1a للنصوص حتى يبقى الملف صغيرًا (الخادم لا يحتاج النصّ نفسه، والموقع يعرض الصواب من بنكه)
const H = (x: string) => { let h = 0x811c9dc5; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 } return h.toString(36) }
const nf = (x: string) => x.normalize('NFC').trim()
const strip = (s: string) => String(s ?? '').normalize('NFC').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[.,،؛:!?؟«»"'()\-]/g, ' ').replace(/\s+/g, ' ').trim()
const K: Record<string, string | number> = {} // 'e:hash' مطابقة، 's:hash' بعد حذف التشكيل، رقم = موضع، 'a:hash' ترتيب
const COUNT: Record<string, number> = {}
const SKILL: Record<string, string> = {}
const E = (x: string) => 'e:' + H(nf(x)), A = (xs: string[]) => 'a:' + H(xs.map(nf).join('\u0001'))
for (const p of READ) { COUNT[p.id] = p.q.length; p.q.forEach((q, i) => { K[`${p.id}-${i}`] = E(q.o[0]); SKILL[`${p.id}-${i}`] = q.s }) }
for (const p of SPEED) { COUNT[p.id] = p.q.length; p.q.forEach((q, i) => { K[`${p.id}-${i}`] = E(q.o[0]) }) }
for (const s of SPELL) { COUNT[s.id] = s.items.length; for (const it of s.items) K[it.id] = it.t === 'choose' ? E(it.o[0]) : it.t === 'write' ? 's:' + H(strip(it.a)) : it.x }
for (const x of [...XSETS, ...VOCAB]) { COUNT[x.id] = x.items.length; for (const it of x.items) K[it.id] = it.t === 'mcq' ? E(it.o[0]) : it.t === 'odd' ? it.x : A(it.t === 'order' ? it.s : it.a) }
// 🧭 رحلة المهارات: JP عدد أسئلة كلّ درجة، JL عدد درجات كلّ مهارة
const JP: Record<string, number> = {}, JL: Record<string, number> = {}, JT: Record<string, Record<number, string>> = {}
for (const sk of JSKILLS) { JL[sk.id] = sk.levels.length; if (sk.tasks) JT[sk.id] = sk.tasks; for (const l of sk.levels) { JP[`${sk.id}${l.n}`] = l.items.length; for (const it of l.items) K[it.id] = it.t === 'odd' ? it.x : it.t === 'order' ? A(it.s) : it.t === 'gap' ? A(it.a) : E(it.o[0]) } }
const TEXT: Record<string, string> = Object.fromEntries(SPEED.map((p) => [p.id, p.text]))
// 🏆 مستويات لغتي: LS[قسم+مستوى] = { p: مجموعات التدريب, t: الاختبار, task: مهمّة الكتابة }
const LS: Record<string, { p: string[][]; t: string[]; tasks?: string[]; aloud?: { p: string; w: number; acc: number } }> = {}, LSECS: Record<number, string[]> = {}
// 'k:{m,kw}' سؤال مفتوح (حدّ أدنى للكلمات + كلمات الدليل)، 'n:hash,hash' أجوبة مقبولة بعد التطبيع، 's:hash' إملاء
const KEY_OF = (it: { t: string; x?: number; s?: string[]; a?: string[] | string; o?: string[]; min?: number; kw?: string[][] }) =>
  it.t === 'odd' ? it.x! : it.t === 'order' ? A(it.s!) : it.t === 'gap' ? A(it.a as string[]) : it.t === 'open' ? 'k:' + JSON.stringify({ m: it.min, kw: it.kw!.map((g) => g.map(NZ)) })
    : it.t === 'rw' || it.t === 'ext' ? 'n:' + (it.a as string[]).map((x) => H(NZ(x))).join(',') : it.t === 'dict' ? 's:' + H(strip(it.a as string)) : E(it.o![0])
for (const l of LEVELS) { LSECS[l.n] = l.sections.map((x) => x.s); for (const sec of l.sections) {
  LS[`${sec.s}${l.n}`] = { p: sec.sets.map((st) => st.map((i) => i.id)), t: sec.test.map((i) => i.id), ...(sec.tasks?.length ? { tasks: sec.tasks.map((t) => t.id) } : {}), ...(sec.aloud ? { aloud: sec.aloud } : {}) }
  for (const ps of sec.passages ?? []) TEXT[ps.id] = ps.text
  for (const it of [...sec.sets.flat(), ...sec.test]) K[it.id] = KEY_OF(it as never)
} }
// يُنشر مع الموقع (public/litkey.json) وتقرؤه دالة الخادم lit وتحفظه مؤقتًا؛ فتعديل المحتوى لا يحتاج إعادة نشر الدالة.
const out = JSON.stringify({ v: Date.now(), K, COUNT, SKILL, SPEED_TEXT: TEXT, WRITE_IDS: [...STEPS.map((s) => s.id), ...PROMPTS.map((p) => p.id), ...LTASKS.map((t) => t.id)], STEP_IDS: STEPS.map((s) => s.id), PRACT: Object.fromEntries(STEPS.map((s) => [s.id, s.practice])), REQ: PROMPT_REQ, MS: MASTER_STARS, MM: MASTER_MARK, J: { P: JP, L: JL, n: JPRACT, t: JTEST, pp: JPRACT_PASS, tp: JTEST_PASS, box: JBOX_DAYS, T: JT }, LV: { S: LS, SEC: LSECS, max: LEVELS.length, ps: L_PASS_SETS, pp: L_PRACT_PASS, tp: L_TEST_PASS } })
writeFileSync('public/litkey.json', out)
console.log('public/litkey.json', out.length)
