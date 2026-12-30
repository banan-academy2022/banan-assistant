/** 👂 برنامج السماع للطاقم: أين كل طالب، وتجربة اختبار البداية وأي درس بلا حفظ. */
import { useCallback, useEffect, useState } from 'react'
import { LoadingState, Notice } from '../../components/ui'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { useToast } from '../../pages/admin/shared'
import { ListenPlace, ListenPlay } from './ListenPlay'
import { SKILL, STAGES } from './listenKit'
import type { LPack, Rev, Rung } from './listenKit'

interface Kid { id: number; name: string; cls: string; start: string | null; next: string | null; done: number; best: number; span: number; replays: number; weak: string[]; stuck: string[]; last: string | null }
interface Home { mgr: boolean; index: { id: string; stage: number; t: string; ar: string }[]; kids: Kid[] }
async function call<T>(body: Record<string, unknown>, stage = 1): Promise<T> {
  const { data, error } = await supabase!.functions.invoke(stage > 4 ? 'listen-b' : 'listen', { body })
  if (error) throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.')
  if (data?.error) throw new Error(data.error)
  return data as T
}
const head = (name: string) => (_: unknown, __: unknown, back: () => void) => <header className="lz-top"><button type="button" onClick={back}>→ رجوع</button><b>{name}</b></header>
export function ListenPlan() {
  const toast = useToast(), [h, setH] = useState<Home | null>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [st, setSt] = useState(0), [move, setMove] = useState(0), [play, setPlay] = useState<LPack | { items: Rev[]; ladder: Rung[] } | null>(null)
  const load = useCallback(() => call<Home>({ action: 't_home' }).then(setH).catch((e) => setErr(e.message)), [])
  useEffect(() => { load() }, [load])
  const run = async <T,>(f: () => Promise<T>) => { setBusy(true); try { return await f() } catch (e) { toast.fail(e); return null } finally { setBusy(false) } }
  const open = async (id: string | null) => { const x = await run<LPack | { items: Rev[]; ladder: Rung[] }>(() => (id ? call<LPack>({ action: 't_get', lesson: id }, Number(id[0])) : call<{ items: Rev[]; ladder: Rung[] }>({ action: 't_place' }))); if (x) { setPlay(x); window.scrollTo(0, 0) } }
  const start = async (k: number, s: number) => { const x = await run(() => call<Home>({ action: 't_start', student: k, stage: s })); if (x) { setH(x); setMove(0); toast.ok(s ? 'تغيّرت بدايته' : 'سيعيد اختبار البداية') } }
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!h) return <LoadingState rows={4} />
  const name = (id: string) => { const l = h.index.find((x) => x.id === id); return l ? `الدرجة ${num(l.stage)}: ${l.ar}` : '' }, out = () => setPlay(null)
  if (play) return <div className="ps"><div className="rpl-full rpl-try"><p className="rpl-tag">تجربة: ترى الدرس كما يراه الطالب، ولا يُحفظ شيء</p>{'lesson' in play
    ? <ListenPlay pack={play} api={{ done: async () => ({}) }} onExit={out} frame={{ head: head(play.lesson.ar), end: (x) => <div className="lz"><main><div className="lz-c"><h1>{x.ok ? 'أتقن الدرس' : 'يعيد الدرس مرة أخرى'}</h1><p>هذه نهاية الدرس عند الطالب.</p><button type="button" className="lz-go" onClick={out}>رجوع</button></div></main></div> }} />
    : <ListenPlace items={play.items} ladder={play.ladder} grade={6} api={{}} head={head('اختبار البداية')} onExit={out} go="رجوع" onDone={async (s, n) => { toast.ok(`يبدأ من الدرجة ${num(s)}: ${STAGES[s - 1]}. وأمسك جملة من ${num(n)} كلمات`) }} />}</div>{toast.node}</div>
  return <div className="ps">
    <section className="ps-say"><b>برنامج السماع بالإنجليزية: على حساب التجربة وحده الآن</b><p>ثماني درجات، وفي كل درجة خمسة دروس. وفي كل درس «سلّم الذاكرة»: جملة يسمعها مرة واحدة ويرتّبها من ذاكرته، وتطول كلما أصاب.</p></section>
    {h.kids.length > 0 && <section className="ps-st"><h3>أين وصل كل طالب؟</h3><ul className="rpl-l">{h.kids.map((k) => <li key={k.id}><span><b>{k.name}</b> <small className="muted">{k.cls}. {!k.start ? 'لم يبدأ بعد' : k.next ? `درسه الآن: ${name(k.next)}` : 'أنهى كل الدروس'}</small>
      {k.start && <small>أطول جملة أمسكها: {num(k.best)} كلمات. {k.done > 0 && `الدروس التي أنهاها: ${num(k.done)}. إعادة السماع في الدرس الواحد: ${num(k.replays)}.`}</small>}{k.weak.length > 0 && <small>أكثر ما يخطئ فيه: {k.weak.map((w) => SKILL[w]).join('، ')}</small>}{k.stuck.length > 0 && <small><b>يحتاج إلى مساعدتك في:</b> {k.stuck.map(name).join('، ')}</small>}</span>
      <button type="button" className="btn btn-ghost btn-sm" aria-expanded={move === k.id} onClick={() => setMove(move === k.id ? 0 : k.id)}>غيّر بدايته</button>
      {move === k.id && <div className="rpl-k">{STAGES.map((s, i) => <button key={s} type="button" className="mg-pick mg-chip" aria-pressed={k.start === `${i + 1}.1`} disabled={busy} onClick={() => start(k.id, i + 1)}>{num(i + 1)}. {s}</button>)}{k.start && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => start(k.id, 0)}>أعد اختبار البداية</button>}</div>}</li>)}</ul></section>}
    <section className="ps-st"><h3>جرّب الدروس كما يراها الطالب</h3><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => open(null)}>جرّب اختبار البداية</button>
      {STAGES.map((s, i) => <div key={s} className="gp"><button type="button" className="gp-h" aria-expanded={st === i + 1} onClick={() => setSt(st === i + 1 ? 0 : i + 1)}><span className="sq-n" aria-hidden="true">{num(i + 1)}</span><span><b>{s}</b><small className="muted">٥ دروس</small></span></button>
        {st === i + 1 && <ul className="rpl-l">{h.index.filter((l) => l.stage === i + 1).map((l) => <li key={l.id}><span><b>{l.ar}</b><small className="muted"><bdi>{l.t}</bdi></small></span><button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => open(l.id)}>جرّبه</button></li>)}</ul>}</div>)}</section>
    {toast.node}</div>
}
