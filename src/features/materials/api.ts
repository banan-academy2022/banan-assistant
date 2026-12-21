/**
 * طبقة بيانات مولّد المواد.
 * القراءة والكتابة عبر RLS، والتوليد عبر الدالة السحابية materials-ai (مفتاح Gemini محفوظ هناك فقط).
 */
import { supabase } from '../../lib/supabase'
import type { MaterialKind } from './templates'

export type Difficulty = 'easy' | 'normal' | 'hard'

export type BookKind = 'book' | 'workbook' | 'extra'
export const BOOK_KIND_LABEL: Record<BookKind, string> = { book: 'كتاب الطالب', workbook: 'كراسة الأنشطة', extra: 'مصدر أو ملف إضافي' }

export interface Textbook {
  id: number; gradeLevel: number; subjectId: number; title: string; kind: BookKind; storagePath: string
  pageCount: number | null; pageOffset: number; lessonsStatus: 'pending' | 'ready' | 'failed'; createdAt: string
  createdBy: string | null
}
export interface Lesson { id: number; textbookId: number; unit: string | null; title: string; pageFrom: number; pageTo: number; sortOrder: number }
export interface Material {
  id: number; textbookId: number | null; lessonId: number | null; classId: number | null; subjectId: number; gradeLevel: number
  kind: MaterialKind; title: string; pageFrom: number | null; pageTo: number | null
  content: Record<string, unknown> & { kind: MaterialKind; title?: string }
  createdBy: string; createdAt: string
}

const sb = () => {
  if (!supabase) throw new Error('هذه الميزة تعمل في النسخة المتصلة بقاعدة البيانات فقط.')
  return supabase
}
async function q<T>(p: PromiseLike<{ data: T | null; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(/row-level|permission/i.test(error.message) ? 'لا تملك صلاحية تنفيذ هذا الإجراء.' : /fetch|network/i.test(error.message) ? 'تعذّر الاتصال بالخادم.' : error.message)
  return data as T
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const toBook = (r: any): Textbook => ({
  id: r.id, gradeLevel: r.grade_level, subjectId: r.subject_id, title: r.title, kind: r.kind, storagePath: r.storage_path,
  pageCount: r.page_count, pageOffset: r.page_offset, lessonsStatus: r.lessons_status, createdAt: r.created_at, createdBy: r.created_by ?? null,
})
const toLesson = (r: any): Lesson => ({ id: r.id, textbookId: r.textbook_id, unit: r.unit, title: r.title, pageFrom: r.page_from, pageTo: r.page_to, sortOrder: r.sort_order })
const toMaterial = (r: any): Material => ({
  id: r.id, textbookId: r.textbook_id, lessonId: r.lesson_id, classId: r.class_id, subjectId: r.subject_id, gradeLevel: r.grade_level,
  kind: r.kind, title: r.title, pageFrom: r.page_from, pageTo: r.page_to, content: r.content, createdBy: r.created_by, createdAt: r.created_at,
})
/* eslint-enable @typescript-eslint/no-explicit-any */

/** الصفحات (إن وُجدت) تُرسل ملفًا خامًا مع الطلب بدل نص base64 داخل JSON */
async function callAi<T>(body: Record<string, unknown>, pdf?: Blob | null): Promise<T> {
  let payload: Record<string, unknown> | FormData = body
  if (pdf) {
    const fd = new FormData()
    fd.append('params', JSON.stringify(body))
    fd.append('pdf', pdf, 'pages.pdf')
    payload = fd
  }
  const { data, error } = await sb().functions.invoke('materials-ai', { body: payload })
  if (error) {
    let msg = 'تعذّر الاتصال بمحرك التوليد.'
    try {
      const j = await (error as { context?: Response }).context?.json()
      if (j?.error) msg = j.error
    } catch { /* رسالة عامة */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data as T
}

export const booksApi = {
  async list(): Promise<Textbook[]> {
    return (await q<unknown[]>(sb().from('textbooks').select('*').eq('status', 'active').order('grade_level').order('created_at'))).map(toBook)
  },
  async upload(f: { file: File; gradeLevel: number; subjectId: number; title: string; kind: BookKind }): Promise<Textbook> {
    if (f.file.size > 50 * 1024 * 1024) throw new Error('حجم الملف أكبر من ٥٠ ميغابايت. قسّمه إلى جزأين أو اضغطه.')
    const path = `g${f.gradeLevel}/s${f.subjectId}/${Date.now()}.pdf`
    const up = await sb().storage.from('textbooks').upload(path, f.file, { contentType: 'application/pdf', upsert: false })
    if (up.error) throw new Error('تعذّر رفع الملف: ' + up.error.message)
    try {
      return toBook(await q(sb().from('textbooks').insert({
        grade_level: f.gradeLevel, subject_id: f.subjectId, title: f.title, kind: f.kind, storage_path: path,
      }).select('*').single()))
    } catch (e) {
      await sb().storage.from('textbooks').remove([path])
      throw e
    }
  },
  async update(id: number, patch: { title?: string; pageOffset?: number; kind?: BookKind }) {
    const b: Record<string, unknown> = {}
    if (patch.title !== undefined) b.title = patch.title
    if (patch.pageOffset !== undefined) b.page_offset = patch.pageOffset
    if (patch.kind) b.kind = patch.kind
    await q(sb().from('textbooks').update(b).eq('id', id).select('id').single())
  },
  /** حذف نهائي: يُحذف الملف ودروسه، وتبقى المواد التي أُنشئت منه محفوظة */
  async remove(b: { id: number; storagePath: string }) {
    await q(sb().from('textbooks').delete().eq('id', b.id).select('id').single())
    await sb().storage.from('textbooks').remove([b.storagePath])
  },
  async archive(id: number) {
    await q(sb().from('textbooks').update({ status: 'archived' }).eq('id', id).select('id').single())
  },
  async fileUrl(path: string): Promise<string | null> {
    const { data } = await sb().storage.from('textbooks').createSignedUrl(path, 3600)
    return data?.signedUrl ?? null
  },
  async detectLessons(id: number) {
    let pages: Record<string, unknown> = {}
    try {
      const b = await q<{ storage_path: string }>(sb().from('textbooks').select('storage_path').eq('id', id).single())
      const { slicePdf } = await import('./pdfslice')
      const { toB64 } = await import('./pdfslice')
      const s = await slicePdf(b.storage_path, 1, 14, 14)
      pages = { pdfB64: toB64(s.bytes), pdfTotal: s.total }
    } catch (e) { console.warn('client slice failed', e) }
    return callAi<{ count: number; pageCount: number; pageOffset: number }>({ action: 'lessons', textbookId: id, ...pages })
  },
}

export const lessonsApi = {
  async list(textbookIds: number[]): Promise<Lesson[]> {
    if (!textbookIds.length) return []
    return (await q<unknown[]>(sb().from('textbook_lessons').select('*').in('textbook_id', textbookIds).order('sort_order'))).map(toLesson)
  },
  /** حفظ قائمة الدروس كاملة لكتاب (استبدال) */
  async replace(textbookId: number, rows: Omit<Lesson, 'id' | 'textbookId' | 'sortOrder'>[]) {
    await q(sb().from('textbook_lessons').delete().eq('textbook_id', textbookId).select('id'))
    if (rows.length) {
      await q(sb().from('textbook_lessons').insert(rows.map((r, i) => ({
        textbook_id: textbookId, unit: r.unit || null, title: r.title, page_from: r.pageFrom, page_to: Math.max(r.pageFrom, r.pageTo), sort_order: i,
      }))).select('id'))
    }
    await q(sb().from('textbooks').update({ lessons_status: rows.length ? 'ready' : 'pending' }).eq('id', textbookId).select('id').single())
  },
}

/** يقصّ صفحات الدرس داخل المتصفح (أرقام الكتاب المطبوعة). إن تعذّر، يرجع null ويتولى الخادم القص. */
async function pagesFor(textbookId: number, fromPrinted: number, toPrinted: number) {
  try {
    const b = await q<{ storage_path: string; page_offset: number }>(sb().from('textbooks').select('storage_path,page_offset').eq('id', textbookId).single())
    const { slicePdf } = await import('./pdfslice')
    const off = b.page_offset || 0
    const s = await slicePdf(b.storage_path, fromPrinted + off, toPrinted + off)
    return { pdf: new Blob([s.bytes as BlobPart], { type: 'application/pdf' }), meta: { pdfFrom: s.from, pdfTo: s.to, pdfTotal: s.total } }
  } catch (e) {
    if (e instanceof Error && /كبيرة الحجم/.test(e.message)) throw e
    console.warn('client slice failed', e)
    return null
  }
}

export interface BankStatus { cap: number; tonight: number; night: string | null; pausedUntil: string | null; lastRun: string | null; lastMsg: string | null; pending: number; done: number; failed: number; usageToday: number; failToday: number; quotaToday: number; usageMonth: number }
export const materialsApi = {
  /** درس كل مادة محفوظة (للتجميع في مجلدات): من الدرس المختار، أو من الدروس التي تقع فيها صفحاتها. ord = ترتيب الدرس في الكتاب */
  async lessonNames(ms: { id: number; lessonId: number | null; textbookId: number | null; pageFrom: number | null; pageTo: number | null }[]): Promise<Record<number, { title: string; ord: number }>> {
    const books = [...new Set(ms.filter((m) => m.textbookId).map((m) => m.textbookId as number))]
    if (!books.length) return {}
    const rows = await q<{ id: number; textbook_id: number; title: string; page_from: number; page_to: number }[]>(sb().from('textbook_lessons').select('id, textbook_id, title, page_from, page_to').in('textbook_id', books))
    const bi = (id: number) => books.indexOf(id) * 10000
    const out: Record<number, { title: string; ord: number }> = {}
    for (const m of ms) {
      const byId = m.lessonId ? rows.find((r) => r.id === m.lessonId) : null
      if (byId) { out[m.id] = { title: byId.title, ord: bi(byId.textbook_id) + byId.page_from }; continue }
      if (!m.textbookId || !m.pageFrom) continue
      const to = m.pageTo ?? m.pageFrom
      const hit = rows.filter((r) => r.textbook_id === m.textbookId && r.page_from <= to && r.page_to >= m.pageFrom!).sort((x, y) => x.page_from - y.page_from)
      if (hit.length) out[m.id] = { title: hit.slice(0, 3).map((r) => r.title).join('، ') + (hit.length > 3 ? '…' : ''), ord: bi(m.textbookId) + hit[0].page_from }
    }
    return out
  },


  async list(gradeLevel: number, subjectId: number): Promise<Material[]> {
    return (await q<unknown[]>(sb().from('generated_materials').select('*').eq('grade_level', gradeLevel).eq('subject_id', subjectId)
      .or('content->>bank.is.null,content->>bank.neq.true') // كويزات البنك تظهر عند الدرس نفسه لا في القائمة
      .order('created_at', { ascending: false }).limit(60))).map(toMaterial)
  },
  /** كويزات بنك الأسئلة الجاهزة لهذه الدروس (تُولَّد ليلًا): درس ← مادة */
  async bankFor(lessonIds: number[]): Promise<Record<number, Material[]>> {
    if (!lessonIds.length) return {}
    const rows = await q<unknown[]>(sb().from('generated_materials').select('*').in('lesson_id', lessonIds).eq('content->>bank', 'true').order('created_at'))
    const out: Record<number, Material[]> = {}
    for (const m of rows.map(toMaterial)) if (m.lessonId) (out[m.lessonId] ??= []).push(m)
    const rank = (m: Material) => (m.kind === 'worksheet' ? 1 : 0) * 10 + ({ easy: 0, normal: 1, hard: 2 }[String(m.content.level)] ?? 1) + Number(m.content.part ?? 1) * 100
    for (const k in out) out[k].sort((a, b) => rank(a) - rank(b))
    return out
  },
  /** حالة البنك والاستهلاك (للإدارة) */
  async bankStatus(): Promise<BankStatus | null> {
    const { data } = await sb().rpc('bank_status')
    return (data as BankStatus) ?? null
  },
  async bankSetCap(n: number) { await q(sb().rpc('bank_set_cap', { n })) },
  async generate(p: { textbookId: number; lessonId?: number | null; classId: number; pageFrom: number; pageTo: number; kind: MaterialKind | 'auto'; note?: string; difficulty?: Difficulty; questionCount?: number; totalMarks?: number; format?: string; theme?: string; game?: string; qtypes?: string[]; passage?: string; [k: string]: unknown }): Promise<Material> {
    const pages = p.pageFrom > 0 ? await pagesFor(p.textbookId, p.pageFrom, p.pageTo) : null
    return toMaterial(await callAi({ action: 'generate', ...p, ...(pages?.meta ?? {}) }, pages?.pdf))
  },
  /** يقترح مهارات قابلة للقياس من صفحات الدرس (أو حسب الصف إن لم تُحدد صفحات) */
  async suggestSkills(p: { textbookId: number; classId: number; pageFrom: number; pageTo: number; topic?: string }): Promise<string[]> {
    const pages = p.pageFrom > 0 ? await pagesFor(p.textbookId, p.pageFrom, p.pageTo) : null
    return (await callAi<{ skills: string[] }>({ action: 'skills', ...p, ...(pages?.meta ?? {}) }, pages?.pdf)).skills ?? []
  },
  /** مسار المهارات الأساسية: مواد لا تعتمد على كتاب */
  async listCore(): Promise<Material[]> {
    return (await q<any[]>(sb().from('generated_materials').select('*').eq('content->>track', 'core').order('created_at', { ascending: false }).limit(80))).map(toMaterial) // eslint-disable-line @typescript-eslint/no-explicit-any
  },
  async generateCore(p: { classId: number; purpose: 'diag' | 'task'; skills: string[]; perSkill: number; difficulty: Difficulty; totalMarks: number; topic?: string; textType?: string; lines?: number; goal?: string }): Promise<Material> {
    return toMaterial(await callAi({ action: 'core', ...p }))
  },
  async revise(m: Material, request: string): Promise<Material> {
    const pages = m.textbookId && m.pageFrom ? await pagesFor(m.textbookId, m.pageFrom, m.pageTo ?? m.pageFrom) : null
    return toMaterial(await callAi({ action: 'revise', materialId: m.id, request, ...(pages?.meta ?? {}) }, pages?.pdf))
  },
  /** مادة جاهزة كتبها Claude وفحصها المتصفح: تُحفظ مثل أي مادة مولَّدة */
  async importContent(p: { classId: number; subjectId: number; gradeLevel: number; content: Record<string, unknown> & { kind: string; title: string } }): Promise<Material> {
    return toMaterial(await q(sb().from('generated_materials').insert({
      textbook_id: null, lesson_id: null, class_id: p.classId, subject_id: p.subjectId, grade_level: p.gradeLevel,
      kind: p.content.kind, title: p.content.title.slice(0, 200), page_from: null, page_to: null, content: p.content,
    }).select('*').single()))
  },
  async get(id: number): Promise<Material> {
    return toMaterial(await q(sb().from('generated_materials').select('*').eq('id', id).single()))
  },
  /** حذف سؤال (أو قسم) من المادة: نُعلّمه محذوفًا بدل إزالته، فتبقى أرقام الأسئلة وإجابات الطلاب كما هي */
  async removeQuestion(m: Material, si: number, ii: number | null): Promise<Material> {
    const c = JSON.parse(JSON.stringify(m.content)) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
    const sec = c.sections?.[si]
    if (!sec) throw new Error('السؤال غير موجود.')
    if (ii == null || sec.type === 'match') sec.removed = true
    else if (sec.items?.[ii]) { sec.items[ii].removed = true; if (sec.items.every((x: { removed?: boolean }) => x.removed)) sec.removed = true }
    // مجموع العلامات: نُبقي علامة القسم إن بقي فيه أسئلة (توزَّع على الباقي)، ونُسقطها إن حُذف القسم كله
    return toMaterial(await q(sb().from('generated_materials').update({ content: c, updated_at: new Date().toISOString() }).eq('id', m.id).select('*').single()))
  },
  /** تعديل سؤال (نصه أو إجابته الصحيحة/النموذجية) */
  async updateItem(m: Material, si: number, ii: number, patch: Record<string, unknown>): Promise<Material> {
    const c = JSON.parse(JSON.stringify(m.content)) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
    const it = c.sections?.[si]?.items?.[ii]
    if (!it) throw new Error('السؤال غير موجود.')
    Object.assign(it, patch)
    return toMaterial(await q(sb().from('generated_materials').update({ content: c, updated_at: new Date().toISOString() }).eq('id', m.id).select('*').single()))
  },
  async remove(id: number) {
    await q(sb().from('generated_materials').delete().eq('id', id).select('id'))
  },
}
