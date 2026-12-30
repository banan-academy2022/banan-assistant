/** 🖼️ «كلماتي بالإنجليزية» للطاقم: تشغيلها للصف، وكم كلمة عند كل طالب، وتجربة أي درس، وألبوم الكلمات كلها. */
import { useCallback, useEffect, useState } from 'react'
import { EmptyState, LoadingState, Notice } from '../../components/ui'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { useToast } from '../../pages/admin/shared'
import { VocabAlbum, VocabPlace, VocabPlay } from './VocabPlay'
import type { VLesson } from './VocabPlay'
import { LEVELS, PACES, SEXES, lessonName, setPace, setVoice } from './vocabKit'

interface Home { mgr: boolean; lessons: { id: string; lv: number; w: string[] }[]; classes: { id: number; name: string; on: boolean }[] }
interface Kid { id: number; name: string; start: string | null; next: string | null; words: number; kept: number; last: string | null; hard: string[] }
interface Cls { on: boolean; speed: number; voice: string; kids: Kid[] }
async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase!.functions.invoke('words', { body })
  if (error) throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.')
  if (data?.error) throw new Error(data.error)
  return data as T
}
export function VocabPlan() {
  const toast = useToast(), [h, setH] = useState<Home | null>(null), [err, setErr] = useState(''), [cid, setCid] = useState(0), [c, setC] = useState<Cls | null>(null), [busy, setBusy] = useState(false), [play, setPlay] = useState<VLesson | 'place' | null>(null), [lv, setLv] = useState(0), [move, setMove] = useState(0), [album, setAlbum] = useState(false), [sp, setSp] = useState(2), [vo, setVo] = useState('f')
  // ما يسمعه من يجرّب: سرعة الصف المختار، ويغيّرها من فوق الدرس دون أن تتغيّر على الطلاب
  useEffect(() => { if (c) { setSp(c.speed); setVo(c.voice); setVoice(c.voice) } }, [c])
  useEffect(() => { setPace(sp) }, [sp])
  const paces = (now: number, set: (n: number) => void, off = false) => PACES.map(([n], i) => <button key={n} type="button" className="mg-pick mg-chip" aria-pressed={now === i + 1} disabled={off} onClick={() => set(i + 1)}>{n}</button>)
  const home = useCallback(() => call<Home>({ action: 't_home' }).then((x) => { setH(x); return x }).catch((e) => { setErr(e.message); return null }), [])
  useEffect(() => { home().then((x) => { if (x) setCid((x.classes.find((k) => k.on) ?? x.classes[0])?.id ?? 0) }) }, [home])
  useEffect(() => { if (!cid) return; let on = true; setC(null); call<Cls>({ action: 't_class', class: cid }).then((x) => { if (on) setC(x) }).catch((e) => { if (on) setErr(e.message) }); return () => { on = false } }, [cid])
  const act = async (b: Record<string, unknown>, ok: string) => { setBusy(true); try { setC(await call<Cls>({ ...b, class: cid })); toast.ok(ok); if (b.action === 't_set') home(); setMove(0) } catch (e) { toast.fail(e) } finally { setBusy(false) } }
  const voices = (now: string, set: (v: string) => void, off = false) => SEXES.map(([v, n]) => <button key={v} type="button" className="mg-pick mg-chip" aria-pressed={now === v} disabled={off} onClick={() => set(v)}>{n}</button>)
  const tryVoice = (v: string) => { setVoice(v); setVo(v) } // قبل الرسم، فتُحمَّل ملفات الصوت المختار
  if (err) return <Notice tone="warn">{err}</Notice>
  if (!h) return <LoadingState rows={4} />
  if (play) return <div className="ps"><div className="rpl-full rpl-try"><p className="rpl-tag">تجربة: ترى الدرس كما يراه الطالب، ولا يُحفظ شيء</p><div className="vc-pace"><b>سرعة الصوت:</b>{paces(sp, setSp)}</div><div className="vc-pace"><b>الصوت:</b>{voices(vo, tryVoice)}</div>{play === 'place' ? <VocabPlace key={vo} onExit={() => setPlay(null)} onDone={async (n) => { toast.ok(`يبدأ من المستوى ${num(n)}: ${LEVELS[n - 1]}`) }} /> : <VocabPlay key={play.id} voice={vo} l={play} due={[]} api={{ done: async () => ({}) }} onExit={() => setPlay(null)} />}</div>{toast.node}</div>
  const name = h.classes.find((k) => k.id === cid)?.name
  return <div className="ps">
    {h.classes.length > 0 ? <div className="chips">{h.classes.map((k) => <button key={k.id} type="button" className="mg-pick mg-chip" aria-pressed={k.id === cid} onClick={() => setCid(k.id)}>{k.name}{k.on ? ' ✓' : ''}</button>)}</div> : <EmptyState title="لم تُشغَّل «كلماتي بالإنجليزية» لصفوفك بعد" text="يمكنك أن تجرّبي كل الدروس من هنا." />}
    {cid > 0 && (!c ? <LoadingState rows={3} /> : <>
      <section className="ps-say"><b>{name}: {c.on ? '«كلماتي بالإنجليزية» تعمل' : 'متوقفة'}</b><p>{c.on ? 'خمس كلمات في الدرس على الأكثر، بالصورة والصوت، ثم جمل قصيرة. وكل كلمة تعود للمراجعة بعد يوم، ثم بعد يومين، ثم أبعد، حتى تثبت.' : 'عند تشغيلها تدخل في «مهارتي» مع باقي المهارات، بالدور.'}</p>
        {h.mgr && <button type="button" className={c.on ? 'btn btn-ghost btn-sm' : 'btn btn-primary'} disabled={busy} onClick={() => act({ action: 't_set', on: !c.on }, c.on ? 'توقفت، وبقي ما تعلّموه محفوظًا' : 'بدأت تعمل')}>{c.on ? 'أوقفها لهذا الصف' : 'شغّلها لهذا الصف'}</button>}</section>
      {c.on && h.mgr && <section className="ps-st"><h3>الصوت في {name}</h3><div className="chips">{voices(c.voice, (v) => act({ action: 't_voice', voice: v }, 'تغيّر الصوت لهذا الصف'), busy)}</div><p className="muted">السرعة:</p><div className="chips">{paces(c.speed, (n) => act({ action: 't_speed', speed: n }, 'تغيّرت السرعة لهذا الصف'), busy)}</div><p className="muted">وعند الطالب زر «اسمعها على مهل» مع كل كلمة جديدة.</p></section>}
      {c.on && <section className="ps-st"><h3>كم كلمة عند كل طالب؟</h3><ul className="rpl-l">{c.kids.map((k) => <li key={k.id}><span><b>{k.name}</b><small className="muted">{!k.start ? 'لم يبدأ بعد' : `تعلّم ${num(k.words)}، وثبت منها ${num(k.kept)}. ${k.next ? `درسه التالي: ${lessonName(k.next)}` : 'أنهى كل الدروس'}`}</small>{k.hard.length > 0 && <small>تكرّر خطؤه في: <bdi>{k.hard.join(', ')}</bdi></small>}</span>
        <button type="button" className="btn btn-ghost btn-sm" aria-expanded={move === k.id} onClick={() => setMove(move === k.id ? 0 : k.id)}>غيّر مستواه</button>
        {move === k.id && <div className="rpl-k">{LEVELS.map((n, i) => <button key={n} type="button" className="mg-pick mg-chip" aria-pressed={!!k.start && h.lessons.find((l) => l.lv === i + 1)?.id === k.start} disabled={busy} onClick={() => act({ action: 't_start', student: k.id, level: i + 1 }, 'تغيّر المستوى')}>{num(i + 1)}. {n}</button>)}{k.start && <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => act({ action: 't_start', student: k.id, level: 0 }, 'سيجيب عن أسئلة البداية من جديد')}>أعد أسئلة البداية</button>}</div>}</li>)}</ul></section>}
    </>)}
    <section className="ps-st"><h3>جرّب الدروس كما يراها الطالب</h3><button type="button" className="btn btn-ghost btn-sm" onClick={() => setPlay('place')}>جرّب أسئلة البداية</button>{LEVELS.map((n, i) => { const L = h.lessons.filter((l) => l.lv === i + 1); return <div key={n} className="gp"><button type="button" className="gp-h" aria-expanded={lv === i + 1} onClick={() => setLv(lv === i + 1 ? 0 : i + 1)}><span className="sq-n" aria-hidden="true">{num(i + 1)}</span><span><b>{n}</b><small className="muted">{num(L.length)} درسًا</small></span></button>
      {lv === i + 1 && <ul className="rpl-l">{L.map((l) => <li key={l.id}><span><b>{lessonName(l.id)}</b><small className="muted" dir="ltr">{l.w.join(', ')}</small></span><button type="button" className="btn btn-ghost btn-sm" onClick={() => { setPlay({ id: l.id, w: l.w }); window.scrollTo(0, 0) }}>جرّبه</button></li>)}</ul>}</div> })}</section>
    <section className="ps-st"><h3>كل الكلمات بصورها</h3><button type="button" className="btn btn-ghost btn-sm" aria-expanded={album} onClick={() => setAlbum(!album)}>{album ? 'أغلق الألبوم' : 'افتح الألبوم'}</button>{album && <VocabAlbum key={vo} words={null} bare />}</section>
    {toast.node}</div>
}
