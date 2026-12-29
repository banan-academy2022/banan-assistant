/** 📖 برنامج القراءة عند الطالب: أول مرة قراءة قصيرة تحدد البداية، ثم درس بعد درس. */
import { useEffect, useState } from 'react'
import { ReadPlace, ReadPlaceTexts, ReadPlay } from '../features/paths/ReadPlay'
import type { PlayApi, Probe, RLesson, TextProbe } from '../features/paths/ReadPlay'
import type { Read } from '../features/paths/readText'
import { SND, sb } from './core'
import { pilotLog } from './Paths'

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
export function Reading({ l, onExit }: { l: RLang; onExit: () => void }) {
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
  if (l.place && l.texts) return <ReadPlaceTexts en={en} api={api} onExit={onExit} get={(text) => call<TextProbe>({ action: 'probe', lang: l.lang, text })} onDone={async (level, log) => { await call({ action: 'placed', lang: l.lang, level, log }); SND.win() }} />
  if (l.place) return <ReadPlace en={en} grade={l.grade} api={api} onExit={onExit} get={(stage) => call<Probe>({ action: 'probe', lang: l.lang, stage })} onDone={async (stage, log) => { await call({ action: 'placed', lang: l.lang, stage, log }); SND.win() }} />
  if (!d) return <div className="rp"><header className="rp-top"><button type="button" onClick={onExit}>→ رجوع</button></header><main><div className="rp-c">{err ? <p className="rp-err">{err}</p> : <p>لحظة…</p>}</div></main></div>
  return <ReadPlay l={d.lesson} gate={d.gate} note={d.note} api={api} onExit={onExit} />
}
