// رفع ملف الكتاب كاملًا إلى Gemini Files API مرة كل ٤٨ ساعة (بالبث، دون تحليل الملف داخل الدالة)
// deno-lint-ignore no-explicit-any
export async function ensureGeminiFile(admin: any, book: any): Promise<string> {
  const exp = book.gemini_file_expires ? new Date(book.gemini_file_expires).getTime() : 0
  if (book.gemini_file_uri && exp - Date.now() > 3 * 3600_000) return book.gemini_file_uri
  const key = Deno.env.get('GEMINI_API_KEY')!
  const { data: s, error } = await admin.storage.from('textbooks').createSignedUrl(book.storage_path, 600)
  if (error || !s) throw new Error('signed url: ' + error?.message)
  const src = await fetch(s.signedUrl)
  if (!src.ok || !src.body) throw new Error('storage ' + src.status)
  const size = Number(src.headers.get('content-length'))
  const start = await fetch('https://generativelanguage.googleapis.com/upload/v1beta/files', {
    method: 'POST',
    headers: {
      'x-goog-api-key': key, 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(size), 'X-Goog-Upload-Header-Content-Type': 'application/pdf', 'Content-Type': 'application/json',
    },
    body: JSON.stringify({ file: { display_name: `book-${book.id}` } }),
  })
  const url = start.headers.get('x-goog-upload-url')
  if (!url) throw new Error('gemini upload start ' + start.status + ' ' + (await start.text()).slice(0, 200))
  const up = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Length': String(size), 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' },
    body: src.body,
    // @ts-ignore: Deno يدعم البث
    duplex: 'half',
  })
  const j = await up.json()
  let f = j.file
  if (!f?.uri) throw new Error('gemini upload ' + up.status + ' ' + JSON.stringify(j).slice(0, 200))
  for (let i = 0; i < 20 && f.state === 'PROCESSING'; i++) {
    await new Promise((r) => setTimeout(r, 2000))
    f = await (await fetch(`https://generativelanguage.googleapis.com/v1beta/${f.name}`, { headers: { 'x-goog-api-key': key } })).json()
  }
  if (f.state && f.state !== 'ACTIVE') throw new Error('gemini file state ' + f.state)
  await admin.from('textbooks').update({ gemini_file_uri: f.uri, gemini_file_expires: f.expirationTime ?? new Date(Date.now() + 47 * 3600_000).toISOString(), file_size: size }).eq('id', book.id)
  return f.uri
}
export const filePart = (uri: string) => ({ file_data: { mime_type: 'application/pdf', file_uri: uri } })
