/** السؤال كما يراه الطالب: صندوق الجواب والتقدّم والفكرة. تستعمله صفحة الطالب و«المسارات» عند الطاقم، فيرى الاثنان الشيء نفسه. */
import { useRef } from 'react'
import { ItemView, Venn, complete } from './item'
import type { PItem } from './item'
import { MathFig, MATH } from './MathAsk'
import { Ear, toolHint } from './WordAsk'
import { Keys } from './Keys'
import { unitAt } from './units'
import { N, SND } from './kidSound'
import './kid.css'

export type SQ = PItem & { num?: boolean }
export interface Pass { title: string; text: string }
export const theme = (goal: string) => { const u = unitAt(parseInt(goal.replace('d', ''))); return `pa pt-dark th-${u.th}${u.grade <= 3 ? ' kid' : ''}` }

/** كتابة العناصر: يكتب العنصر ويضيفه، ويحذفه بالضغط عليه. ومعه زر للمجموعة الخالية */
function SetBox({ v, set, num, text, setText, off, items }: { /** أسماء جاهزة: يضغط الاسم بدل أن يكتبه */ items?: string[]; v: unknown; set: (v: unknown) => void; num?: boolean; text: string; setText: (t: string) => void; off?: boolean }) {
  const l = (Array.isArray(v) ? v : []) as string[], box = useRef<HTMLInputElement>(null)
  const add = () => { const p = parts(text); if (!p.length) return; SND.tap(); set([...l, ...p]); setText(''); box.current?.focus() }
  return (
    <div className="sk-set">
      <div className="sk-line" aria-live="polite"><b aria-hidden="true">{'{'}</b>{l.map((x, i) => <button key={i} type="button" disabled={off} aria-label={`احذف ${x}`} onClick={() => set(l.length > 1 ? l.filter((_, k) => k !== i) : undefined)}>{x}</button>)}{!l.length && <span>{Array.isArray(v) ? 'مجموعة خالية' : ''}</span>}<b aria-hidden="true">{'}'}</b></div>
      {!off && items && <div className="sk-pick">{items.map((x) => <button key={x} type="button" aria-pressed={l.includes(x)} onClick={() => { SND.tap(); const n = l.includes(x) ? l.filter((y) => y !== x) : [...l, x]; set(n.length ? n : undefined) }}>{x}</button>)}</div>}
      {!off && <>{!items && <form className="sk-add" onSubmit={(e) => { e.preventDefault(); add() }}><input ref={box} value={text} onChange={(e) => setText(e.target.value)} inputMode={num ? 'numeric' : 'text'} autoComplete="off" aria-label="اكتب عنصرًا" placeholder="اكتب عنصرًا" maxLength={30} /><button type="submit" className="pa-btn g">أضف</button></form>}
        <div className="sk-low"><small>{items ? (num ? 'اضغط على كل عدد مطلوب.' : 'اضغط على كل اسم مطلوب.') : l.length ? 'اضغط على العنصر لتحذفه.' : 'اكتب كل عنصر ثم اضغط «أضف».'}</small><button type="button" aria-pressed={Array.isArray(v) && !l.length} onClick={() => { SND.tap(); setText(''); set([]) }}>{items && !num ? 'لا أحد: Ø' : 'لا يوجد أي عنصر: Ø'}</button></div></>}
    </div>
  )
}
const parts = (t: string) => t.split(/[،,؛;\s{}]+/).map((x) => x.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]).trim()).filter(Boolean)

export function Ask(p: Parameters<typeof AskBox>[0]) {
  const t = p.ver ? '' : toolHint(p.q)
  return <>{t && <p className="wa-t" dir="rtl">{t}</p>}{p.q.say && <Ear key={p.q.say} t={p.q.say} />}<AskBox {...p} /></>
}
function AskBox({ q, v, set, text, setText, ver, en }: { en?: boolean; q: SQ; v: unknown; set: (v: unknown) => void; text: string; setText: (t: string) => void; ver: { ok: boolean; solution?: unknown } | null }) {
  const show = <>{q.m && <MathFig m={q.m} />}{q.show && <div className="pt-show"><Venn names={q.show.names} at={q.show.at} /></div>}</>
  if (q.kind === 'set') return <>{show}<SetBox v={v} set={set} num={q.num} items={q.items as string[] | undefined} text={text} setText={setText} off={!!ver} /></>
  if (q.kind === 'num') return <>{show}<input className="sk-num" value={text} disabled={!!ver} onChange={(e) => { const t = e.target.value.replace(/[^\d٠-٩۰-۹]/g, '').slice(0, 8).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]); setText(t); set(t || undefined) }} inputMode="numeric" autoComplete="off" aria-label="اكتب العدد" placeholder="اكتب العدد" /></>
  if (q.kind === 'text' && q.kb) { const put = (t: string) => { const x = t.replace(/^\s+/, '').slice(0, 160); SND.tap(); setText(x); set(x.trim() || undefined) }; return <>{show}<div className="sk-kb"><p dir={q.kb === 3 ? 'ltr' : undefined} className={ver ? 'off' : ''} aria-live="polite">{text || <span>اكتب هنا</span>}</p>{!ver && <Keys v={text} set={put} en={q.kb === 3} more={q.kb === 1} line={q.kb === 2 ? '،.؟!' : undefined} onGo={() => {}} />}</div></> }
  if (q.kind === 'text') return <>{show}<textarea className="sk-text" dir={en ? 'ltr' : 'rtl'} rows={2} value={text} disabled={!!ver} onChange={(e) => { const t = e.target.value.replace(/\n/g, ' ').slice(0, 160); setText(t); set(t.trim() || undefined) }} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} aria-label={en ? 'Write your answer' : 'اكتب جوابك'} placeholder={en ? 'Write here' : 'اكتب هنا'} /></>
  return <ItemView en={en} q={q} v={v} set={(x) => { SND.tap(); set(x) }} verdict={ver} />
}
export const ready = (q: SQ, v: unknown, text: string) => q.kind === 'set' ? Array.isArray(v) || !!parts(text).length : q.kind === 'num' || q.kind === 'text' ? !!text.trim() : complete(q, v)
export const value = (q: SQ, v: unknown, text: string) => q.kind === 'set' ? [...((v ?? []) as string[]), ...parts(text)] : q.kind === 'text' ? text : v
export const Bar = ({ n, i }: { n: number; i: number }) => <div className="pa-bar" role="img" aria-label={`${N(i + 1)} من ${N(n)}`}>{Array.from({ length: n }, (_, k) => <i key={k} className={k < i ? 'd' : ''} />)}</div>
export const Top = ({ onBack, children }: { onBack: () => void; children?: React.ReactNode }) => <header className="pa-top"><button type="button" onClick={onBack}>→ رجوع</button>{children}</header>

/** أين أنا من الهدف: الفكرة ورقمها، فوق كل سؤال */
export const Idea = ({ at }: { at?: [number, number, string] }) => at ? <p className="sk-at">{at[1] > 1 && <small>الفكرة {N(at[0] + 1)} من {N(at[1])}</small>}<b><bdi>{at[2]}</bdi></b></p> : null
/** الجواب الصحيح لما يُكتب كتابة (الاختيارات والأشكال يظهر جوابها عليها) */
export const Sol = ({ q, s }: { q: SQ; s: unknown }) => q.kind === 'set' ? <p>الجواب: <b className="sk-a">{(s as string[]).length ? `{${(s as string[]).join('، ')}}` : 'Ø'}</b></p> : q.kind === 'num' ? <p>الجواب: <b className="sk-a">{String(s).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])}</b></p> : q.kind === 'text' ? <p>الجواب: <b className="sk-a" dir="auto">{String(s)}</b></p> : MATH.includes(q.kind) && s !== undefined && q.kind !== 'line' ? <><p>الجواب:</p><MathFig m={q.m!} kind={q.kind} v={q.kind === 'shade' ? Array.from({ length: s as number }, (_, i) => i) : s} off /></> : null

