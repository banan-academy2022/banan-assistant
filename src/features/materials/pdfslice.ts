/**
 * قصّ صفحات الدرس من ملف الكتاب داخل المتصفح، ثم إرسال الصفحات فقط لمحرك التوليد.
 * السبب: فتح كتاب كامل (عشرات الميغابايت) على الخادم يتجاوز حدود المعالجة المجانية.
 * المكتبة تُحمَّل عند الحاجة فقط.
 */
import { booksApi } from './api'

/* eslint-disable @typescript-eslint/no-explicit-any */
const PDFLIB = 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.esm.min.js'
let libP: Promise<any> | null = null
const lib = () => (libP ??= import(/* @vite-ignore */ PDFLIB).catch((e) => { libP = null; throw e }))

// نحتفظ بآخر كتابين فقط في الذاكرة
const cache = new Map<string, Promise<any>>()
function loadDoc(path: string) {
  if (!cache.has(path)) {
    if (cache.size >= 2) cache.delete(cache.keys().next().value as string)
    cache.set(path, (async () => {
      const [m, url] = await Promise.all([lib(), booksApi.fileUrl(path)])
      if (!url) throw new Error('تعذّر فتح ملف الكتاب.')
      const res = await fetch(url)
      if (!res.ok) throw new Error('تعذّر تنزيل ملف الكتاب.')
      return m.PDFDocument.load(await res.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false })
    })().catch((e) => { cache.delete(path); throw e }))
  }
  return cache.get(path)!
}

function toB64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

/** يقصّ الصفحات (بأرقام صفحات الملف، من 1) ويعيدها ملف PDF بصيغة base64، مع عدد صفحات الكتاب */
export async function slicePdf(path: string, fromPdf: number, toPdf: number, max = 40) {
  const [m, src] = await Promise.all([lib(), loadDoc(path)])
  const n: number = src.getPageCount()
  const a = Math.max(1, Math.min(n, fromPdf)), b = Math.max(a, Math.min(n, toPdf, a + max - 1))
  const out = await m.PDFDocument.create()
  const pages = await out.copyPages(src, Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i))
  pages.forEach((p: any) => out.addPage(p))
  const bytes: Uint8Array = await out.save()
  if (bytes.length > 40 * 1024 * 1024) throw new Error('صفحات الدرس كبيرة الحجم جدًا. اختر صفحات أقل.')
  return { b64: toB64(bytes), from: a, to: b, total: n }
}
/* eslint-enable @typescript-eslint/no-explicit-any */
