/** خطوات بالكتابة (steps): كل خانة تفتح التي بعدها، عدد أو مجموعة. وقد يبدأ بالضغط على السطر الخطأ في حلّ جاهز، أو يمتلئ معه شكل فن.
 *  مشترك بين شاشة الطالب وشاشة الطاقم (نفس الملف في المستودعين). */
import { useState } from 'react'
import { Tx, Venn } from './item'
import type { PItem, Region } from './item'
import './steps.css'

/** free: لها حلول كثيرة، والجواب المعروض مثال */
export interface StepsFig { f: { l: string; k: 'set' | 'num'; n?: boolean }[]; bug?: string[]; venn?: { names: string[]; at: (string | null)[] }; free?: boolean }
interface SV { at?: number; f?: (string | string[] | null | undefined)[] }
const val = (v: unknown) => (v && typeof v === 'object' ? v : {}) as SV
const D = (t: string) => t.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]).replace(/[۰-۹]/g, (d) => '٠١٢٣٤٥٦٧٨٩'['۰۱۲۳۴۵۶۷۸۹'.indexOf(d)])
const cut = (t: string) => D(t).split(/[،,؛;\s{}]+/).filter(Boolean)
const has = (x: unknown) => Array.isArray(x) || (x !== undefined && x !== null && x !== '')
export const stepsReady = (q: PItem, v: unknown) => { const m = q.m!.steps!, x = val(v); return (!m.bug || typeof x.at === 'number') && m.f.every((_, i) => has(x.f?.[i])) }
const show = (x: unknown) => Array.isArray(x) ? (x.length ? `{${x.map((y) => D(String(y))).join('، ')}}` : 'Ø') : D(String(x ?? ''))
const same = (a: unknown, b: unknown) => { const s = (x: unknown) => JSON.stringify(Array.isArray(x) ? [...new Set(x.map((y) => D(String(y))))].sort() : D(String(x ?? '')).replace(/^٠+(?=.)/, '')); return s(a) === s(b) }
/** الجواب مكتوبًا، للطاقم */
export const stepsWords = (q: PItem, sol: unknown) => { const m = q.m!.steps!, s = val(sol); return `${m.bug && s.at !== undefined ? `السطر الخطأ: ${D(String(s.at + 1))}. ` : ''}${m.free ? 'مثال: ' : ''}${m.f.map((x, i) => `${x.l}: ${show(s.f?.[i])}`).join('، ')}` }
export const stepsHint = (q: PItem) => { const m = q.m!.steps!; return m.bug ? 'اضغط على السطر الخطأ أولًا، فتظهر لك خانة تكتب فيها الصواب.' : m.f.some((x) => x.k === 'set') ? 'اكتب العدد ثم اضغط «أضف». وحين تنتهي من خطوة تظهر التي بعدها.' : 'اكتب العدد في الخانة. وحين تنتهي من خطوة تظهر التي بعدها.' }

function SetIn({ v, set, label, num }: { v: unknown; set: (x: string[] | undefined) => void; label: string; num?: boolean }) {
  const [l, setL] = useState<string[]>(Array.isArray(v) ? v as string[] : []), [t, setT] = useState(''), empty = Array.isArray(v) && !v.length
  const put = (a: string[], x: string) => { setL(a); setT(x); const all = [...a, ...cut(x)]; set(all.length ? all : undefined) }
  return <div className="st-set">
    <div className="st-ln" aria-live="polite"><b aria-hidden="true">{'{'}</b>{l.map((x, i) => <button key={i} type="button" aria-label={`احذف ${x}`} onClick={() => put(l.filter((_, k) => k !== i), t)}>{x}</button>)}{empty && <span>خالية</span>}<b aria-hidden="true">{'}'}</b></div>
    <form onSubmit={(e) => { e.preventDefault(); const p = cut(t); if (p.length) put([...l, ...p], '') }}>
      <input value={t} onChange={(e) => put(l, e.target.value.slice(0, 40))} inputMode={num ? 'numeric' : 'text'} autoComplete="off" aria-label={label} placeholder="عنصر" /><button type="submit" disabled={!cut(t).length}>أضف</button>
      <button type="button" className="z" aria-label="لا يوجد أي عنصر" aria-pressed={empty} onClick={() => { setL([]); setT(''); set(empty ? undefined : []) }}>Ø</button>
    </form>
    {!!l.length && <small>اضغط على العنصر لتحذفه.</small>}
  </div>
}

export function StepsView({ q, v, set, off, sol, ok }: { q: PItem; v: unknown; set: (v: unknown) => void; off: boolean; sol?: unknown; ok?: boolean }) {
  const m = q.m!.steps!, x = val(v), s = val(sol), f = m.f.map((_, i) => x.f?.[i]), first = m.f.findIndex((_, i) => !has(f[i]))
  const put = (i: number, y: unknown) => set({ ...x, f: f.map((z, k) => (k === i ? y : z)) }), blank = x.at === undefined && !f.some(has)
  // الأعداد المكتوبة تظهر على الشكل. فراغ خفي يميّز العددين المتساويين
  const at = m.venn ? Object.fromEntries(m.venn.at.flatMap((r, i) => { const y = off ? s.f?.[i] ?? f[i] : f[i]; return r && has(y) && !Array.isArray(y) ? [[D(String(y)) + '\u200b'.repeat(i), r as Region]] : [] })) : {}
  const good = (i: number) => !!ok || same(f[i], s.f?.[i])
  return <div className="st" dir="rtl">
    {m.bug && <ol className="st-bug">{m.bug.map((t, i) => { const c = off ? (i === (s.at ?? x.at) ? 'hit' : i === x.at ? 'no' : '') : x.at === i ? 'on' : ''; return <li key={i}><button type="button" disabled={off} aria-pressed={!off && x.at === i} className={c} onClick={() => set({ ...x, at: i })}><Tx t={t} /></button></li> })}</ol>}
    {m.venn && <div className="st-vn"><Venn names={m.venn.names} at={at} /></div>}
    {off && m.free && !ok && <p className="st-ex">{blank ? 'مثال على حل صحيح. وهناك حلول أخرى.' : 'هذا ما كتبته، وتحته مثال على حل صحيح.'}</p>}
    {(!m.bug || off || x.at !== undefined) && <ol className="st-f">{m.f.map((y, i) => {
      if (!off && first >= 0 && i > first) return null
      if (off) { const g = good(i); return <li key={i} className={g ? 'ok' : m.free || blank ? '' : 'no'}><b><Tx t={y.l} /></b><span>{!g && has(f[i]) && <del>{show(f[i])}</del>}<em>{show(ok ? f[i] : s.f?.[i])}</em></span></li> }
      return <li key={i} className={i === first ? 'cur' : ''}><b><Tx t={y.l} /></b>{y.k === 'set' ? <SetIn v={f[i]} label={y.l} num={y.n} set={(z) => put(i, z)} />
        : <input className="st-n" value={String(f[i] ?? '')} onChange={(e) => put(i, D(e.target.value.replace(/[^\d٠-٩۰-۹]/g, '')).slice(0, 6) || undefined)} inputMode="numeric" autoComplete="off" aria-label={y.l.replace(/~/g, '')} placeholder="؟" />}</li>
    })}</ol>}
  </div>
}
