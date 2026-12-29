/** حسابات التدريب (t01…): أكثر من شخص على الحساب الواحد. يكتب المتدرّب اسمه أول الدخول، ولكل اسم تقدّمه (train_people). */
import { useCallback, useEffect, useState } from 'react'
import { SND, sb } from './core'

export interface Person { id: number; name: string }
interface State { me: Person | null; people: Person[] }
const KEY = 'banan-trainee'
const mine = () => { try { return Number(sessionStorage.getItem(KEY)) || 0 } catch { return 0 } }
const keep = (id: number) => { try { if (id) sessionStorage.setItem(KEY, String(id)); else sessionStorage.removeItem(KEY) } catch { /* */ } }
async function rpc<T>(fn: string, args: object = {}): Promise<T> {
  const { data, error } = await sb!.rpc(fn, args)
  if (error) throw new Error(error.code === 'P0001' ? error.message : 'لم يتم. تأكد من الإنترنت، ثم حاول مرة أخرى.')
  return data as T
}

/** من يتدرّب الآن؟ ويتأكد كل ٢٠ ثانية أن الحساب ما زال له، فلا يختلط تقدّم شخصين */
export function useTrainee(on: boolean) {
  const [me, setMe] = useState<Person | null>(null), [st, setSt] = useState<State | null>(null), [err, setErr] = useState(''), [lost, setLost] = useState(false)
  const load = useCallback(async () => {
    try {
      const s = await rpc<State>('train_state'), id = mine()
      setSt(s); setErr('')
      if (id && s.me?.id === id) setMe(s.me)
      else { if (id) { keep(0); setLost(true) } setMe(null) }
    } catch (e) { setErr((e as Error).message) }
  }, [])
  useEffect(() => {
    if (!on) return
    void load()
    const f = () => { if (!document.hidden && mine()) void load() }, t = setInterval(f, 20_000)
    document.addEventListener('visibilitychange', f)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', f) }
  }, [on, load])
  return { me, st, err, lost, load, enter: (p: Person) => { keep(p.id); setLost(false); setMe(p) }, leave: () => { keep(0); setMe(null); setLost(false); void load() } }
}

export function Who({ t, user, onOut }: { t: ReturnType<typeof useTrainee>; user: string; onOut: () => void }) {
  const [name, setName] = useState(''), [same, setSame] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const go = async (a: { p_name?: string; p_id?: number; p_resume?: boolean }) => {
    SND.tap(); setBusy(true); setErr('')
    try {
      const r = await rpc<{ exists?: boolean; name?: string; me?: Person }>('train_enter', a)
      if (r.me) t.enter(r.me); else { setSame(r.name ?? name); setBusy(false) }
    } catch (e) { setErr((e as Error).message); setBusy(false) }
  }
  return (
    <div className="sp-app">
      <header className="sp-top"><div><b>حساب التدريب</b><small dir="ltr">{user}</small></div><button type="button" className="sp-out" onClick={onOut}>خروج</button></header>
      <main className="sp-main"><div className="sp-card tr-who">
        <h1>ما اسمك؟</h1>
        {t.lost && <p>دخل شخص آخر على هذا الحساب من جهاز ثانٍ. تقدّمك محفوظ باسمك.</p>}
        {(err || t.err) && <div className="sp-err">{err || t.err}</div>}
        {same ? <>
          <p>اسم «{same}» مسجّل من قبل. هل هذا أنت؟</p>
          <button type="button" className="sp-btn gold" disabled={busy} onClick={() => go({ p_name: name, p_resume: true })}>نعم، أكمل من حيث وصلت</button>
          <button type="button" className="sp-btn ghost" disabled={busy} onClick={() => { SND.tap(); setSame(''); setErr('اكتب اسمك مع اسم العائلة، حتى نميّزك.') }}>لا، أنا شخص آخر</button>
        </> : <>
          <form onSubmit={(e) => { e.preventDefault(); void go({ p_name: name }) }}>
            <label>اكتب اسمك واسم عائلتك<input value={name} maxLength={40} autoComplete="off" onChange={(e) => setName(e.target.value)} /></label>
            <button type="submit" className="sp-btn gold" disabled={busy || name.trim().length < 2}>{busy ? 'لحظة…' : 'ابدأ'}</button>
          </form>
          {!!t.st?.people.length && <><p>أو اختر اسمك إن تدرّبت هنا من قبل:</p><div className="tr-names">{t.st.people.map((p) => <button key={p.id} type="button" disabled={busy} onClick={() => go({ p_id: p.id })}>{p.name}</button>)}</div></>}
        </>}
      </div></main>
    </div>
  )
}
