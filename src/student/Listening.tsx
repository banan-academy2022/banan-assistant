/** 👂 السماع بالإنجليزية عند الطالب: اختبار البداية، ثم درس بعد درس، بإطار المهارات الجديد. */
import { useEffect, useState } from 'react'
import { AudioLines, Brain, Headphones, PencilLine } from 'lucide-react'
import { ListenPlace, ListenPlay } from '../features/paths/ListenPlay'
import { STAGES } from '../features/paths/listenKit'
import type { LPack, Rev, Rung } from '../features/paths/listenKit'
import type { Trip } from './Road'
import { Head, SkillEnd, SkillIntro, toGo } from './SkillShell'
import type { NextTask } from './SkillShell'
import { SND, sb } from './core'

export interface LState { on: boolean; place: boolean; start: number | null; next: { id: string; stage: number; t: string; ar: string } | null; left: number; today: number; more: boolean; grade: number }
async function call<T>(body: Record<string, unknown>, stage = 1): Promise<T> {
  if (!sb) throw new Error('الموقع غير متصل.')
  const { data, error } = await sb.functions.invoke(stage > 4 ? 'listen-b' : 'listen', { body })
  if (error) throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.')
  if (data?.error) throw new Error(data.error)
  return data as T
}
export const listenState = () => call<LState>({ action: 'list' }).then((x) => (x.on ? x : null))
const NAME = 'السماع بالإنجليزية'
/** طريقه من الدرجة التي بدأ منها */
const trip = (v: LState): Trip => { const at = v.next?.stage ?? 9, s0 = v.start ?? 1; return { stops: STAGES.flatMap((t, i) => (i + 1 < s0 ? [] : [{ t, st: i + 1 < at ? 'done' as const : i + 1 === at ? 'now' as const : 'later' as const }])), id: 'listen', name: NAME, at: '' } }
export function Listening({ v, next, onExit, onPlaced }: { v: LState; next: NextTask; onExit: () => void; onPlaced: () => void }) {
  const [d, setD] = useState<LPack | null>(null), [p, setP] = useState<{ items: Rev[]; ladder: Rung[] } | null>(null), [go, setGo] = useState(false), [ok, setOk] = useState(false), [err, setErr] = useState(''), id = v.next?.id, st = v.next?.stage ?? 1
  useEffect(() => { let on = true; const e = (x: Error) => { if (on) setErr(x.message) }; if (v.place) call<NonNullable<typeof p>>({ action: 'place' }).then((x) => { if (on) setP(x) }).catch(e); else if (id) call<LPack>({ action: 'get', lesson: id }, st).then((x) => { if (on) setD(x) }).catch(e); return () => { on = false } }, [v.place, id, st])
  const head = (at: number | undefined, n: number | undefined, back: () => void) => <Head name={NAME} at={at} n={n} onBack={back} />, api = { ok: SND.tap, win: SND.win }
  if (p && v.place) return <ListenPlace items={p.items} ladder={p.ladder} grade={v.grade} api={api} head={head} onExit={() => (ok ? onPlaced() : onExit())} go="ابدأ درسك الأول" onDone={async (stage, span) => { await call({ action: 'placed', stage, span }); setOk(true); SND.win() }} />
  if (!d || !v.next) return <div className="nk"><Head name={NAME} onBack={onExit} /><main>{err ? <p className="nk-box">{err}</p> : !v.place && !v.next ? <p className="nk-box">أنهيت كل دروس السماع. أحسنت.</p> : <p>لحظة…</p>}</main></div>
  const t = trip(v)
  if (!go) return <SkillIntro name={NAME} title={v.next.ar} trip={t} onBack={onExit} onGo={() => setGo(true)} does={[[AudioLines, 'كلمات تسمعها وتعرف معناها'], [Brain, 'جمل ترتّبها من ذاكرتك'], [Headphones, STAGES[st - 1]], [PencilLine, 'جملة تكتبها كما سمعتها']]} />
  return <ListenPlay pack={d} onExit={onExit} api={{ ...api, done: (r) => call({ action: 'done', lesson: d.lesson.id, ...r }, st) }} frame={{ head, end: (x) => <SkillEnd name={NAME} n={x.steps} next={next} title={x.ok ? `أحسنت، أتقنت: ${v.next!.ar}` : 'اقتربت كثيرًا'} say={x.ok ? toGo(t, v.left - 1, ['درس واحد', 'درسان', 'دروس', 'درسًا']) : 'سنعيد هذا الدرس مرة أخرى حتى تتقنه.'}>
    {x.again.length > 0 && <section className="nk-box"><p>اسمعها مرة أخيرة:</p><div className="nk-w" dir="ltr">{x.again.map(([s, f]) => <button key={s} type="button" onClick={f} style={{ textAlign: 'left', fontSize: 18, padding: '8px 16px' }}>{s}</button>)}</div></section>}</SkillEnd> }} />
}
