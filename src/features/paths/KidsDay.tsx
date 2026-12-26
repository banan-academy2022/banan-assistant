/** مشرف الصفوف التي لا تعمل بأهداف الدرس بعد: ماذا بقي على كل طالب من طلابه اليوم. للاطّلاع فقط */
import { useCallback, useEffect, useState } from 'react'
import { LoadingState, Notice } from '../../components/ui'
import { num } from '../../lib/dates'
import { rpc, wd } from './PeriodDesk'
import './paths-staff.css'

interface I { t: string; subj: string; on: 'book' | 'screen' | 'voice'; st: 'todo' | 'said' | 'done' | 'back'; due: string | null }
interface K { id: number; name: string; cname: string; items: I[]; exams: { subj: string; title: string; day: string }[] }
const ON = { book: 'على الدفتر', voice: 'تسجيل صوتي', screen: 'على الجهاز' }, ST = { todo: 'لم ينجزه بعد', said: 'يقول إنه أنجزه', done: 'أنجزه', back: 'عاد إليه ليكمله' }
const left = (n: number) => n === 1 ? 'بقيت عليه مهمة واحدة' : n === 2 ? 'بقيت عليه مهمتان' : `بقيت عليه ${num(n)} ${n < 11 ? 'مهام' : 'مهمة'}`
const N = (k: K) => k.items.filter((i) => i.st === 'todo' || i.st === 'back').length

export function KidsDay({ onLeft }: { onLeft?: (n: number) => void }) {
  const [d, setD] = useState<K[] | null>(null), [err, setErr] = useState(''), [open, setOpen] = useState(0)
  const load = useCallback(() => rpc<K[]>('my_kids_day').then((x) => { setD(x); setErr('') }).catch((e) => setErr(e.message)), [])
  useEffect(() => { load(); const f = () => { if (!document.hidden) load() }, i = setInterval(f, 120_000); document.addEventListener('visibilitychange', f); return () => { clearInterval(i); document.removeEventListener('visibilitychange', f) } }, [load])
  useEffect(() => { if (d) onLeft?.(d.filter(N).length) }, [d, onLeft])
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!d) return <LoadingState rows={3} />
  if (!d.length) return null
  // الصف وامتحاناته مرة واحدة، ثم الطلاب: من بقي عليه أكثر أولًا
  return <section className="wt"><h2>طلابك اليوم</h2>{[...new Set(d.map((k) => k.cname))].map((c) => { const l = d.filter((k) => k.cname === c).sort((a, b) => N(b) - N(a)), some = l.filter((k) => k.items.length), none = l.filter((k) => !k.items.length)
    return <div key={c} className="ps-st kd"><h3>{c}</h3>
      {l[0].exams.map((e) => <p key={e.day + e.subj} className="kd-e"><b>{e.subj}: {e.title}</b> {wd(e.day)}</p>)}
      {some.map((k) => { const n = N(k), on = open === k.id
        return <div key={k.id} className={'wt-k' + (n ? '' : ' fin')}><button type="button" className="gp-h" aria-expanded={on} onClick={() => setOpen(on ? 0 : k.id)}><span className="sq-n" aria-hidden="true">{n ? num(n) : '✓'}</span><span><b>{k.name}</b><small className="muted">{n ? left(n) : 'أنهى ما عليه'}</small></span></button>
          {on && <ul className="wt-l">{k.items.map((i, j) => <li key={j} className={i.st}><div className="wt-t"><b dir="auto">{i.t}</b><em>{ST[i.st]}</em></div><small className="muted">{[i.subj, ON[i.on], i.due && `موعده ${wd(i.due)}`].filter(Boolean).join('، ')}</small></li>)}</ul>}</div> })}
      {none.length > 0 && <p className="muted">{some.length ? 'لا واجبات على: ' : 'لا واجبات في النظام على: '}{none.map((k) => k.name.split(' ').slice(0, 2).join(' ')).join('، ')}</p>}
    </div> })}</section>
}
