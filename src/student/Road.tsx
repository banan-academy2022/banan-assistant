/** «رحلتي»: كل مهارة طريق، والطالب واقف عليه. يبدأ الطريق من حيث بدأ هو، لا من أول درجة في البرنامج. بلا علامات ولا نسب. */
import { useEffect, useState } from 'react'
import { BookOpen, BookText, Calculator, Check, Flag, Images, Languages, Lock, MapPin, MessageCircle, PencilLine, Puzzle, SpellCheck, TextSearch } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { STAGES as RST } from '../features/paths/ReadPlay'
import { PSTAGES } from '../features/paths/ProgPlay'
import { LEVELS as VLV } from '../features/paths/vocabKit'
import { TOPICS } from '../features/paths/vocabData'
import { LEVELS, STAGES, gatePassed, stagesOf, starOf } from '../features/mental/stages'
import { readName } from './Reading'
import type { RLang } from './Reading'
import type { PLang } from './Programs'
import { vocNext } from './Vocab'
import type { VState } from './Vocab'
import { N, SND, sb } from './core'

export const SKILL_ICON: Record<string, LucideIcon> = { mental: Calculator, rdar: BookOpen, rden: Languages, pgw: PencilLine, pgd: SpellCheck, pgg: BookText, pgf: TextSearch, pgm: Puzzle, talk: MessageCircle, voc: Images }
export interface Stop { t: string; st: 'done' | 'now' | 'later' }
export interface Trip { id: string; name: string; /** أين هو الآن */ at: string; stops: Stop[] }

/** درجات البرنامج من حيث بدأ الطالب. الدرجة التي تخطّاها اختبار البداية لا تُعرض */
function stagesTrip(id: string, name: string, names: string[], steps: { id: string; stage: number; title: string; st: string }[], next: string | null, end?: string): Trip | null {
  const cur = steps.find((x) => x.id === next) ?? steps.find((x) => x.st === 'open') ?? steps.find((x) => x.st !== 'done' && x.st !== 'skip')
  const own = [...new Set(steps.map((x) => x.stage))].sort((a, z) => a - z).map((s) => ({ s, l: steps.filter((x) => x.stage === s) })).filter(({ l }) => l.some((x) => x.st !== 'skip'))
  if (!own.length) return null
  // درجة واحدة باقية (مثل القراءة الإبداعية): الطريق دروسها
  if (own.length === 1 && own[0].l.length > 1) { const l = own[0].l.filter((x) => x.st !== 'skip'); return { id, name, at: cur ? `أنت الآن في: ${cur.title}` : 'أتممت الطريق كله', stops: l.map((x) => ({ t: x.title, st: x.st === 'done' ? 'done' : x === cur ? 'now' : 'later' })) } }
  const stops = own.map(({ s, l }): Stop => ({ t: names[s - 1] ?? '', st: cur?.stage === s ? 'now' : l.every((x) => x.st === 'done' || x.st === 'skip') ? 'done' : 'later' }))
  if (end) stops.push({ t: end, st: 'later' })
  return { id, name, at: cur ? `أنت الآن في: ${names[cur.stage - 1]}، ${cur.title}` : 'أتممت الطريق كله', stops }
}
export const readTrip = (l: RLang) => stagesTrip(`rd${l.lang}`, readName(l), RST[l.lang], l.steps, l.next, l.track === 'base' && l.grade >= 5 ? RST[l.lang][7] : undefined)
const progTrip = (l: PLang) => stagesTrip(`pg${l.prog}`, l.name, PSTAGES[l.prog], l.steps, l.next)
export function mentalTrip(m: { stars: Record<string, number>; open: number[] }): Trip {
  // القاعدة نفسها في مهمة اليوم (skills/daily.ts): أول درجة مفتوحة بلا نجمة، وإلا آخر ما فُتح
  const cur = STAGES.find((s) => m.open.includes(s.n) && starOf(m.stars, s.n) < 1) ?? STAGES.find((s) => s.n === Math.max(1, ...m.open))!
  const from = LEVELS.filter((v) => v.n >= cur.level || gatePassed(m.stars, v.n) || stagesOf(v.n).some((s) => starOf(m.stars, s.n) > 0))
  return { id: 'mental', name: 'الحساب الذهني', at: `أنت الآن في: ${cur.title}`, stops: from.map((v) => ({ t: v.title, st: v.n < cur.level ? 'done' : v.n === cur.level ? 'now' : 'later' })) }
}
function vocTrip(v: VState): Trip | null {
  const lv = TOPICS.find((t) => t.id === v.next?.split('.')[0])?.lv; if (!lv) return null
  return { id: 'voc', name: 'كلماتي بالإنجليزية', at: `${vocNext(v)}${v.words.length ? `. في ألبومك ${N(v.words.length)} ${v.words.length > 10 ? 'كلمة' : 'كلمات'}` : ''}`, stops: VLV.map((t, i): Stop => ({ t, st: i + 1 < lv ? 'done' : i + 1 === lv ? 'now' : 'later' })) }
}
/** أربع محطات على الأكثر: السابقة، ومكانه، والتالية، وآخر الطريق */
const view = (l: Stop[]) => { if (l.length <= 4) return l; const i = l.findIndex((x) => x.st === 'now'), at = i < 0 ? l.length - 4 : Math.min(Math.max(0, i - 1), l.length - 4); return at + 4 >= l.length ? l.slice(-4) : [...l.slice(at, at + 3), l[l.length - 1]] }

/** خط المحطات */
export function TripLine({ stops }: { stops: Stop[] }) {
  const last = stops[stops.length - 1]
  return <div className="rd-c rd-t"><ol>{view(stops).map((x, i) => <li key={i} className={x.st === 'done' ? 'd' : x.st === 'now' ? 'at' : ''}><i aria-label={x.st === 'done' ? 'أنهيتها' : x.st === 'now' ? 'أنت هنا' : 'لم تصل إليها بعد'}>{x.st === 'done' ? <Check size={17} /> : x.st === 'now' ? <MapPin size={17} /> : x === last ? <Flag size={15} /> : <Lock size={14} />}</i><bdi>{x.t}</bdi></li>)}</ol></div>
}

export function Road({ today, reads, progs, voc, kept, onBack }: { /** مهارات اليوم، بترتيبها */ today: string[]; reads: RLang[]; progs: PLang[]; voc: VState | null; kept: { done: number; total: number }; onBack: () => void }) {
  const [mm, setMm] = useState<Trip | null>(null)
  useEffect(() => { window.scrollTo(0, 0); sb?.functions.invoke('mental-math', { body: { action: 'get' } }).then(({ data }) => { if (data?.open) setMm(mentalTrip({ stars: data.stars ?? {}, open: data.open.length ? data.open : [1] })) }).catch(() => {}) }, [])
  const NEW: Record<string, string> = {}, all: Trip[] = []
  for (const l of reads) { const id = `rd${l.lang}`; if (l.place) NEW[id] = readName(l); else { const t = readTrip(l); if (t) all.push(t) } }
  for (const l of progs) { const id = `pg${l.prog}`; if (l.place) NEW[id] = l.name; else { const t = progTrip(l); if (t) all.push(t) } }
  if (voc) { if (voc.place) NEW.voc = 'كلماتي بالإنجليزية'; else { const t = vocTrip(voc); if (t) all.push(t) } }
  if (mm && (today.includes('mental') || mm.stops.some((x) => x.st === 'done'))) all.push(mm)
  // مهارات اليوم أولًا، ثم ما قطع فيه شيئًا. وما لم يبدأه وليس لليوم لا يُعرض
  const rank = (id: string) => { const i = today.indexOf(id); return i < 0 ? 99 : i }, trips = all.filter((t) => today.includes(t.id) || t.stops.some((x) => x.st === 'done')).sort((a, z) => rank(a.id) - rank(z.id)), fresh = today.filter((id) => NEW[id])
  return <div className="dy rd"><main>
    <button type="button" className="wy-back" onClick={() => { SND.tap(); onBack() }}>→ مهام اليوم</button>
    <div className="dy-h"><h1>رحلتي</h1><p>كل مهارة طريق. هنا ترى أين وصلت، وما الذي بعده.</p></div>
    {trips.map((t) => { const I = SKILL_ICON[t.id] ?? BookOpen; return <section key={t.id} className="rd-c">
      <div className="rd-h"><span aria-hidden="true"><I size={22} /></span><div><h2>{t.name}</h2><p><bdi>{t.at}</bdi></p></div>{today.includes(t.id) && <em>مهارة اليوم</em>}</div>
      <TripLine stops={t.stops} /></section> })}
    {fresh.map((id) => { const I = SKILL_ICON[id] ?? BookOpen; return <section key={id} className="rd-c"><div className="rd-h"><span aria-hidden="true"><I size={22} /></span><div><h2>{NEW[id]}</h2><p>يظهر طريقك هنا بعد أن تحلّ أسئلة البداية من مهام اليوم.</p></div></div></section> })}
    {kept.done > 0 && <section className="rd-c rd-k"><b>{N(kept.done)}</b><p>{kept.done > 10 || kept.done < 3 ? 'فكرة من دروسك ثبتت' : 'أفكار من دروسك ثبتت'} في ذاكرتك.</p></section>}
    {!trips.length && !fresh.length && !kept.done && <p>أنجز أول مهارة من مهام اليوم، ثم ارجع لترى طريقك.</p>}
  </main></div>
}
