/**
 * اختيار صفحات الدرس من الكتاب نفسه: تُعرض صفحات الكتاب مصغّرة، والمعلمة تلمس صفحة البداية ثم صفحة النهاية.
 * الأرقام المعروضة والمُرجَعة هي أرقام الكتاب المطبوعة (رقم صفحة الملف − فرق الترقيم).
 * مكتبة عرض PDF تُحمَّل عند الحاجة فقط حتى لا يكبر حجم الموقع.
 */
import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Dialog } from '../../components/ui'
import { num } from '../../lib/dates'
import { booksApi } from './api'
import type { Textbook } from './api'

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/'
/* eslint-disable @typescript-eslint/no-explicit-any */
let libP: Promise<any> | null = null
const lib = () => (libP ??= import(/* @vite-ignore */ PDFJS + 'pdf.min.mjs').then((m) => { m.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs'; return m }))
const docs = new Map<string, Promise<any>>()
function openDoc(path: string) {
  if (!docs.has(path)) {
    docs.set(path, (async () => {
      const [pdfjs, url] = await Promise.all([lib(), booksApi.fileUrl(path)])
      if (!url) throw new Error('تعذّر فتح ملف الكتاب.')
      return pdfjs.getDocument({ url, disableAutoFetch: true, rangeChunkSize: 262144 }).promise
    })().catch((e) => { docs.delete(path); throw e }))
  }
  return docs.get(path)!
}

function PageThumb({ doc, index, width, onReady, label, fixed }: { doc: any; index: number; width: number; onReady?: () => void; label?: string; fixed?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  const [done, setDone] = useState(false)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) { setSeen(true); io.disconnect() } }, { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    if (!seen) return
    let task: any, dead = false
    doc.getPage(index).then((p: any) => {
      if (dead || !ref.current) return
      const v1 = p.getViewport({ scale: 1 })
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      const vp = p.getViewport({ scale: (width / v1.width) * ratio })
      const c = ref.current
      c.width = vp.width; c.height = vp.height
      if (fixed) { c.style.width = vp.width / ratio + 'px'; c.style.height = vp.height / ratio + 'px' }
      task = p.render({ canvasContext: c.getContext('2d'), viewport: vp })
      task.promise.then(() => { if (!dead) setDone(true); onReady?.() }).catch(() => {})
    })
    return () => { dead = true; task?.cancel?.() }
  }, [seen, doc, index, width]) // eslint-disable-line react-hooks/exhaustive-deps
  return <div ref={box} className={'pp-canvas' + (done ? ' done' : '')}><canvas ref={ref} />{!done && <span className="pp-load">{label}</span>}</div>
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export function PagePicker({ book, from, to, onPick, onClose, canFix, onOffset }: {
  book: Textbook; from?: number; to?: number; onPick: (from: number, to: number) => void; onClose: () => void
  canFix?: boolean; onOffset?: (offset: number) => void
}) {
  const [off, setOff] = useState(book.pageOffset || 0)
  const [fixVal, setFixVal] = useState('')
  const [fixMsg, setFixMsg] = useState('')
  // نعمل داخليًا بأرقام صفحات الملف
  const [a, setA] = useState<number | null>(from ? from + off : null)
  const [b, setB] = useState<number | null>(to ? to + off : null)
  const [doc, setDoc] = useState<unknown>(null)
  const [err, setErr] = useState('')
  const [zoom, setZoom] = useState<number | null>(null)
  const [jump, setJump] = useState('')
  const grid = useRef<HTMLDivElement>(null)

  useEffect(() => { openDoc(book.storagePath).then(setDoc).catch((e) => setErr(e instanceof Error ? e.message : 'تعذّر فتح الكتاب.')) }, [book.storagePath])
  // انتقل إلى بداية الاختيار عند الفتح
  useEffect(() => { if (doc && a) setTimeout(() => goTo(a), 50) }, [doc]) // eslint-disable-line react-hooks/exhaustive-deps

  const total: number = (doc as { numPages?: number } | null)?.numPages ?? 0
  const printed = (i: number) => i - off
  const label = (i: number) => (printed(i) >= 1 ? `ص ${num(printed(i))}` : 'غلاف')
  const goTo = (i: number) => grid.current?.querySelector(`[data-p="${i}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })

  const tap = (i: number) => {
    if (a == null || b != null) { setA(i); setB(null); return }
    if (i < a) { setB(a); setA(i) } else setB(i)
  }
  const lo = a, hi = b ?? a
  const count = lo != null && hi != null ? hi - lo + 1 : 0
  const valid = lo != null && printed(lo) >= 1

  return (
    <Dialog open title={`اختر الصفحات — ${book.title}`} onClose={onClose}>
      <div className="pp">
        <div className="pp-bar">
          <span className="pp-hint">{a == null ? 'المس صفحة البداية' : b == null ? 'الآن المس صفحة النهاية (أو اعتمد صفحة واحدة)' : 'تم التحديد — المس أي صفحة لتبدأ من جديد'}</span>
          <form className="pp-jump" onSubmit={(e) => { e.preventDefault(); const n = Number(jump); if (n) goTo(n + off) }}>
            <input className="input" type="number" inputMode="numeric" min={1} placeholder="انتقل إلى صفحة" value={jump} onChange={(e) => setJump(e.target.value)} />
          </form>
        </div>
        {err ? <p className="muted">{err}</p> : !doc ? <p className="muted"><span className="mg-spin" /> يفتح الكتاب…</p> : (
          <div className="pp-grid" ref={grid}>
            {Array.from({ length: total }, (_, k) => k + 1).map((i) => {
              const inR = lo != null && hi != null && i >= lo && i <= hi
              return (
                <div key={i} data-p={i} className={'pp-page' + (inR ? ' in' : '') + (i === lo ? ' start' : '') + (i === hi && b != null ? ' end' : '')}>
                  <button type="button" className="pp-hit" onClick={() => tap(i)} aria-label={label(i)}>
                    <PageThumb doc={doc} index={i} width={200} label={label(i)} />
                    {i === lo && <span className="pp-tag">البداية</span>}
                    {i === hi && b != null && i !== lo && <span className="pp-tag end">النهاية</span>}
                  </button>
                  <div className="pp-foot">
                    <b>{label(i)}</b>
                    <button type="button" className="icon-btn" aria-label="تكبير" onClick={() => setZoom(i)}><Search size={15} /></button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
        <div className="pp-actions">
          <span>
            {valid && hi != null ? <>من <b>{label(lo!)}</b> إلى <b>{label(hi)}</b> · {num(count)} {count === 1 ? 'صفحة' : 'صفحات'}</> : 'لم تُحدَّد صفحات بعد'}
            {count > 60 && <small className="muted"> — الحد الأعلى ٦٠ صفحة</small>}
          </span>
          <button type="button" className="btn btn-primary" disabled={!valid} onClick={() => { onPick(printed(lo!), printed(hi!)); onClose() }}>اعتماد الصفحات</button>
        </div>
      </div>
      {zoom != null && !!doc && (
        <div className="pp-zoom" onClick={() => setZoom(null)}>
          <div className="pp-zoom-in" onClick={(e) => e.stopPropagation()}>
            <div className="pp-zoom-bar">
              <button type="button" className="btn btn-soft" disabled={zoom >= total} onClick={() => setZoom(zoom + 1)}>التالية</button>
              <b>{label(zoom)}</b>
              <button type="button" className="btn btn-soft" disabled={zoom <= 1} onClick={() => setZoom(zoom - 1)}>السابقة</button>
              <button type="button" className="icon-btn" aria-label="إغلاق" onClick={() => setZoom(null)}><X size={18} /></button>
            </div>
            <PageThumb key={zoom} doc={doc} index={zoom} fixed width={Math.max(220, Math.min(760, window.innerWidth - 40, (window.innerHeight - (canFix ? 230 : 170)) / 1.414))} />
            {canFix && (
              <form className="pp-fix" onSubmit={async (e) => {
                e.preventDefault()
                const n = Number(fixVal)
                if (!n) return
                const o = zoom - n
                try { await booksApi.update(book.id, { pageOffset: o }); setOff(o); onOffset?.(o); setFixMsg('تم تصحيح ترقيم الكتاب كله.'); setFixVal('') } catch { setFixMsg('تعذّر الحفظ.') }
              }}>
                <label htmlFor="pp-fix">الرقم المطبوع على هذه الصفحة:</label>
                <input id="pp-fix" className="input" type="number" inputMode="numeric" min={1} value={fixVal} onChange={(e) => setFixVal(e.target.value)} />
                <button type="submit" className="btn btn-soft" disabled={!fixVal}>صحّح الترقيم</button>
                {fixMsg && <small className="muted">{fixMsg}</small>}
              </form>
            )}
            <div className="pp-zoom-bar">
              <button type="button" className="btn btn-primary" onClick={() => { tap(zoom); setZoom(null) }}>{a == null || b != null ? 'اجعلها صفحة البداية' : 'اجعلها صفحة النهاية'}</button>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  )
}
