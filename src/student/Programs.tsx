/** ✍️ برامج الكتابة والإملاء والقواعد وفهم المقروء وحل المسائل عند الطالب: أول مرة أسئلة قصيرة تحدد البداية، ثم درس بعد درس. */
import { useEffect, useState } from 'react'
import { PROGS, ProgPlace, ProgPlay, progFn } from '../features/paths/ProgPlay'
import type { PLesson, PStep, Prog, ProgApi } from '../features/paths/ProgPlay'
import { SND, sb } from './core'

export interface PLang { prog: Prog; name: string; place: boolean; grade: number; next: string | null; today: number; /** دوره اليوم: البرامج تتناوب */ turn: boolean; steps: { id: string; stage: number; title: string; st: 'done' | 'skip' | 'open' | 'lock'; back: string | null }[] }
async function call<T>(g: Prog, body: Record<string, unknown>): Promise<T> {
  if (!sb) throw new Error('الموقع غير متصل.')
  const { data, error } = await sb.functions.invoke(progFn(g, body), { body })
  if (error) throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.')
  if (data?.error) throw new Error(data.error)
  return data as T
}
export const progList = async () => (await Promise.all(PROGS.map((g) => call<PLang & { on: boolean }>(g, { action: 'list' }).catch(() => null)))).filter((x): x is PLang & { on: boolean } => !!x?.on)
export const progStep = (l: PLang) => l.steps.find((x) => x.id === l.next)
/** كم برنامجًا في اليوم: أربع مهام على الأكثر مع الواجبات والدروس، وواحد على الأقل. يدور الدور بالأيام، والجمعة والأحد راحة.
 *  القاعدة نفسها في skills-tasks/watch.ts (شاشة المشرف). ما أعادته المعلمة يظهر دائمًا. */
export function todayPrograms<T extends { id: string; back: boolean }>(open: T[], others: number, done: number, today: string): T[] {
  const t = Date.parse(today + 'T12:00:00Z'), wd = new Date(t).getUTCDay(), off = wd === 5 || wd === 0, back = open.filter((x) => x.back)
  const K = ['rdar', 'pg', 'rden'], at = Math.floor(t / 86400_000) % 3, rank = (id: string) => (K.indexOf(id.startsWith('pg') ? 'pg' : id) - at + 3) % 3
  const seats = off ? 0 : Math.max(0, Math.max(1, 4 - others) - done - back.length)
  return [...back, ...open.filter((x) => !x.back).sort((a, b) => rank(a.id) - rank(b.id)).slice(0, seats)]
}
export function Program({ l, onExit }: { l: PLang; onExit: () => void }) {
  const [d, setD] = useState<{ lesson: PLesson; note: string | null; parts: Record<string, string> | null; sent: boolean } | null>(null), [err, setErr] = useState(''), g = l.prog
  useEffect(() => { if (!l.place && l.next) call<NonNullable<typeof d>>(g, { action: 'get', lesson: l.next }).then(setD).catch((e) => setErr(e.message)) }, [g, l.place, l.next])
  const api: ProgApi = { ok: SND.tap, tap: SND.tap, win: SND.win, done: async (x) => (await call<{ ok: boolean }>(g, { action: 'done', lesson: l.next, ...x })).ok, text: async (parts, send) => { await call(g, { action: 'text', lesson: l.next, parts, send }) } }
  if (l.place) return <ProgPlace g={g} grade={l.grade} api={api} onExit={onExit} get={(stage) => call<{ stage: number; steps: PStep[]; tx?: PLesson['tx'] }>(g, { action: 'probe', stage })} onDone={async (stage, log) => { await call(g, { action: 'placed', stage, log }); SND.win() }} />
  if (!d) return <div className="rp"><header className="rp-top"><button type="button" onClick={onExit}>→ رجوع</button></header><main><div className="rp-c">{err ? <p className="rp-err">{err}</p> : <p>لحظة…</p>}</div></main></div>
  return <ProgPlay l={d.lesson} note={d.note} parts={d.parts} sent={d.sent} api={api} onExit={onExit} />
}
