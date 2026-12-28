/** واجب الدفتر: «ابدأ الآن» قبل أن يكتب، ثم «انتهيت»، ثم سؤال قبل الإنهاء. الوقت بينهما للمشرف والإدارة، ولا يظهر للطالب عدّاد. */
import { useEffect, useState } from 'react'
import { SND, sb } from './core'

let OPEN: Record<string, string> = {} // ما بدأ به ولم ينهِه، من الخادم
export const loadBooks = async () => { try { const { data } = (await sb?.rpc('book_open')) ?? {}; if (data) OPEN = data as Record<string, string> } catch { /* */ } }
export const started = (item: string) => !!OPEN[item]
/** الوقت لا يمنع الواجب: إن تعطل حفظه أكمل الطالب كالمعتاد */
const mark = async (item: string, end: boolean) => { try { return ((await sb?.rpc('book_mark', { p_item: item, p_end: end }))?.data as string | null) ?? null } catch { return null } }
const clock = (d: string) => { const x = new Date(d); return `${(x.getHours() + 11) % 12 + 1}:${String(x.getMinutes()).padStart(2, '0')}`.replace(/\d/g, (c) => '٠١٢٣٤٥٦٧٨٩'[+c]) }

export function BookSteps({ item, onDone, big, low }: { item: string; onDone: () => Promise<unknown>; /** زر الشاشة: كبير، وثانوي */ big: string; low: string }) {
  const [at, setAt] = useState<string | null>(OPEN[item] ?? null), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  useEffect(() => { setAt(OPEN[item] ?? null); setSure(false) }, [item])
  const begin = async () => { SND.tap(); setBusy(true); const t = (await mark(item, false)) ?? new Date().toISOString(); OPEN[item] = t; setAt(t); setBusy(false) }
  const end = async () => { setBusy(true); setErr(''); try { await onDone(); await mark(item, true); delete OPEN[item]; SND.win() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } }
  if (!at) return <div className="bk"><p>جهّز دفترك وقلمك. عندما تبدأ بالكتابة اضغط «ابدأ الآن».</p><button type="button" className={big} disabled={busy} onClick={begin}>ابدأ الآن</button></div>
  if (!sure) return <div className="bk"><p className="on"><b>بدأت الساعة {clock(at)}.</b> اكتب في دفترك. وعندما تنهي الواجب كله ارجع واضغط «انتهيت».</p><button type="button" className={big} onClick={() => { SND.tap(); setSure(true) }}>انتهيت</button></div>
  return <div className="bk ask" role="group" aria-label="تأكيد الإنهاء"><b>هل أنت متأكد أنك أنهيت الواجب كاملًا وبشكل صحيح؟</b><p>راجعه مرة واحدة قبل أن تجيب: هل تركت سؤالًا؟ هل خطك واضح؟</p>{err && <p className="dy-err">{err}</p>}
    <div className="dy-row"><button type="button" className={big === 'gd-hit' ? 'gd-go' : big} disabled={busy} onClick={end}>نعم، أنهيته</button><button type="button" className={low} disabled={busy} onClick={() => { SND.tap(); setSure(false) }}>لا، سأراجعه</button></div></div>
}
