// أداة مؤقتة: استيراد كتب مجلد Drive إلى مكتبة الكتب برمز لمرة واحدة (جدول import_tokens)، ثم استخراج الدروس.
// تُحذف بعد انتهاء الاستيراد.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { PDFDocument } from 'npm:pdf-lib@1.17.1'
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const MAX_PAGES = 14
class UserError extends Error {}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
type DB = ReturnType<typeof createClient>

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const b = await req.json()
    const { data: tok } = await db.from('import_tokens').select('token').eq('token', String(b.token ?? '')).gt('expires_at', new Date().toISOString()).maybeSingle()
    if (!tok) throw new UserError('رمز غير صالح')
    const grade = Number(b.grade), subject = Number(b.subject)
    if (b.action === 'sign') {
      const path = `g${grade}/s${subject}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`
      const { data, error } = await db.storage.from('textbooks').createSignedUploadUrl(path)
      if (error) throw new UserError(error.message)
      return json({ path, signedUrl: data.signedUrl })
    }
    if (b.action === 'register') {
      const { data: row, error } = await db.from('textbooks').insert({
        grade_level: grade, subject_id: subject, title: String(b.title).slice(0, 150), kind: b.kind || 'book', storage_path: String(b.path),
      }).select('*').single()
      if (error) throw new UserError(error.message)
      try { return json({ id: row.id, ...(await extractLessons(db, row.id)) }) }
      catch (e) { return json({ id: row.id, lessonsError: e instanceof Error ? e.message : String(e) }) }
    }
    if (b.action === 'lessons') return json(await extractLessons(db, Number(b.id)))
    if (b.action === 'zipList') return json(await zipList(String(b.fileId)))
    if (b.action === 'drive' || b.action === 'zipEntry') {
      const bytes = b.action === 'drive' ? await driveGet(String(b.fileId)) : await zipEntry(String(b.fileId), Number(b.offset), Number(b.csize), Number(b.method))
      if (bytes.byteLength > 50 * 1024 * 1024) throw new UserError('أكبر من ٥٠ ميغابايت')
      const head = new TextDecoder().decode(bytes.slice(0, 5))
      if (head !== '%PDF-') throw new UserError('ليس ملف PDF: ' + head)
      const path = `g${grade}/s${subject}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`
      const up = await db.storage.from('textbooks').upload(path, bytes, { contentType: 'application/pdf' })
      if (up.error) throw new UserError(up.error.message)
      const { data: row, error } = await db.from('textbooks').insert({
        grade_level: grade, subject_id: subject, title: String(b.title).slice(0, 150), kind: b.kind || 'book', storage_path: path,
      }).select('*').single()
      if (error) throw new UserError(error.message)
      let lessons: unknown = null
      if (b.lessons !== false) { try { lessons = await extractLessons(db, row.id) } catch (e) { lessons = { error: e instanceof Error ? e.message : String(e) } } }
      await db.from('import_log').insert({ ref: String(b.ref ?? b.fileId), textbook_id: row.id, info: { size: bytes.byteLength, lessons } })
      return json({ id: row.id, size: bytes.byteLength, lessons })
    }
    throw new UserError('طلب غير معروف')
  } catch (e) {
    console.error(e)
    return json({ error: e instanceof Error ? e.message : String(e) }, 400)
  }
})

async function getBook(db: DB, id: number) {
  const { data, error } = await db.from('textbooks').select('*').eq('id', id).single()
  if (error || !data) throw new UserError('الكتاب غير موجود')
  return data
}
async function loadPdf(db: DB, path: string) {
  const { data, error } = await db.storage.from('textbooks').download(path)
  if (error || !data) throw new UserError('تعذّر فتح ملف الكتاب.')
  return await PDFDocument.load(await data.arrayBuffer(), { ignoreEncryption: true })
}

async function slice(src: PDFDocument, from: number, to: number) {
  const n = src.getPageCount()
  const a = Math.max(1, Math.min(n, from)), b = Math.max(a, Math.min(n, to, a + MAX_PAGES - 1))
  const out = await PDFDocument.create()
  const pages = await out.copyPages(src, Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i))
  pages.forEach((p) => out.addPage(p))
  return { b64: encodeBase64(await out.save()), from: a, to: b }
}

// يجرّب النموذج الأساسي ثم نموذجًا أخف عند الازدحام، ضمن مهلة إجمالية أقل من حد الدالة
async function gemini(parts: unknown[]) {
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) throw new UserError('لم يُضبط مفتاح Gemini بعد في إعدادات النظام.')
  const models = [...new Set([Deno.env.get('GEMINI_MODEL') || 'gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-2.5-flash'])]
  const deadline = Date.now() + 115_000
  let last: 'busy' | 'quota' | 'timeout' | 'other' = 'other'
  for (const [mi, model] of models.entries()) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const left = deadline - Date.now()
      if (left < 12_000) break
      const ctl = new AbortController()
      const timer = setTimeout(() => ctl.abort(), Math.min(left - 2_000, mi === 0 ? 45_000 : 70_000))
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST', signal: ctl.signal,
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0.6 } }),
        })
        if (res.ok) {
          const out = await res.json()
          const text: string = out?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? ''
          const t = text.replace(/```(?:json)?/g, '')
          try { return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)) } catch { last = 'other'; continue }
        }
        console.error('gemini', model, res.status, (await res.text()).slice(0, 300))
        if (res.status === 429) { last = 'quota'; break }
        if (res.status >= 500) { last = 'busy'; await new Promise((r) => setTimeout(r, 2_000)); continue }
        last = 'other'; break // 400/404: نموذج غير متاح، ننتقل للتالي
      } catch (e) {
        console.error('gemini', model, String(e))
        last = 'timeout'; break
      } finally { clearTimeout(timer) }
    }
  }
  throw new UserError(
    last === 'quota' ? 'تم الوصول للحد المجاني المؤقت. انتظر دقيقة، أو أعد المحاولة غدًا إن تكرر.'
    : last === 'busy' ? 'محرك Gemini مزدحم حاليًا. أعد المحاولة بعد دقيقة.'
    : last === 'timeout' ? 'استغرق التوليد وقتًا طويلًا. جرّب عددًا أقل من الصفحات.'
    : 'لم تكتمل المادة. أعد المحاولة، ويفضَّل بعدد صفحات أقل.')
}

const pdfPart = (b64: string) => ({ inline_data: { mime_type: 'application/pdf', data: b64 } })

// ---------- استخراج الدروس من الفهرس ----------
async function extractLessons(db: DB, id: number) {
  const book = await getBook(db, id)
  const pdf = await loadPdf(db, book.storage_path)
  const total = pdf.getPageCount()
  const head = await slice(pdf, 1, Math.min(14, total))
  try {
    const r = await gemini([pdfPart(head.b64), { text: `These are the first pages of an Arabic school textbook (PDF has ${total} pages).
Find the table of contents (الفهرس / المحتويات) and return JSON only:
{"page_offset": integer, "lessons":[{"unit":"اسم الوحدة","title":"اسم الدرس","page_from":printed start page,"page_to":printed end page}]}
- Use the PRINTED page numbers from the table of contents.
- page_to of a lesson = (start page of the next lesson) - 1; for the last lesson use the last printed page you can infer.
- page_offset = (PDF page index, 1-based) - (printed page number), estimated from any of these pages that shows a printed page number. Use 0 if unknown.
- Keep Arabic titles exactly as written. If there is no table of contents, return {"page_offset":0,"lessons":[]}.` }])
    const lessons = (Array.isArray(r.lessons) ? r.lessons : [])
      .map((l: Record<string, unknown>, i: number) => ({
        textbook_id: id, unit: l.unit ? String(l.unit).slice(0, 200) : null, title: String(l.title ?? '').slice(0, 300),
        page_from: Math.max(1, Number(l.page_from) || 1), page_to: Math.max(Number(l.page_from) || 1, Number(l.page_to) || Number(l.page_from) || 1),
        sort_order: i,
      })).filter((l: { title: string }) => l.title)
    await db.from('textbook_lessons').delete().eq('textbook_id', id)
    if (lessons.length) {
      const { error } = await db.from('textbook_lessons').insert(lessons)
      if (error) throw new UserError('تعذّر حفظ الدروس.')
    }
    const offset = Number.isFinite(Number(r.page_offset)) ? Math.round(Number(r.page_offset)) : 0
    await db.from('textbooks').update({ page_count: total, page_offset: offset, lessons_status: lessons.length ? 'ready' : 'failed' }).eq('id', id)
    return { count: lessons.length, pageCount: total, pageOffset: offset }
  } catch (e) {
    await db.from('textbooks').update({ page_count: total, lessons_status: 'failed' }).eq('id', id)
    throw e
  }
}


// ---------- Drive والملفات المضغوطة ----------
const dl = (id: string) => `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`
async function driveGet(id: string, range?: string): Promise<Uint8Array> {
  const res = await fetch(dl(id), range ? { headers: { Range: range } } : {})
  if (!res.ok && res.status !== 206) throw new UserError('Drive ' + res.status)
  return new Uint8Array(await res.arrayBuffer())
}
async function driveSize(id: string): Promise<number> {
  const res = await fetch(dl(id), { headers: { Range: 'bytes=0-0' } })
  const cr = res.headers.get('content-range') ?? ''
  await res.body?.cancel()
  const n = Number(cr.split('/')[1])
  if (!n) throw new UserError('لا يدعم القراءة الجزئية: ' + res.status + ' ' + cr)
  return n
}
const u16 = (b: Uint8Array, o: number) => b[o] | (b[o + 1] << 8)
const u32 = (b: Uint8Array, o: number) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16)) + b[o + 3] * 0x1000000
async function zipList(id: string) {
  const size = await driveSize(id)
  const tailLen = Math.min(size, 70000)
  const tail = await driveGet(id, `bytes=${size - tailLen}-${size - 1}`)
  let e = -1
  for (let i = tail.length - 22; i >= 0; i--) if (u32(tail, i) === 0x06054b50) { e = i; break }
  if (e < 0) throw new UserError('لم يُعثر على فهرس الملف المضغوط')
  const cdSize = u32(tail, e + 12), cdOff = u32(tail, e + 16)
  const cd = await driveGet(id, `bytes=${cdOff}-${cdOff + cdSize - 1}`)
  const out: unknown[] = []
  let p = 0
  while (p + 46 <= cd.length && u32(cd, p) === 0x02014b50) {
    const method = u16(cd, p + 10), csize = u32(cd, p + 20), usize = u32(cd, p + 24)
    const nl = u16(cd, p + 28), el = u16(cd, p + 30), cl = u16(cd, p + 32), flags = u16(cd, p + 8)
    const off = u32(cd, p + 42)
    const raw = cd.slice(p + 46, p + 46 + nl)
    const name = (flags & 0x800) ? new TextDecoder().decode(raw) : new TextDecoder('utf-8').decode(raw)
    out.push({ name, method, csize, usize, offset: off })
    p += 46 + nl + el + cl
  }
  return { size, count: out.length, entries: out }
}
async function zipEntry(id: string, offset: number, csize: number, method: number): Promise<Uint8Array> {
  const lh = await driveGet(id, `bytes=${offset}-${offset + 29}`)
  if (u32(lh, 0) !== 0x04034b50) throw new UserError('ترويسة غير صالحة')
  const start = offset + 30 + u16(lh, 26) + u16(lh, 28)
  const data = await driveGet(id, `bytes=${start}-${start + csize - 1}`)
  if (method === 0) return data
  if (method !== 8) throw new UserError('ضغط غير مدعوم ' + method)
  const ds = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(ds).arrayBuffer())
}
