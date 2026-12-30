/** غرفة «اسمع ونفّذ»: يضغط الشيء ثم المكان. (نفس الملف في المستودعين) */
import { useState } from 'react'

const OB: Record<string, [string, string]> = { redbook: ['📕', 'red book'], bluebook: ['📘', 'blue book'], greenbook: ['📗', 'green book'], cup: ['☕', 'cup'], ball: ['⚽', 'ball'], cap: ['🧢', 'cap'], cat: ['🐱', 'cat'], bag: ['🎒', 'bag'], key: ['🔑', 'key'], clock: ['⏰', 'clock'], teddy: ['🧸', 'teddy bear'], redapple: ['🍎', 'red apple'], greenapple: ['🍏', 'green apple'], umbrella: ['☂️', 'umbrella'], pencil: ['✏️', 'pencil'] }
/** المكان: مستطيل الضغط، ومكان أول شيء يوضع فيه، واسمه */
const PL: Record<string, { r: [number, number, number, number]; p: [number, number]; n: string }> = { shelf: { r: [24, 36, 200, 84], p: [58, 96], n: 'on the shelf' }, table: { r: [262, 150, 196, 78], p: [296, 218], n: 'on the table' }, under: { r: [276, 244, 168, 92], p: [312, 322], n: 'under the table' }, chair: { r: [136, 176, 108, 98], p: [172, 256], n: 'on the chair' }, door: { r: [474, 214, 78, 128], p: [508, 330], n: 'next to the door' }, bed: { r: [16, 292, 216, 108], p: [104, 342], n: 'on the bed' }, box: { r: [306, 350, 140, 84], p: [346, 398], n: 'in the box' } }
export const nameOf = (o: string) => OB[o]?.[1] ?? o
export const placeOf = (p: string) => PL[p]?.n ?? p
export type Put = [string, string]
export function Scene({ ob, put, set, off }: { ob: string[]; put: Put[]; set: (p: Put[]) => void; off?: boolean }) {
  const [sel, setSel] = useState<string | null>(null), free = ob.filter((o) => !put.some((p) => p[0] === o))
  const drop = (pl: string) => { if (off || !sel) return; set([...put.filter((p) => p[0] !== sel), [sel, pl]]); setSel(null) }
  return <div className="lz-room">
    <svg viewBox="0 0 660 446" role="group" aria-label="الغرفة">
      <rect width="660" height="300" fill="#efe6d3" /><rect y="300" width="660" height="146" fill="#d9c7a6" /><rect y="296" width="660" height="7" fill="#fff" />
      <g><rect x="300" y="30" width="120" height="92" rx="6" fill="#fff" /><rect x="308" y="38" width="104" height="76" fill="#bcd9e8" /><path d="M360 38v76M308 76h104" stroke="#fff" strokeWidth="5" /></g>
      <rect x="28" y="104" width="192" height="11" rx="3" fill="#8a6540" /><path d="M52 115v14M196 115v14" stroke="#8a6540" strokeWidth="7" />
      <rect x="556" y="86" width="90" height="244" rx="5" fill="#9a6f45" /><rect x="567" y="100" width="68" height="92" rx="4" fill="#855d38" /><rect x="567" y="206" width="68" height="108" rx="4" fill="#855d38" /><circle cx="569" cy="212" r="6" fill="#f0d389" />
      <path d="M148 176v164M236 256v84M148 258h88M160 300h76" stroke="#6b4c30" strokeWidth="10" strokeLinecap="round" /><rect x="144" y="250" width="98" height="13" rx="4" fill="#7d5a39" />
      <rect x="258" y="224" width="204" height="14" rx="4" fill="#7d5a39" /><path d="M272 238v104M448 238v104" stroke="#6b4c30" strokeWidth="12" />
      <rect x="16" y="350" width="222" height="56" rx="8" fill="#5b557a" /><rect x="16" y="336" width="222" height="26" rx="8" fill="#8f88b5" /><rect x="22" y="322" width="62" height="28" rx="12" fill="#fff" /><rect x="10" y="300" width="13" height="118" rx="4" fill="#6b4c30" /><rect x="232" y="350" width="11" height="68" rx="4" fill="#6b4c30" />
      <path d="M312 372h128l-10 58H322z" fill="#c69a5f" /><path d="M306 372l18-16h104l18 16z" fill="#a87d45" />
      {sel && !off && Object.entries(PL).map(([k, v]) => <rect key={k} x={v.r[0]} y={v.r[1]} width={v.r[2]} height={v.r[3]} rx="12" className="lz-zone" role="button" tabIndex={0} aria-label={v.n} onClick={() => drop(k)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); drop(k) } }} />)}
      {put.map(([o, p]) => { const k = put.filter((x) => x[1] === p).findIndex((x) => x[0] === o), [x, y] = PL[p].p; return <text key={o} x={x + k * 46} y={y} fontSize="42" textAnchor="middle" className="lz-obj" pointerEvents={sel || off ? 'none' : 'auto'} onClick={() => { if (!off) { set(put.filter((q) => q[0] !== o)); setSel(o) } }}>{OB[o]?.[0]}</text> })}
    </svg>
    <div className="lz-tray" dir="ltr">{free.map((o) => <button key={o} type="button" disabled={off} aria-label={nameOf(o)} aria-pressed={sel === o} onClick={() => setSel(sel === o ? null : o)}>{OB[o]?.[0]}</button>)}</div>
    {!off && <small>{sel ? 'والآن اضغط المكان في الغرفة.' : put.length ? 'لتغيّر شيئًا وضعته، اضغط عليه.' : 'اضغط الشيء، ثم اضغط مكانه في الغرفة.'}</small>}
  </div>
}
