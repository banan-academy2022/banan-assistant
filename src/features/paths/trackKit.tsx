/** أدوات «المسارات»: الآراء وحفظها، وتقسيم أسئلة الهدف، ونموذج كتابة السؤال. الشاشات في Tracks.tsx وTrackKid.tsx */
import { useEffect, useState } from 'react'
import { num } from '../../lib/dates'
import { supabase } from '../../lib/supabase'
import { useToast } from '../../pages/admin/shared'
import type { PItem } from './item'
import { stepsWords } from './StepAsk'
import { dirOf, solWords } from './WordAsk'
import type { HowTo } from './WordAsk'

export type Verdict = 'ok' | 'swap' | 'edit' | 'off' | 'add' | 'note'
export interface NewQ { k: 'choice' | 'tf' | 'text'; q: string; /** الأول هو الصحيح */ o?: string[]; a?: boolean | string; e?: string }
export interface Rev { id: number; goal: string; idea: number | null; item: string; verdict: Verdict; note: string | null; q: { t: string; sol?: string } | null; new_q: NewQ | null; status: 'open' | 'done' | 'undo'; reply: string | null; name: string; mine: boolean; at: string }
export interface Unit { track: string; id: number; title: string; grade: number; subject: string; stations: { id: number; title: string; goals: number }[] | null }
export interface Home { mgr: boolean; units: Unit[]; extra: string[]; sum: Record<string, { ok: number; open: number }>; staff: { id: string; name: string; own: string[]; more: string[] }[] | null }
export interface Goal { id: string; s: number; t: string; skill: string; x: string; star: boolean }
export interface Job { id: string; s: number; k: 'book' | 'rec' | 'story'; t: string; /** ما يقرؤه الطالب */ skill?: string; steps: string[]; text: string | null; sol: string[]; en: boolean; ask: string[] | null }
export interface PoolQ { key: string; form: number; /** ترتيبه في خطة الهدف (plan). الهدف الذي له خطة: هذا كل ما يحلّه الطالب */ at?: number; q: PItem }
export interface Pool { id: string; goal: string; skill: string; body: string; ex: string[]; en: boolean; passage: { title: string; text: string } | null; ideas: { n: string; /** يبدأ بالشكل g لأنه أسهل */ g1?: boolean; /** لها تصنيف مكتوب، فيأتي أيضًا بعد كتابة واحدة */ v1?: boolean; how: HowTo | null; all: boolean; qs: PoolQ[] }[] }
export interface Try { ok: boolean; why: string; more: string; solution: unknown; right: string | null }

export const VN: Record<Verdict, string> = { ok: 'مناسب', swap: 'يُستبدل', edit: 'معدّل', off: 'محذوف', add: 'سؤال مضاف', note: 'ملاحظة' }
export async function rpc<T>(f: string, a: Record<string, unknown> = {}): Promise<T> { const { data, error } = await supabase!.rpc(f, a); if (error) throw new Error(/^[\u0600-\u06FF]/.test(error.message) ? error.message : 'تعذّر الاتصال. تأكد من الإنترنت وحاول مرة أخرى.'); return data as T }
export const NewView = ({ q }: { q: NewQ }) => <div className="trv-new"><small>السؤال الذي كتبته:</small><p dir={dirOf(q.q)}>{q.q}</p>{q.k === 'choice' ? <ul>{q.o!.map((x, i) => <li key={i} className={i ? '' : 'ok'} dir="auto">{x}{i ? '' : ' ✓'}</li>)}</ul> : <p>الجواب: <b dir="auto">{q.k === 'tf' ? (q.a ? 'صح' : 'خطأ') : String(q.a)}</b></p>}</div>

export const useRevs = (track: string) => {
  const [r, setR] = useState<Rev[] | null>(null), toast = useToast(), [busy, setBusy] = useState(false)
  useEffect(() => { rpc<Rev[]>('review_list', { p_track: track }).then(setR).catch((e) => toast.fail(e)) }, [track]) // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (goal: string, idea: number | null, item: string, verdict: Verdict | 'none', x: { note?: string; q?: Rev['q']; new_q?: NewQ } = {}, ok = 'حُفظ رأيك') => { setBusy(true); try { setR(await rpc<Rev[]>('review_save', { p_track: track, p_goal: goal, p_idea: idea, p_item: item, p_verdict: verdict, p_note: x.note ?? null, p_q: x.q ?? null, p_new: x.new_q ?? null })); toast.ok(ok); return true } catch (e) { toast.fail(e); return false } finally { setBusy(false) } }
  return { r: r ?? [], ready: !!r, save, busy, toast }
}
export type Revs = ReturnType<typeof useRevs>
export type Part = 'kid' | 'top' | 'alt'
export const qn = (n: number) => n === 1 ? 'سؤال واحد' : n === 2 ? 'سؤالان' : `${num(n)} ${n <= 10 ? 'أسئلة' : 'سؤالًا'}`
export const PART: Record<Part, { t: string; say: (n: number) => string }> = {
  kid: { t: 'أسئلة الطالب', say: (n) => `هذا كل ما يحلّه الطالب في هذا الهدف: ${qn(n)}. ومن أخطأ يأتيه سؤالان آخران على الفكرة نفسها.` },
  top: { t: 'للطالب المتميّز', say: () => 'أسئلة أصعب، تأتي مكان السؤال العادي لمن أجاب بلا خطأ. لا تزيد عدد أسئلته، والخطأ فيها لا يُحسب عليه.' },
  alt: { t: 'أسئلة بديلة', say: () => 'لا يحلّها الطالب كلها. تأتي مكان سؤال أخطأ فيه، أو تختلف بها الأسئلة من طالب إلى آخر.' },
}
/** ما يصل إلى الطالب فعلًا، بترتيب plan في skills/index.ts. وما بقي: للمتميّز أو بديل */
export function split(p: Pool, star: boolean): Record<Part, { idea: number; x: PoolQ }[]> {
  const pl = p.ideas.flatMap((d, idea) => d.qs.map((x) => ({ idea, x })))
  if (pl.some((y) => y.x.at !== undefined)) return { kid: pl.filter((y) => y.x.at !== undefined).sort((a, b) => a.x.at! - b.x.at!), top: [], alt: pl.filter((y) => y.x.at === undefined) }
  const n = p.ideas.length, used = new Set<PoolQ>(), kid: { idea: number; x: PoolQ }[] = []
  const slots = star ? p.ideas.flatMap((_, i) => [[i, 1], [i, 0]]) : [...Array.from({ length: Math.max(4, n * 2) }, (_, i) => [n === 1 ? 0 : i >> 1, i % 2]), ...(n === 2 ? [[1, 1]] : [])].map(([i, f]) => [i, p.ideas[i].g1 ? 1 - f : f])
  // للخامس فما فوق: بعد أول اختيار تصنيف أو توصيل (form 5) مرة لكل فكرة، وبعد كتابتين «أيّ حل صحيح؟» (form 6). القاعدة نفسها في other (skills/index.ts)
  let ch = 0, wr = 0; const had: Record<number, number> = {}, pick = (k: string) => k === 'choice' || k === 'tf', typed = (k: string) => ['fill', 'num', 'text', 'set', 'col'].includes(k)
  for (const [idea, f] of slots) { const l = p.ideas[idea].qs.filter((x) => x.form < 2 && !used.has(x)), o = l.find((y) => y.form === f) ?? l[0]; if (!o) continue
    const k = o.q.kind, get = (form: number) => p.ideas[idea].qs.find((y) => !used.has(y) && y.form === form)
    const five = (had[idea] ?? 0) < (n < 2 ? 2 : 1) && ((pick(k) && ch >= 1) || (p.ideas[idea].v1 && typed(k) && wr >= 1)) ? get(5) : undefined, x = five ?? (typed(k) && wr >= 2 ? get(6) : undefined) ?? o
    if (five) had[idea] = (had[idea] ?? 0) + 1
    used.add(x); kid.push({ idea, x }); if (pick(x.q.kind) && x.form !== 6) ch++; wr = typed(x.q.kind) ? wr + 1 : 0 }
  const rest = p.ideas.flatMap((d, idea) => d.qs.filter((x) => !used.has(x)).map((x) => ({ idea, x }))), top = (x: PoolQ) => x.form === 2 || x.form === 4
  return { kid, top: rest.filter((y) => top(y.x)), alt: rest.filter((y) => !top(y.x)) }
}
export const arn = (t: string) => t.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])
export const solT = (q: PItem, t: Try) => t.right ?? (q.kind === 'steps' ? stepsWords(q, t.solution) : q.kind === 'mark' || q.kind === 'chain' ? solWords(q, t.solution) : q.kind === 'tf' ? (t.solution ? 'صح' : 'خطأ') : q.kind === 'tap' ? q.m!.tap![t.solution as number] : q.kind === 'num' || q.kind === 'text' ? arn(String(t.solution)) : Array.isArray(t.solution) ? t.solution.join('، ') : '')
/** كتابة سؤال: اختيار، أو صح وخطأ، أو يكتب الجواب */
export function QForm({ from, onSave, busy, en, sure }: { from?: Partial<NewQ>; onSave: (q: NewQ, note: string) => void; busy: boolean; en: boolean; sure?: boolean }) {
  const [k, setK] = useState<NewQ['k']>(from?.k ?? 'choice'), [q, setQ] = useState(from?.q ?? ''), [o, setO] = useState(() => [...(from?.o ?? []), '', '', ''].slice(0, Math.max(3, from?.o?.length ?? 0))), [a, setA] = useState(from?.a), [e, setE] = useState(from?.e ?? ''), dir = en ? 'ltr' : 'rtl'
  return <form className="trv-form" onSubmit={(x) => { x.preventDefault(); const l = o.map((y) => y.trim()).filter(Boolean); onSave({ k, q: q.trim(), ...(k === 'choice' ? { o: l } : { a: k === 'tf' ? a !== false : String(a ?? '').trim() }), ...(e.trim() ? { e: e.trim() } : {}) }, '') }}>
    <div className="chips">{([['choice', 'اختيار من متعدد'], ['tf', 'صح أو خطأ'], ['text', 'يكتب الجواب']] as const).map(([x, t]) => <button key={x} type="button" className="mg-pick mg-chip" aria-pressed={k === x} onClick={() => { setK(x); setA(undefined) }}>{t}</button>)}</div>
    <label className="trv-f">السؤال<textarea className="input" rows={2} required minLength={3} maxLength={400} dir={dir} value={q} onChange={(x) => setQ(x.target.value)} /></label>
    {k === 'choice' && <>{sure && <small>اكتبي الجواب الصحيح في الخانة الأولى.</small>}{o.map((x, i) => <label key={i} className="trv-f">{i ? `جواب خاطئ ${num(i)}` : 'الجواب الصحيح'}<input className="input" required={i < 2} maxLength={160} dir={dir} value={x} onChange={(y) => setO(o.map((z, j) => (j === i ? y.target.value : z)))} /></label>)}</>}
    {k === 'tf' && <div className="chips"><button type="button" className="mg-pick mg-chip" aria-pressed={a !== false} onClick={() => setA(true)}>الجملة صحيحة</button><button type="button" className="mg-pick mg-chip" aria-pressed={a === false} onClick={() => setA(false)}>الجملة خاطئة</button></div>}
    {k === 'text' && <label className="trv-f">الجواب الصحيح، كما يكتبه الطالب<input className="input" required maxLength={160} dir={dir} value={String(a ?? '')} onChange={(x) => setA(x.target.value)} /><small><b>انتبهي:</b> النظام يقارن جواب الطالب بهذا الجواب حرفًا بحرف. استعمليه لكلمة أو كلمتين لهما كتابة واحدة، مثل: مفرد «أبواب». أما الفكرة العامة والرأي والسبب، فاجعليها «اختيار من متعدد».</small></label>}
    <label className="trv-f">الشرح الذي يراه الطالب إذا أخطأ (اختياري)<input className="input" maxLength={400} value={e} onChange={(x) => setE(x.target.value)} /></label>
    <button className="btn btn-primary" disabled={busy}>احفظي السؤال</button></form>
}

