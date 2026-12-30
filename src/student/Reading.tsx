/** 📖 برنامج القراءة عند الطالب: أول مرة قراءة قصيرة تحدد البداية، ثم درس بعد درس. */
import { useEffect, useRef, useState } from 'react'
import { CircleHelp, Ear, Mic, Puzzle } from 'lucide-react'
import { ReadPlace, ReadPlaceTexts, ReadPlay } from '../features/paths/ReadPlay'
import type { Frame, PlayApi, Probe, RLesson, TextProbe } from '../features/paths/ReadPlay'
import type { Read } from '../features/paths/readText'
import { SND, sb } from './core'
import { pilotLog } from './Paths'
import { readTrip } from './Road'
import { Head, LastWords, SkillEnd, SkillIntro, toGo } from './SkillShell'
import type { NextTask } from './SkillShell'

export interface RLang { lang: 'ar' | 'en'; track: 'base' | 'creative'; place: boolean; /** اختبار البداية بنصوص كاملة، لا بحروف وكلمات */ texts?: boolean; grade: number; next: string | null; today: number; soon: boolean; steps: { id: string; stage: number; title: string; st: 'done' | 'skip' | 'open' | 'lock' | 'soon'; back: string | null }[] }
async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!sb) throw new Error('الموقع غير متصل.')
  const { data, error } = await sb.functions.invoke('reading', { body })
  if (error) throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.')
  if (data?.error) throw new Error(data.error)
  return data as T
}
export const readList = () => call<{ langs: RLang[] }>({ action: 'list' }).then((x) => x.langs)
export const readName = (l: RLang) => (l.lang === 'en' ? 'القراءة بالإنجليزية' : l.track === 'creative' && !l.place ? 'القراءة الإبداعية' : 'القراءة')
export function Reading({ l, onExit, next, onPlaced }: { l: RLang; onExit: () => void; /** الإطار الجديد */ next?: NextTask; onPlaced?: () => void }) {
  const [go, setGo] = useState(false), placed = useRef(false)
  const [d, setD] = useState<{ lesson: RLesson; gate: boolean; note: string | null } | null>(null), [err, setErr] = useState(''), en = l.lang === 'en'
  useEffect(() => { if (!l.place && l.next) call<NonNullable<typeof d>>({ action: 'get', lesson: l.next }).then(setD).catch((e) => setErr(e.message)) }, [l.place, l.next])
  const api: PlayApi = {
    log: pilotLog, ok: SND.tap, win: SND.win,
    done: async (x) => (await call<{ ok: boolean }>({ action: 'done', lesson: l.next, ...x })).ok,
    send: async (b: Blob, took: number, read?: Read) => {
      const mime = b.type || 'audio/webm', secs = Math.max(1, Math.round(took)), { path, token } = await call<{ path: string; token: string }>({ action: 'url', lesson: l.next, mime, secs })
      const up = await sb!.storage.from('recordings').uploadToSignedUrl(path, token, b, { contentType: mime.split(';')[0] })
      if (up.error) throw new Error('تعذّر رفع التسجيل. تأكد من الإنترنت وحاول مرة أخرى.')
      await call({ action: 'sent', lesson: l.next, path, secs, read })
    },
  }
  const name = readName(l), frame: Frame | undefined = next && { head: (at, n, back) => <Head name={name} at={at} n={n} onBack={back} />, start: onPlaced && 'ابدأ درسك الأول' }
  if (l.place && l.texts) return <ReadPlaceTexts en={en} api={api} frame={frame} onExit={() => (placed.current && onPlaced ? onPlaced() : onExit())} get={(text) => call<TextProbe>({ action: 'probe', lang: l.lang, text })} onDone={async (level, log) => { await call({ action: 'placed', lang: l.lang, level, log }); placed.current = true; SND.win() }} />
  if (l.place) return <ReadPlace en={en} grade={l.grade} api={api} onExit={onExit} get={(stage) => call<Probe>({ action: 'probe', lang: l.lang, stage })} onDone={async (stage, log) => { await call({ action: 'placed', lang: l.lang, stage, log }); SND.win() }} />
  if (!d) return <div className="rp"><header className="rp-top"><button type="button" onClick={onExit}>→ رجوع</button></header><main><div className="rp-c">{err ? <p className="rp-err">{err}</p> : <p>لحظة…</p>}</div></main></div>
  if (next && frame) {
    const x = d.lesson, trip = readTrip(l), own = l.steps.filter((s) => s.stage === x.stage && s.st !== 'done' && s.st !== 'skip' && s.id !== x.id).length
    if (!go) return <SkillIntro name={name} title={x.title} trip={trip} onBack={onExit} onGo={() => setGo(true)} more={d.note ? <p className="nk-box"><b>ملاحظة معلمتك:</b> {d.note}</p> : undefined}
      does={x.kind === 'para' ? [[Ear, 'تسمع النص إن أردت'], [Mic, 'تقرؤه بصوتك'], [CircleHelp, 'تجيب عن أسئلته']] : x.kind === 'sent' ? [[Ear, 'تسمع الجمل'], [Puzzle, 'ترتّب كلماتها'], [Mic, 'تقرؤها بصوتك']] : [[Ear, 'تسمع وتختار'], [Puzzle, 'تركّب وتكتب'], [Mic, 'تقول بصوتك']]} />
    frame.end = (r) => <SkillEnd name={name} n={r.steps} next={next} title={r.ok ? (x.kind === 'para' ? 'أحسنت، قرأت النص وفهمته' : 'أحسنت، أتقنت الدرس') : 'اقتربت كثيرًا'} say={r.ok ? toGo(trip, own, ['درس واحد', 'درسان', 'دروس', 'درسًا']) : 'سنعيد هذا الدرس مرة أخرى حتى تتقنه.'}><LastWords text={x.text ?? x.sents?.join('\n') ?? ''} en={en} at={r.at} /></SkillEnd>
    return <ReadPlay l={x} gate={d.gate} note={null} api={api} onExit={onExit} frame={frame} />
  }
  return <ReadPlay l={d.lesson} gate={d.gate} note={d.note} api={api} onExit={onExit} />
}
