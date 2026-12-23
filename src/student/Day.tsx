/** صفحة الطالب: المطلوب الآن في بطاقة واحدة، وبعده الباقي بالترتيب، ثم ما أنجزه. */
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import logoMark from '../assets/logo-mark.webp'
import { GUIDE } from './Guide'
import type { GKind } from './Guide'
import { N, SND, sb } from './core'
import { pathsCall } from './Paths'

export interface Todo { id: string; subj: string; title: string; kind: GKind | 'paper'; note?: string; more?: ReactNode; label?: string; run: () => unknown }
export interface Done { id: string; title: string; undo?: () => Promise<unknown> }
const count = (n: number) => n === 1 ? 'واجب واحد' : n === 2 ? 'واجبان' : `${N(n)} ${n <= 10 ? 'واجبات' : 'واجبًا'}`

export function Day({ name, cls, todo, done, live, feel, extra, onWelcome, err }: { name: string; cls?: string; todo: Todo[]; done: Done[]; live?: ReactNode; feel?: ReactNode; extra?: ReactNode; onWelcome: () => void; err?: string }) {
  const [help, setHelp] = useState(false), [bye, setBye] = useState(false), [pick, setPick] = useState<string | null>(null)
  const was = useRef(done.length), [won, setWon] = useState(false)
  useEffect(() => { if (done.length > was.current) { setWon(true); setPick(null); window.scrollTo({ top: 0, behavior: 'smooth' }) } was.current = done.length }, [done.length])
  const now = todo.find((t) => t.id === pick) ?? todo[0], rest = todo.filter((t) => t !== now), all = todo.length + done.length
  if (help) return <Help onClose={() => setHelp(false)} onWelcome={() => { setHelp(false); onWelcome() }} />
  return (
    <div className="dy">
      <header className="dy-top"><img src={logoMark} alt="" width={40} height={40} /><div><b>{name}</b><small>{cls}</small></div>
        <button type="button" onClick={() => setHelp(true)}>مساعدة</button><button type="button" className="lo" onClick={() => setBye(true)}>خروج</button></header>
      {bye && <div className="dy-bye" role="alertdialog" aria-label="تأكيد الخروج"><div><b>هل تريد الخروج من حسابك؟</b><p>ستحتاج إلى اسم المستخدم وكلمة السر لتدخل مرة أخرى.</p><div className="dy-row"><button type="button" className="gd-go" onClick={() => setBye(false)}>ابقَ هنا</button><button type="button" className="gd-low" onClick={() => sb?.auth.signOut()}>اخرج</button></div></div></div>}
      <main>
        {err && <p className="dy-err">{err}</p>}
        {live}
        <div className="dy-h"><h1>{now ? won ? 'أحسنت! وهذا التالي' : done.length ? 'أكمل واجباتك' : 'ابدأ من هنا' : all ? 'انتهت واجباتك اليوم' : 'لا واجبات عليك الآن'}</h1>
          {all > 0 && <><p>{done.length ? `أنجزت ${N(done.length)} من ${N(all)}` : `عليك ${count(all)} اليوم`}</p><div className="dy-seg" aria-hidden="true">{Array.from({ length: all }, (_, i) => <i key={i} className={i < done.length ? 'on' : ''} />)}</div></>}</div>
        {now ? <Next key={now.id} t={now} /> : <div className="dy-end"><p>{all ? 'أحسنت. يمكنك الآن أن تغلق الصفحة.' : 'يمكنك أن تغلق الصفحة.'} وعندما يصلك واجب جديد تجده هنا.</p></div>}
        {feel}
        {rest.length > 0 && <section><h2>بعد ذلك</h2><ol className="dy-list">{rest.map((t, i) => <li key={t.id}><button type="button" onClick={() => { SND.tap(); setWon(false); setPick(t.id); window.scrollTo({ top: 0, behavior: 'smooth' }) }}><i>{N(i + 2)}</i><span><b dir="auto">{t.title}</b><small>{t.subj}{t.note ? `، ${t.note}` : ''}</small></span></button></li>)}</ol></section>}
        {done.length > 0 && <section><h2>أنجزتها</h2><ul className="dy-done">{done.map((d) => <li key={d.id}><span dir="auto">{d.title}</span>{d.undo && <Undo go={d.undo} />}</li>)}</ul></section>}
        {extra}
      </main>
    </div>
  )
}
function Undo({ go }: { go: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false)
  return <button type="button" disabled={busy} onClick={() => { setBusy(true); go().catch(() => {}).finally(() => setBusy(false)) }}>لم أنجزه</button>
}
function Next({ t }: { t: Todo }) {
  const [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(''), paper = t.kind === 'paper'
  const run = async () => { SND.tap(); setErr(''); if (!paper) { t.run(); return } setBusy(true); try { await t.run(); SND.win() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } }
  return (
    <section className="dy-next"><small>{t.subj}{paper ? '، على الدفتر' : ''}</small><b dir="auto">{t.title}</b>
      <p>{t.kind === 'paper' ? 'حلّه على دفترك أولًا، ثم ارجع واضغط «أنجزته».' : GUIDE[t.kind].do}{t.note ? ` ${t.note}.` : ''}</p>
      {t.more}
      {err && <p className="dy-err">{err}</p>}
      {!sure ? <button type="button" className="gd-hit" onClick={() => (paper ? (SND.tap(), setSure(true)) : run())}>{paper ? 'أنجزته' : t.label ?? 'ابدأ'}</button>
        : <div className="dy-sure"><span>هل حللته كاملًا؟</span><div className="dy-row"><button type="button" className="gd-go" disabled={busy} onClick={run}>نعم، حللته</button><button type="button" className="gd-low" onClick={() => setSure(false)}>ليس بعد</button></div></div>}
    </section>
  )
}
function Help({ onClose, onWelcome }: { onClose: () => void; onWelcome: () => void }) {
  const [v, setV] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const send = async () => { setBusy(true); setMsg(''); try { await pathsCall({ action: 'pilot_issue', text: v, place: 'المساعدة' }); setV(''); setMsg('وصلت رسالتك إلى الإدارة. شكرًا لك.') } catch (e) { setMsg((e as Error).message) } finally { setBusy(false) } }
  return (
    <div className="gd"><main className="gd-box gd-help">
      <h1>مساعدة</h1>
      <div><h2>ماذا أفعل الآن؟</h2><p>ارجع إلى واجباتي، واضغط الزر الذي في البطاقة الكبيرة.</p></div>
      <div><h2>كيف أعرف أني انتهيت؟</h2><p>يظهر لك «انتهت واجباتك اليوم».</p></div>
      <div><h2>لم أعرف الحل</h2><p>حاول مرة أخرى. وإن تكرر الخطأ يصل الخبر إلى معلمتك لتشرح لك.</p></div>
      <div><h2>خرجت قبل أن أكمل</h2><p>لا بأس. ادخل مرة أخرى وستجد واجبك مكانه.</p></div>
      <button type="button" className="gd-go" onClick={onClose}>رجوع إلى واجباتي</button>
      <button type="button" className="gd-low" onClick={onWelcome}>أعد عليّ التجربة الأولى</button>
      <label>هل تعطّل شيء؟ اكتب ما حدث<textarea rows={3} maxLength={500} value={v} onChange={(e) => setV(e.target.value)} placeholder="مثال: لم يعمل زر التسجيل" /></label>
      <button type="button" className="gd-low" disabled={busy || v.trim().length < 2} onClick={send}>أرسل إلى الإدارة</button>
      {msg && <p role="status">{msg}</p>}
    </main></div>
  )
}
