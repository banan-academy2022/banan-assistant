/** 🖼️ «كلماتي بالإنجليزية» عند الطالب: أول مرة أسئلة تحدد المستوى، ثم درس بعد درس، وألبوم كلماته. */
import { useEffect, useState } from 'react'
import { VocabAlbum, VocabPlace, VocabPlay } from '../features/paths/VocabPlay'
import type { VLesson } from '../features/paths/VocabPlay'
import { lessonName, setPace, setVoice } from '../features/paths/vocabKit'
import { SND, sb } from './core'

export interface VState { on: boolean; speed?: number; voice?: string; place: boolean; next: string | null; today: number; more: boolean; words: string[]; kept: number; total: number }
async function call<T>(body: Record<string, unknown>): Promise<T> {
  if (!sb) throw new Error('الموقع غير متصل.')
  const { data, error } = await sb.functions.invoke('words', { body })
  if (error) throw new Error('تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.')
  if (data?.error) throw new Error(data.error)
  return data as T
}
export const vocList = () => call<VState>({ action: 'list' }).then((x) => (x.on ? x : null))
export const vocNext = (v: VState) => (v.place ? 'من أين نبدأ؟' : v.next ? lessonName(v.next) : '')
export function Vocab({ v, album, onExit }: { v: VState; album?: boolean; onExit: () => void }) {
  const [d, setD] = useState<{ lesson: VLesson | null; due: string[] } | null>(null), [err, setErr] = useState(''), [book, setBook] = useState<string[] | null>(album ? v.words : null)
  useState(() => { setPace(v.speed); setVoice(v.voice) }) // قبل أول رسم، حتى تُحمَّل أصوات الصف نفسها
  useEffect(() => { if (!v.place && !album) call<NonNullable<typeof d>>({ action: 'get' }).then(setD).catch((e) => setErr(e.message)) }, [v.place, album])
  if (book) return <VocabAlbum words={book} onExit={onExit} />
  if (v.place) return <VocabPlace onExit={onExit} onDone={async (level) => { await call({ action: 'placed', level }); SND.win() }} />
  if (!d) return <div className="rp"><header className="rp-top"><button type="button" onClick={onExit}>→ رجوع</button></header><main><div className="rp-c">{err ? <p className="rp-err">{err}</p> : <p>لحظة…</p>}</div></main></div>
  return <VocabPlay l={d.lesson} due={d.due} onExit={onExit} onAlbum={() => setBook([...new Set([...v.words, ...(d.lesson?.w ?? [])])])} api={{ ok: SND.tap, win: SND.win, done: (lesson, res) => call({ action: 'done', lesson, res }) }} />
}
