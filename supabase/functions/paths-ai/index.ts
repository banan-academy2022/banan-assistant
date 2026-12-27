// مسارات بنان — أداة داخلية: تقتطع صفحات محددة من ملف كتاب إلى path_jobs لإعداد أسئلة المسارات ومراجعتها على الأصل.
// تُستدعى من قاعدة البيانات فقط (path_run) بالمفتاح الداخلي paths_ai_key. لا علاقة لها ببيانات الطلاب.
import { createClient } from 'npm:@supabase/supabase-js@2'
import * as mupdf from 'npm:mupdf@1.26.4' // يفتح الكتاب الكبير دون قراءته كله (pdf-lib كان يتجاوز حد المعالج)
import { encodeBase64 } from 'jsr:@std/encoding@1/base64'

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const out = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  const { data: k } = await db.from('app_secrets').select('value').eq('key', 'paths_ai_key').single()
  if (!k?.value || req.headers.get('x-paths-key') !== k.value) return out({ error: 'forbidden' }, 403)
  const { job } = await req.json()
  const { data: j } = await db.from('path_jobs').update({ status: 'running', updated_at: new Date().toISOString() }).eq('id', job).eq('status', 'pending').select('*').maybeSingle()
  if (!j) return out({ skipped: true })
  const done = (p: Record<string, unknown>) => db.from('path_jobs').update({ ...p, updated_at: new Date().toISOString() }).eq('id', job)
  try {
    const i = j.input as { book: number; pdf_from: number; pdf_to: number; dpi?: number } // أرقام صفحات الملف نفسه (تبدأ من ١)
    const { data: t } = await db.from('textbooks').select('storage_path').eq('id', i.book).single()
    if (!t) throw new Error('book not found')
    const { data, error } = await db.storage.from('textbooks').download(t.storage_path)
    if (error || !data) throw new Error('book file: ' + error?.message)
    const src = mupdf.Document.openDocument(new Uint8Array(await data.arrayBuffer()), 'application/pdf') as mupdf.PDFDocument
    const a = Math.max(1, i.pdf_from), b = Math.min(src.countPages(), i.pdf_to, a + 19)
    if (i.dpi) { // صور الصفحات بدل الملف: للكتب الثقيلة
      const img: string[] = []
      for (let p = a; p <= b; p++) img.push(encodeBase64(src.loadPage(p - 1).toPixmap(mupdf.Matrix.scale(i.dpi / 72, i.dpi / 72), mupdf.ColorSpace.DeviceRGB, false).asJPEG(60, false)))
      const { error: e1 } = await done({ status: 'done', result: { img }, error: null }); if (e1) throw new Error('save: ' + e1.message)
      return out({ ok: true, pages: img.length })
    }
    const doc = new mupdf.PDFDocument()
    for (let p = a; p <= b; p++) doc.graftPage(-1, src, p - 1)
    const pdf = encodeBase64(doc.saveToBuffer('garbage=1').asUint8Array())
    const { error: e2 } = await done({ status: 'done', result: { pdf }, error: null })
    if (e2) throw new Error('save: ' + e2.message)
    return out({ ok: true, size: pdf.length })
  } catch (e) {
    await done({ status: 'failed', error: String(e).slice(0, 500) })
    return out({ error: 'failed' }, 500)
  }
})
