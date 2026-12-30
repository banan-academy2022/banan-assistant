/** صفحة الطالب: «مهام اليوم» كلها بالترتيب وحالتها (أنجزها، المطلوبة الآن في بطاقة كبيرة، ثم الباقي)، وتحتها «تقدّمي». */
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import logoMark from '../assets/logo-mark.webp'
import { GUIDE } from './Guide'
import type { GKind } from './Guide'
import { N, SND, sb } from './core'
import { pathsCall } from './Paths'
import { BookSteps, started } from './BookTime'

export interface Todo { id: string; subj: string; title: string; kind: GKind | 'paper'; /** بدل شرح النوع */ tip?: string; note?: string; more?: ReactNode; label?: string; /** واجب دفتر يُقاس وقته: رقمه كما عند المشرف */ timed?: string; run: () => unknown }
/** مهام اليوم بأقسامها (الدروس، الواجبات، مهارتي): مكانها ورقمها لا يتغيّران. none: لا شيء فيها اليوم، فلا تُحسب */
export interface Fixed { id: string; sec: string; title: string; st: 'done' | 'todo' | 'none'; say?: string; todo?: Todo; undo?: () => Promise<unknown> }
export interface Done { id: string; title: string; undo?: () => Promise<unknown> }
const count = (n: number) => n === 1 ? 'مهمة واحدة' : n === 2 ? 'مهمتان' : `${N(n)} ${n <= 10 ? 'مهام' : 'مهمة'}`

export function Day({ fixed, name, cls, todo, done, live, feel, prog, exams, extra, later = [], onWelcome, err }: { fixed?: Fixed[]; later?: string[]; name: string; cls?: string; todo: Todo[]; done: Done[]; live?: ReactNode; feel?: ReactNode; prog?: ReactNode; /** امتحانات الأسبوع: منفصلة عن المهام ولا تُحسب منها */ exams?: ReactNode; extra?: ReactNode; onWelcome: () => void; err?: string }) {
  const [help, setHelp] = useState(false), [bye, setBye] = useState(false), [pick, setPick] = useState<string | null>(null)
  if (fixed) { todo = fixed.flatMap((f) => f.st === 'todo' && f.todo ? [f.todo] : []); done = fixed.filter((f) => f.st === 'done') }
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
        <div className="dy-h"><h1>مهام اليوم</h1>
          <p>{!all ? 'لا مهام عليك اليوم.' : !now ? `أنجزت مهامك كلها، وعددها ${N(all)}.` : done.length ? `${won ? 'أحسنت! ' : ''}أنجزت ${N(done.length)} من ${N(all)}` : `عليك اليوم ${count(all)}. ${fixed?.[0].sec === 'امتحان الغد' ? 'ابدأ بامتحان الغد.' : fixed ? 'ابدأ بأي مادة تريدها.' : 'ابدأ بالأولى.'}`}</p>
          {all > 0 && <div className="dy-seg" aria-hidden="true">{Array.from({ length: all }, (_, i) => <i key={i} className={i < done.length ? 'on' : i === done.length ? 'at' : ''} />)}</div>}</div>
        {fixed && [...new Set(fixed.map((f) => f.sec))].map((sec) => { const own = fixed.filter((f) => f.sec === sec), n = own.filter((f) => f.st !== 'none').length, ok = own.filter((f) => f.st === 'done').length; return <section key={sec} className="dy-sec"><h2>{sec}{n > 0 && <small>{ok === n ? 'أنجزتها ✓' : ok ? `أنجزت ${N(ok)} من ${N(n)}` : count(n)}</small>}</h2><ol className="dy-day">{own.map((f) => { const i = fixed.filter((x) => x.st !== 'none').indexOf(f); return f.todo && f.todo === now ? <li key={f.id} className="n"><i>{N(i + 1)}</i><Next key={now.id} t={now} /></li>
          : f.st === 'todo' && f.todo ? <li key={f.id}><i>{N(i + 1)}</i><button type="button" className="dy-l" onClick={() => { SND.tap(); setWon(false); setPick(f.todo!.id); setTimeout(() => document.querySelector('.dy-day .n')?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60) }}><b dir="auto">{f.title}</b><small>{f.todo.subj}</small><em className="dy-go">{f.todo.timed && started(f.todo.timed) ? 'بدأت به، أكمله' : 'ابدأ بهذه'}</em></button></li>
          : <li key={f.id} className={f.st === 'done' ? 'd' : 'z'}><i aria-label={f.st === 'done' ? 'أنجزتها' : 'لا شيء اليوم'}>{f.st === 'done' ? '✓' : '–'}</i><div className="dy-l"><b dir="auto">{f.title}{f.say && <small>{f.say}</small>}</b>{f.undo && <Undo go={f.undo} />}</div></li> })}</ol></section> })}
        {!fixed && <ol className="dy-day">
          {done.map((d) => <li key={d.id} className="d"><i aria-label="أنجزتها">✓</i><div className="dy-l"><b dir="auto">{d.title}</b>{d.undo && <Undo go={d.undo} />}</div></li>)}
          {now && <li className="n"><i>{N(done.length + 1)}</i><Next key={now.id} t={now} /></li>}
          {rest.map((t, i) => <li key={t.id}><i>{N(done.length + i + 2)}</i><button type="button" className="dy-l" onClick={() => { SND.tap(); setWon(false); setPick(t.id); window.scrollTo({ top: 0, behavior: 'smooth' }) }}><b dir="auto">{t.title}</b><small>{t.subj}{t.note ? `، ${t.note}` : ''}</small></button></li>)}
        </ol>}
        {!now && <div className="dy-end">{all > 0 && <h2>انتهت دراستك اليوم</h2>}<p>{all > 0 ? exams ? 'لا شيء آخر عليك من مهام اليوم. وإن أردت فابدأ بهدف من تحضير امتحانك.' : 'لا شيء آخر عليك. أغلق الجهاز واسترح، ومهام الغد تظهر غدًا.' : 'وعندما يصلك واجب جديد تجده هنا.'}</p></div>}
        {later.length > 0 && <details className="dy-later"><summary>واجبات أيام قادمة، ليست لليوم</summary><ul>{later.map((x) => <li key={x} dir="auto">{x}</li>)}</ul></details>}
        {exams}
        {feel}
        {prog}
        {extra}
      </main>
    </div>
  )
}
/** تقدّمي: أيام الأسبوع، ثم كم خطوة قطع في كل مهارة. لا علامات. */
export function Progress({ week, skills }: { week: { day: string; n: number; done: number }[]; skills: { name: string; what: string; done: number; total: number }[] }) {
  const t = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Hebron' }), wd = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('ar', { weekday: 'long' }), L = skills.filter((s) => s.total > 0)
  return <section className="dy-prog"><h2>تقدّمي</h2>
    {week.length > 0 && <div className="dy-week">{week.map((d) => { const full = d.n > 0 && d.done >= d.n; return <div key={d.day} className={(full ? 'd' : '') + (d.day === t ? ' t' : d.day > t ? ' f' : '')}><i aria-label={full ? 'أنجز مهامه كلها' : d.n ? `أنجز ${N(d.done)} من ${N(d.n)}` : 'لا مهام'}>{full ? '✓' : d.n > 0 && d.day <= t ? `${N(d.done)}/${N(d.n)}` : ''}</i><span>{d.day === t ? 'اليوم' : wd(d.day)}</span></div> })}</div>}
    <ul>{L.map((s) => <li key={s.name}><div><b>{s.name}</b><span>{s.done >= s.total ? 'أكملتها' : s.done ? `${N(s.done)} من ${N(s.total)} ${s.what}` : 'لم تبدأ بعد'}</span></div><div className="dy-bar"><i style={{ width: `${Math.min(100, (s.done / s.total) * 100)}%` }} /></div></li>)}</ul></section>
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
      {t.timed ? t.note && <p>{t.note}.</p> : <p>{t.kind === 'paper' ? 'حلّه على دفترك أولًا، ثم ارجع واضغط «أنجزته».' : t.tip ?? GUIDE[t.kind].do}{t.note ? ` ${t.note}.` : ''}</p>}
      {t.more}
      {err && <p className="dy-err">{err}</p>}
      {t.timed ? <BookSteps item={t.timed} big="gd-hit" low="gd-low" onDone={async () => t.run()} /> : !sure ? <button type="button" className="gd-hit" onClick={() => (paper ? (SND.tap(), setSure(true)) : run())}>{paper ? 'أنجزته' : t.label ?? 'ابدأ'}</button>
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
      <div><h2>كيف أعرف أني انتهيت؟</h2><p>تظهر علامة ✓ بجانب كل مهمة، ويُكتب لك «أنجزت مهام اليوم كلها».</p></div>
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
