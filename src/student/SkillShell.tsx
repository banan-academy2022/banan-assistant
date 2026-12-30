/** إطار واحد لشاشات المهارات (طلب ماجد ٣٠/١٢): بداية فيها طريقه وما سيفعله، ورأس واحد وشريط خطوات أثناء العمل، ونهاية فيها ما أنجزه وما يراجعه ثم المهمة التالية. بلا علامات. */
import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { player, tokens, voices } from '../features/paths/readText'
import type { Voices } from '../features/paths/readText'
import { TripLine } from './Road'
import type { Trip } from './Road'
import { N, SND } from './core'
import './skill.css'

/** المهمة التي بعد هذه: اسمها على الزر، وgo يغلق هذه ويفتحها */
export interface NextTask { title: string | null; go: () => void }
export const nextLabel = (n: NextTask) => (n.title ? `التالي: ${n.title}` : 'إلى مهام اليوم')
const few = (n: number, one: string, two: string, some: string, many: string) => (n === 1 ? one : n === 2 ? two : `${N(n)} ${n <= 10 ? some : many}`)
/** «بقيت ٤ دروس وتصل إلى: الطلاقة» */
export function toGo(t: Trip | null, left: number, w: [string, string, string, string]) {
  const i = t?.stops.findIndex((x) => x.st === 'now') ?? -1, to = i >= 0 ? t!.stops[i + 1]?.t : undefined
  return !to ? '' : left > 0 ? `${left === 2 ? 'بقي' : 'بقي لك'} ${few(left, ...w)} وتصل إلى: ${to}` : `المحطة التالية: ${to}`
}
export const Head = ({ name, at, n, onBack }: { name: string; at?: number; n?: number; onBack?: () => void }) => <><header className="nk-top">{onBack && <button type="button" onClick={onBack}>→ رجوع</button>}<b>{name}</b>{!!n && at !== undefined && at < n && <span>{N(at + 1)} من {N(n)}</span>}</header>
  {!!n && <div className="nk-bar" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} className={i <= (at ?? 0) ? 'on' : ''} />)}</div>}</>

export function SkillIntro({ name, title, trip, does, more, label = 'ابدأ', off, onGo, onBack }: { name: string; title: string; trip: Trip | null; does: [LucideIcon, string][]; more?: ReactNode; label?: string; off?: boolean; onGo: () => void; onBack: () => void }) {
  useEffect(() => { window.scrollTo(0, 0) }, [])
  return <div className="nk"><Head name={name} onBack={onBack} /><main>
    <div><small>درس اليوم</small><h1><bdi>{title}</bdi></h1></div>
    {trip && <TripLine stops={trip.stops} />}
    <ul className="nk-does">{does.map(([I, t]) => <li key={t}><I size={24} aria-hidden="true" /><span>{t}</span></li>)}</ul>
    {more}
    <button type="button" className="nk-go" disabled={off} onClick={() => { SND.tap(); onGo() }}>{label}</button>
  </main></div>
}
export function SkillEnd({ name, n, title, say, children, next, again }: { name: string; n?: number; title: string; say?: string; children?: ReactNode; next: NextTask; /** جولة ثانية. main: هي الزر الأول */ again?: { label: string; go: () => void; main?: boolean; off?: boolean } }) {
  useEffect(() => { window.scrollTo(0, 0) }, [])
  const go = <button key="n" type="button" className={again?.main ? 'nk-low' : 'nk-go'} onClick={() => { SND.tap(); next.go() }}>{nextLabel(next)}</button>
  const re = again && <button key="a" type="button" className={again.main ? 'nk-go' : 'nk-low'} disabled={again.off} onClick={again.go}>{again.label}</button>
  return <div className="nk"><Head name={name} n={n} at={n} /><main className="nk-end"><h1>{title}</h1>{children}{say && <p>{say}</p>}{again?.main ? re : <>{go}{re}</>}</main></div>
}
/** كلمات من النص طلب سماعها أو أخطأ فيها: يسمعها مرة أخيرة */
export function LastWords({ text, en, at }: { text: string; en: boolean; at: number[] }) {
  const P = useMemo(() => player(), []), T = useMemo(() => tokens(text), [text]), [v, setV] = useState<Voices | null>(null)
  useEffect(() => { let on = true; voices(text, en).then((x) => { if (on) setV(x) }); return () => { on = false; P.stop() } }, [text, en, P])
  const clean = (w: string) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}\p{M}]+$/gu, ''), l = [...new Map(at.filter((i) => T[i]?.say.length).map((i) => [clean(T[i].w).toLowerCase(), T[i]])).values()].slice(0, 6)
  const say = (i: number) => { const t = T[i], c = v?.lines[t.line].w[t.at], z = v?.lines[t.line].t[t.at]; if (c) P.clip(v!.wsrc[t.line], c, 0.9); else if (z) P.clip(v!.src[t.line], z, 0.85, true) }
  return l.length ? <section className="nk-box"><p>اسمع هذه الكلمات مرة أخيرة:</p><div className="nk-w" dir={en ? 'ltr' : 'rtl'}>{l.map((t) => <button key={t.i} type="button" onClick={() => say(t.i)}>{clean(t.w)}</button>)}</div></section> : null
}
