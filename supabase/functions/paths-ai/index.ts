// مسارات بنان — أداة داخلية: تقتطع صفحات محددة من ملف كتاب إلى path_jobs لإعداد أسئلة المسارات ومراجعتها على الأصل.
// تُستدعى من قاعدة البيانات فقط (path_run) بالمفتاح الداخلي paths_ai_key. لا علاقة لها ببيانات الطلاب.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { PDFDocument } from 'npm:pdf-lib@1.17.1'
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
    const i = j.input as { book: number; pdf_from: number; pdf_to: number } // أرقام صفحات الملف نفسه (تبدأ من ١)
    const { data: t } = await db.from('textbooks').select('storage_path').eq('id', i.book).single()
    if (!t) throw new Error('book not found')
    const { data, error } = await db.storage.from('textbooks').download(t.storage_path)
    if (error || !data) throw new Error('book file: ' + error?.message)
    const src = await PDFDocument.load(await data.arrayBuffer(), { ignoreEncryption: true })
    const a = Math.max(1, i.pdf_from), b = Math.min(src.getPageCount(), i.pdf_to, a + 19)
    const doc = await PDFDocument.create()
    for (const p of await doc.copyPages(src, Array.from({ length: b - a + 1 }, (_, x) => a - 1 + x))) doc.addPage(p)
    const pdf = encodeBase64(await doc.save())
    const { error: e2 } = await done({ status: 'done', result: { pdf }, error: null })
    if (e2) throw new Error('save: ' + e2.message)
    return out({ ok: true, size: pdf.length })
  } catch (e) {
    await done({ status: 'failed', error: String(e).slice(0, 500) })
    return out({ error: 'failed' }, 500)
  }
})
