// يولّد مفتاح الإجابات (بصمات) لدالة الخادم lit من src/features/lit/bank.ts — شغّله بعد أي تعديل على البنك:
// npx tsx scripts/gen-litkey.ts
import { writeFileSync } from 'node:fs'
import { READ, SPEED, SPELL, XSETS, VOCAB, STEPS, PROMPTS, PROMPT_REQ, MASTER_STARS, MASTER_MARK } from '../src/features/lit/bank'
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
const TEXT = Object.fromEntries(SPEED.map((p) => [p.id, p.text]))
// يُنشر مع الموقع (public/litkey.json) وتقرؤه دالة الخادم lit وتحفظه مؤقتًا؛ فتعديل المحتوى لا يحتاج إعادة نشر الدالة.
const out = JSON.stringify({ v: Date.now(), K, COUNT, SKILL, SPEED_TEXT: TEXT, WRITE_IDS: [...STEPS.map((s) => s.id), ...PROMPTS.map((p) => p.id)], STEP_IDS: STEPS.map((s) => s.id), PRACT: Object.fromEntries(STEPS.map((s) => [s.id, s.practice])), REQ: PROMPT_REQ, MS: MASTER_STARS, MM: MASTER_MARK })
writeFileSync('public/litkey.json', out)
console.log('public/litkey.json', out.length)
