/** إجابات الرياضيات كما تُكتب في الدفتر: جمع وطرح عمودي، وكسور بخانات، وتظليل بالإصبع، وخط أعداد. وكل رسم يأتي مع السؤال. */
import { useRef } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import './math.css'

import type { StepsFig } from './StepAsk'
export interface MFig { /** خطوات بالكتابة */ steps?: StepsFig; t?: string; col?: { op: string; rows: string[]; w: number }; line?: { n: number; lab: Record<number, string>; jumps?: number; mark?: number }; grid?: { r: number; c: number; red?: number; green?: number }; bars?: number[]; cuts?: { n: number; d: number; take?: number }; clock?: number; tap?: string[]; /** يعلّم في النص نفسه */ mark?: { t: string[]; g: string[]; set?: boolean; n?: number; big?: boolean }; /** خطوات بالأزرار */ chain?: { s: [string, string[]][]; view?: boolean }; word?: { pre: string; post: string; base?: string; bank?: string[]; say?: string; ops: [string, string][] } }
export const MATH = ['col', 'fill', 'shade', 'line']
type Val = Record<string, unknown>
const obj = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}) as Val
export const arD = (x: unknown) => String(x ?? '').replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]), west = (x: unknown) => String(x ?? '').replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
const names = (t = '') => [...t.matchAll(/[[<](\w+)[\]>]/g)].map((m) => m[1]), OPS = ['', '+', '−', '×', '÷'], OPN = ['', 'جمع', 'طرح', 'ضرب', 'قسمة']
const blanks = (c: NonNullable<MFig['col']>) => c.rows.flatMap((r, i) => [...r].map((ch, j) => (ch === '▢' ? `${i},${c.w - 1 - j}` : '')).filter(Boolean))
export const mathReady = (q: { kind: string; m?: MFig }, v: unknown) => {
  const o = obj(v), has = (k: string) => String(o[k] ?? '') !== ''
  if (q.kind === 'fill') return names(q.m?.t).every(has)
  if (q.kind === 'shade') return Array.isArray(v) && v.length > 0
  if (q.kind === 'line') return typeof v === 'number'
  const b = blanks(q.m!.col!), rows = [...new Set(b.map((k) => k[0]))]
  if (rows.length === 1 && q.m!.col!.op === '+') return b.every(has)
  return rows.every((r) => b.some((k) => k[0] === r && has(k)))
}
const Frac = ({ a, b }: { a: ReactNode; b: ReactNode }) => <span className="mt-fr"><span>{a}</span><span>{b}</span></span>
/** كسر داخل نص: ~٣/٤~ */
export const TxFrac = ({ t }: { t: string }) => { const [a, b] = t.split('/'); return <span className="mt-in" role="img" aria-label={`${a} على ${b}`}><Frac a={a} b={b} /></span> }

export function MathFig({ m, v, set, off, sol, kind }: { m: MFig; kind?: string; v?: unknown; set?: (v: unknown) => void; off?: boolean; sol?: unknown }) {
  const box = useRef<HTMLDivElement>(null), mode = useRef<boolean | null>(null), o = obj(v), right = sol === undefined ? null : obj(sol)
  const cur = useRef<number[]>([]); cur.current = (Array.isArray(v) ? v : []) as number[]
  const mark = (k: string) => !off || !right ? '' : west(o[k]) === west(right[k]) || (!west(right[k]) && west(o[k]) === '0') ? ' ok' : ' no'
  const cell = (k: string, cls: string, max: number, label: string, next?: string) => <input key={k} data-k={k} className={`mt-c ${cls}${mark(k)}`} value={arD(o[k])} disabled={off} style={cls === 'l' ? { width: Math.max(66, 34 + 15 * String(o[k] ?? '').length) } : undefined} inputMode="numeric" autoComplete="off" aria-label={label}
    onFocus={(e) => e.target.select()}
    onChange={(e) => { let t = arD(e.target.value.replace(/[^\d٠-٩]/g, '')); t = max === 1 ? t.slice(-1) : t.slice(0, max); const n = { ...o }; if (t) n[k] = t; else delete n[k]; set?.(n); if (t && next) box.current?.querySelector<HTMLInputElement>(`[data-k="${next}"]`)?.focus() }} />
  const part = (s: string, small: boolean): ReactNode[] => [...s.matchAll(/~([^~]+)~|\[(\w+)\]|<(\w+)>|[^~[<]+/g)].map((x, i) => {
    if (x[1]) { const [a, b] = x[1].split('/'); return <Frac key={i} a={part(a, true)} b={part(b, true)} /> }
    if (x[2]) return cell(x[2], small ? 's' : 'l', small ? 4 : 6, 'اكتب العدد')
    if (x[3]) return <span key={i} className={'mt-op' + mark(x[3])} role="group" aria-label="اختر العملية">{off ? <b>{OPS[Number(west(o[x[3]]))]}</b> : [1, 2, 3, 4].map((n) => <button key={n} type="button" aria-pressed={Number(o[x[3]]) === n} aria-label={OPN[n]} onClick={() => set?.({ ...o, [x[3]]: n })}>{OPS[n]}</button>)}</span>
    return <span key={i}>{x[0]}</span>
  })
  // التظليل: ضغطة، أو يمرّ بإصبعه على الأجزاء
  const shade = kind === 'shade' && !off, on = (i: number) => cur.current.includes(i)
  const paint = (i: number) => { if (mode.current === null) mode.current = !on(i); if (on(i) === mode.current) return; cur.current = mode.current ? [...cur.current, i] : cur.current.filter((x) => x !== i); set?.(cur.current.length ? cur.current : undefined) }
  const at = (e: PointerEvent) => { const h = document.elementFromPoint(e.clientX, e.clientY)?.getAttribute('data-i'); if (h !== null && h !== undefined) paint(+h) }
  const brush = shade ? { onPointerDown: (e: PointerEvent) => { mode.current = null; at(e) }, onPointerMove: (e: PointerEvent) => { if (e.buttons && mode.current !== null) at(e) }, onPointerUp: () => { mode.current = null } } : {}
  const key = (i: number) => shade ? { tabIndex: 0, role: 'checkbox', 'aria-checked': on(i), 'aria-label': `الجزء ${arD(i + 1)}`, onKeyDown: (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); mode.current = null; paint(i) } } } : {}
  const L = m.line, X = (i: number) => 40 + (i * 560) / L!.n, G = m.grid, C = m.cuts, col = m.col
  const slice = (cx: number, cy: number, r: number, j: number, d: number) => { const p = (k: number) => { const a = (k / d) * 2 * Math.PI - Math.PI / 2; return `${cx + r * Math.cos(a)} ${cy + r * Math.sin(a)}` }; return `M${cx} ${cy}L${p(j)}A${r} ${r} 0 0 1 ${p(j + 1)}Z` }
  const per = C ? Math.min(C.n, C.n > 4 ? Math.ceil(C.n / 2) : 4) : 0
  return <div className="mt" ref={box} dir="rtl">
    {col && <div className="mt-col" dir="ltr" style={{ gridTemplateColumns: `repeat(${col.w},var(--k)) 1.2em` }}>
      {!off && !!set && blanks(col).every((k) => k[0] === '2') && blanks(col).length > 0 && <>{Array.from({ length: col.w }, (_, j) => { const i = col.w - 1 - j; return i ? cell(`c,${i}`, 'c', 2, col.op === '+' ? 'الحمل' : 'الاستلاف') : <i key="x" /> })}<i /></>}
      {col.rows.map((r, i) => <span key={i} className={'mt-row' + (i === 2 ? ' r' : '')}>{[...r].map((ch, j) => { const p = col.w - 1 - j, k = `${i},${p}`; return ch === '▢' ? cell(k, 'd', 1, ['الآحاد', 'العشرات', 'المئات', 'آحاد الآلاف', 'عشرات الآلاف', 'مئات الآلاف'][p], `${i},${p + 1}`) : <b key={j}>{ch === ' ' ? '' : ch}</b> })}<em>{i === 1 ? col.op : ''}</em></span>)}
    </div>}
    {L && <svg viewBox="0 0 640 126" className="mt-svg" role="img" aria-label="خط أعداد">
      <path d="M14 70H626M22 63l-10 7 10 7M618 63l10 7-10 7" className="ax" />
      {Array.from({ length: L.jumps ?? 0 }, (_, i) => <path key={i} d={`M${X(i)} 68Q${(X(i) + X(i + 1)) / 2} 14 ${X(i + 1)} 68`} className="ju" />)}
      {Array.from({ length: L.n + 1 }, (_, i) => { const s = v === i, k = off && sol !== undefined ? (sol === i ? 'ok' : s ? 'no' : '') : s ? 'on' : ''; return <g key={i}><path d={`M${X(i)} ${L.lab[i] ? 56 : 62}V${L.lab[i] ? 84 : 78}`} className="ax" />{L.lab[i] && <text x={X(i)} y="118">{L.lab[i]}</text>}
        {(k || L.mark === i) && <path d={`M${X(i)} 60l-11 -24h22z`} className={'pin ' + k} />}
        {kind === 'line' && !off && <rect x={X(i) - 280 / L.n} y="10" width={560 / L.n} height="114" className="hit" tabIndex={0} role="radio" aria-checked={s} aria-label={L.lab[i] || `العلامة ${arD(i)}`} onClick={() => set?.(i)} onKeyDown={(e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); set?.(i) } }} />}</g> })}
    </svg>}
    {G && <svg viewBox={`0 0 ${G.c * 60 + 6} ${G.r * 50 + 6}`} className={'mt-svg g' + (shade ? ' sh' : '')} style={{ maxWidth: Math.min(420, G.c * 62) }} {...brush} role="img" aria-label={`مستطيل من ${arD(G.r)} صفوف و${arD(G.c)} أعمدة`}>
      {Array.from({ length: G.r * G.c }, (_, i) => { const r = Math.floor(i / G.c), c = G.c - 1 - (i % G.c); return <g key={i}><rect data-i={i} x={3 + c * 60} y={3 + r * 50} width="60" height="50" className={kind === 'shade' ? (on(i) ? 'p on' : 'p') : 'p' + (r < (G.red ?? 0) ? ' a' : '')} {...key(i)} />{i % G.c < (G.green ?? 0) && <path d={`M${3 + c * 60} ${53 + r * 50}l60 -50M${3 + c * 60} ${28 + r * 50}l30 -25M${33 + c * 60} ${53 + r * 50}l30 -25`} className="ha" />}</g> })}
    </svg>}
    {C && <svg viewBox={`0 0 ${per * 100} ${Math.ceil(C.n / per) * 100}`} className={'mt-svg' + (shade ? ' sh' : '')} style={{ maxWidth: per * 110 }} {...brush} role="img" aria-label={`${arD(C.n)} دوائر، كل واحدة ${arD(C.d)} أجزاء`}>
      {Array.from({ length: C.n * C.d }, (_, i) => { const s = Math.floor(i / C.d), j = i % C.d; return <path key={i} data-i={i} d={slice((per - 1 - (s % per)) * 100 + 50, Math.floor(s / per) * 100 + 50, 44, j, C.d)} className={'p' + (kind === 'shade' ? (on(i) ? ' on' : '') : C.take ? (Math.floor(i / C.take) % 2 ? ' b' : ' a') : '')} {...key(i)} /> })}
    </svg>}
    {m.bars && <div className="mt-bars" role="img" aria-label="لوحة الكسور">{m.bars.map((d) => <div key={d}>{Array.from({ length: d }, (_, i) => <span key={i}>{d === 1 ? '١' : <Frac a="١" b={arD(d)} />}</span>)}</div>)}</div>}
    {m.clock !== undefined && <svg viewBox="0 0 200 200" className="mt-svg k" role="img" aria-label="clock"><circle cx="100" cy="100" r="94" className="face" />{Array.from({ length: 12 }, (_, i) => { const a = ((i + 1) / 6) * Math.PI - Math.PI / 2; return <text key={i} x={100 + 76 * Math.cos(a)} y={107 + 76 * Math.sin(a)}>{i + 1}</text> })}<path d="M100 100V40" className="mh" /><path d="M100 100V58" className="hh" transform={`rotate(${m.clock * 30} 100 100)`} /><circle cx="100" cy="100" r="6" className="dot" /></svg>}
    {m.t && <div className="mt-t">{m.t.split('\n').map((l, i) => <p key={i}>{l.split(/(?= = )/).map((z, j) => <span key={j} className="mt-eq">{part(z.trim(), false)}</span>)}</p>)}</div>}
  </div>
}
