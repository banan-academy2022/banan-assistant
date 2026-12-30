/**
 * رفع ملف امتحان (PDF / Word / صورة) وتحويله للإلكتروني مع صور الأسئلة:
 * - PDF وصورة: نرسم الصفحات على الجهاز ونبعتها كصور للذكاء الاصطناعي، وبيرجّع مكان كل صورة سؤال (page + box)، فنقصّها من الصفحة.
 * - Word (docx): نستخرج النص والصور المضمّنة؛ مكان كل صورة علامة [IMGn]، والذكاء الاصطناعي بيربط كل سؤال بصورته.
 * الصور بتنرفع على مخزن exam-images وبتنحفظ برابطها داخل السؤال (it.img).
 */
import { supabase } from '../../lib/supabase'

/* eslint-disable @typescript-eslint/no-explicit-any */
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/'
let pdfP: Promise<any> | null = null
const pdfLib = () => (pdfP ??= import(/* @vite-ignore */ PDFJS + 'pdf.min.mjs').then((m) => { m.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs'; return m }))
let mamP: Promise<any> | null = null
const mammothLib = () => (mamP ??= new Promise((res, rej) => {
  const w = window as any
  if (w.mammoth) return res(w.mammoth)
  const s = document.createElement('script')
  s.src = 'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js'
  s.onload = () => res(w.mammoth); s.onerror = () => { mamP = null; rej(new Error('تعذّر تحميل قارئ ملفات Word.')) }
  document.head.appendChild(s)
}))

const MAX_PAGES = 10
const toJpeg = (c: HTMLCanvasElement, q = 0.72) => c.toDataURL('image/jpeg', q)
const blobOf = (c: HTMLCanvasElement, q = 0.85) => new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('crop'))), 'image/jpeg', q))

async function pdfPages(file: File): Promise<HTMLCanvasElement[]> {
  const pdfjs = await pdfLib()
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  if (doc.numPages > MAX_PAGES) throw new Error(`الملف فيه ${doc.numPages} صفحة. الحد ${MAX_PAGES} صفحات للامتحان الواحد.`)
  const out: HTMLCanvasElement[] = []
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i)
    const v0 = page.getViewport({ scale: 1 })
    const vp = page.getViewport({ scale: Math.min(2.2, 1500 / v0.width) })
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height)
    const ctx = c.getContext('2d')!; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    await page.render({ canvasContext: ctx, viewport: vp }).promise
    out.push(c)
  }
  return out
}
async function imagePage(file: File): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('تعذّرت قراءة الصورة.')); i.src = url })
    const k = Math.min(1, 1600 / Math.max(img.width, img.height))
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    const ctx = c.getContext('2d')!; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height)
    return c
  } finally { URL.revokeObjectURL(url) }
}
async function docxRead(file: File): Promise<{ text: string; imgs: Map<string, Blob> }> {
  const mammoth = await mammothLib()
  const imgs = new Map<string, Blob>()
  let n = 0
  const r = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() }, {
    convertImage: mammoth.images.imgElement(async (image: any) => {
      const b64 = await image.read('base64')
      const id = `IMG${++n}`
      const bin = atob(b64); const arr = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i)
      imgs.set(id, new Blob([arr], { type: image.contentType || 'image/png' }))
      return { src: id }
    }),
  })
  // HTML ← نص بسيط مع علامات الصور والجداول
  const div = document.createElement('div'); div.innerHTML = r.value
  div.querySelectorAll('img').forEach((im) => im.replaceWith(` [${im.getAttribute('src')}] `))
  div.querySelectorAll('td,th').forEach((c) => c.append(' | '))
  div.querySelectorAll('p,li,tr,h1,h2,h3,h4,br').forEach((p) => p.append('\n'))
  const text = (div.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim()
  return { text, imgs }
}

async function upload(blob: Blob): Promise<string> {
  const sb = supabase!
  const { data: u } = await sb.auth.getUser()
  const ext = blob.type.includes('png') ? 'png' : blob.type.includes('webp') ? 'webp' : 'jpg'
  const path = `${u.user?.id ?? 'x'}/${crypto.randomUUID()}.${ext}`
  const { error } = await sb.storage.from('exam-images').upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false })
  if (error) throw new Error(error.message)
  return sb.storage.from('exam-images').getPublicUrl(path).data.publicUrl
}
function crop(c: HTMLCanvasElement, box: number[]): HTMLCanvasElement | null {
  if (!Array.isArray(box) || box.length !== 4) return null
  let [y0, x0, y1, x1] = box.map((v) => Math.max(0, Math.min(1000, Number(v) || 0)))
  if (y1 < y0) [y0, y1] = [y1, y0]; if (x1 < x0) [x0, x1] = [x1, x0]
  const pad = 12
  y0 = Math.max(0, y0 - pad); x0 = Math.max(0, x0 - pad); y1 = Math.min(1000, y1 + pad); x1 = Math.min(1000, x1 + pad)
  const sx = (x0 / 1000) * c.width, sy = (y0 / 1000) * c.height, w = ((x1 - x0) / 1000) * c.width, h = ((y1 - y0) / 1000) * c.height
  if (w < 30 || h < 30) return null
  const o = document.createElement('canvas'); o.width = Math.round(w); o.height = Math.round(h)
  o.getContext('2d')!.drawImage(c, sx, sy, w, h, 0, 0, o.width, o.height)
  return o
}

export type Stage = 'read' | 'ai' | 'images'
/** يرجّع محتوى JSON بصيغة مبتكر بنان (لتمريره على parseClaude)، وعدد الصور اللي انرفقت */
export async function convertExamFile(file: File, spec: string, onStage: (s: Stage) => void): Promise<{ content: Record<string, unknown>; images: number; missed: number }> {
  const name = file.name.toLowerCase()
  onStage('read')
  let pages: HTMLCanvasElement[] = [], text = '', imgs = new Map<string, Blob>()
  if (name.endsWith('.pdf') || file.type === 'application/pdf') pages = await pdfPages(file)
  else if (file.type.startsWith('image/')) pages = [await imagePage(file)]
  else if (name.endsWith('.docx')) ({ text, imgs } = await docxRead(file))
  else if (name.endsWith('.doc')) throw new Error('لا يمكن قراءة ملفات Word القديمة (.doc). احفظ الملف من Word بصيغة PDF أو docx.')
  else throw new Error('نوع الملف غير مدعوم. ارفع ملف PDF أو Word (docx) أو صورة.')
  onStage('ai')
  const body = pages.length ? { action: 'convert_file', spec, pages: pages.map((c) => toJpeg(c)) } : { action: 'convert_file', spec, text, imgs: [...imgs.keys()] }
  const { data, error } = await supabase!.functions.invoke('exam-ai', { body })
  if (error) { let m = 'تعذّر التحويل.'; try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) m = j.error } catch { /* */ } throw new Error(m) }
  if (data?.error) throw new Error(data.error)
  const content = data.content as Record<string, any>
  onStage('images')
  let images = 0, missed = 0
  const targets: any[] = []
  for (const s of Array.isArray(content.sections) ? content.sections : []) { if (s?.image) targets.push(s); for (const it of Array.isArray(s.items) ? s.items : []) targets.push(it) }
  {
    for (const it of targets) {
      const im = it?.image
      if (!im) continue
      try {
        let blob: Blob | null = null
        if (typeof im === 'string' && imgs.has(im.replace(/[[\]\s]/g, ''))) blob = imgs.get(im.replace(/[[\]\s]/g, ''))!
        else if (typeof im === 'object' && pages[(Number(im.page) || 1) - 1]) { const c = crop(pages[(Number(im.page) || 1) - 1], im.box); if (c) blob = await blobOf(c) }
        if (blob) { it.img = await upload(blob); delete it.image; images++; if (typeof it.q === 'string') it.q = it.q.replace(/\[IMG\d+\]/g, '').trim() }
        else { it.image = typeof im === 'object' ? String(im.desc ?? 'صورة') : String(im); missed++ }
      } catch { it.image = typeof im === 'object' ? String(im.desc ?? 'صورة') : String(im); missed++ }
    }
  }
  return { content, images, missed }
}
