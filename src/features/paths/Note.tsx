/** وقفة الدفتر: ما يكتبه الطالب أو يرسمه في دفتره في وسط المهارة. ورقة مسطّرة ونموذج واضح. */
import { Tx, Venn } from './item'
import type { Region } from './item'
import './lab.css'

export interface Note { do: string; t: string; lines?: string[]; en?: boolean; venn?: { names: string[]; at: Record<string, Region> }; fig?: string; see: string }
const ink = '#39364a', st = { fill: 'none', stroke: ink, strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
const T = ({ x, y, t }: { x: number; y: number; t: string }) => <text x={x} y={y} textAnchor="middle" fontSize="16" fontWeight="700" fill={ink}>{t}</text>
const Arr = ({ x, y, d, c }: { x: number; y: number; d: number; c: string }) => <path d={`M${x} ${y}V${y + d}M${x - 7} ${y + d - Math.sign(d) * 10}L${x} ${y + d}L${x + 7} ${y + d - Math.sign(d) * 10}`} {...st} stroke={c} strokeWidth="4" />
function Fig({ k }: { k: string }) {
  const L: Record<string, React.ReactNode> = {
    layers: <><rect x="112" y="42" width="136" height="44" fill="#f6dc8a" /><rect x="112" y="86" width="136" height="50" fill="#bfe0ee" /><rect x="112" y="136" width="136" height="46" fill="#d9a24a" /><path d="M110 24V184H250V24" {...st} /><T x={180} y={70} t="زيت" /><T x={180} y={117} t="ماء" /><T x={180} y={165} t="عسل" /></>,
    brick: <><path d="M20 150V112H40Q46 126 52 126H138Q144 126 150 112H168V150Z" fill="#f6dc8a" stroke={ink} strokeWidth="3" /><rect x="48" y="92" width="94" height="32" {...st} fill="#fff" /><path d="M196 150V112H240Q250 140 256 140H286Q292 140 300 112H344V150Z" fill="#f6dc8a" stroke={ink} strokeWidth="3" /><rect x="254" y="44" width="34" height="94" {...st} fill="#fff" /><T x={94} y={184} t="ضغط ....." /><T x={270} y={184} t="ضغط ....." /></>,
    bottle: <><path d="M252 34H284V52Q306 60 306 78V178H230V78Q230 60 252 52Z" fill="#cfe7f1" stroke={ink} strokeWidth="3" />{[[90, 60], [122, 88], [152, 118]].map(([y, r]) => <path key={y} d={`M230 ${y}Q${230 - r} ${y} ${230 - r * 1.55} 186`} {...st} stroke="#3d8db8" />)}<path d="M20 188H340" {...st} /></>,
    press: <><path d="M40 70V176H320V60M80 70V136H214V60" {...st} /><path d="M42 104H78V136H216V96H318V174H42Z" fill="#cfe7f1" /><rect x="42" y="92" width="36" height="12" fill="#fff" stroke={ink} strokeWidth="3" /><rect x="217" y="84" width="100" height="12" fill="#fff" stroke={ink} strokeWidth="3" /><Arr x={60} y={42} d={40} c="#a33d2e" /><Arr x={267} y={76} d={-44} c="#2f6b38" /><T x={60} y={30} t="الصغرى" /><T x={318} y={36} t="الكبرى" /></>,
    float: <><path d="M20 62V186H340V62" {...st} /><rect x="22" y="78" width="316" height="106" fill="#cfe7f1" /><path d="M20 78H340" {...st} strokeWidth="2" /><rect x="262" y="58" width="42" height="38" fill="#fff" stroke={ink} strokeWidth="3" /><rect x="160" y="110" width="42" height="38" fill="#fff" stroke={ink} strokeWidth="3" /><rect x="58" y="145" width="42" height="38" fill="#fff" stroke={ink} strokeWidth="3" /><T x={283} y={120} t="....." /><T x={181} y={104} t="....." /><T x={79} y={138} t="....." /></>,
    force: <><path d="M60 40V188H300V40" {...st} /><rect x="62" y="62" width="236" height="124" fill="#cfe7f1" /><rect x="152" y="96" width="56" height="50" fill="#fff" stroke={ink} strokeWidth="3" /><Arr x={180} y={92} d={-48} c="#2f6b38" /><Arr x={180} y={150} d={34} c="#a33d2e" /><T x={246} y={64} t="....." /><T x={246} y={172} t="....." /></>,
  }
  return <svg viewBox="0 0 360 200" role="img" aria-label="رسم توضيحي لترسمه في دفترك" style={{ width: '100%', maxWidth: 420, display: 'block', margin: '0 auto' }}>{L[k]}</svg>
}
export function NoteView({ n }: { n: Note }) {
  return <div className="nb"><h2><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19zM14 7l3 3" /></svg>{n.do}</h2><p className="nb-t"><Tx t={n.t} /></p>
    {(n.lines || n.venn || n.fig) && <div className="nb-p" dir={n.en ? 'ltr' : 'rtl'} lang={n.en ? 'en' : 'ar'}>{n.lines?.map((x) => <p key={x}><Tx t={x} /></p>)}{n.venn && <div className="nb-v"><Venn names={n.venn.names} at={n.venn.at} /></div>}{n.fig && <Fig k={n.fig} />}</div>}</div>
}
