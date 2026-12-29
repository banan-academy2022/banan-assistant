/** خط المحطات في صفحة الطالب، وفي «المسارات» عند الطاقم */
import type { ReactNode } from 'react'
import './kid.css'

export type Theme = 'math' | 'ar' | 'en' | 'sci'
// شكل المحطة لكل مادة: دائرة بتدريج هندسي، نجمة ثمانية، سداسي
const SHAPE: Record<Theme, ReactNode> = {
  math: <><circle cx="50" cy="50" r="38" className="f" />{Array.from({ length: 24 }, (_, i) => <path key={i} className="t" d={`M50 ${i % 6 ? 5 : 2}V9`} transform={`rotate(${i * 15} 50 50)`} />)}</>,
  ar: <><path className="t" d="M50 2 64 16H84V36L98 50 84 64V84H64L50 98 36 84H16V64L2 50 16 36V16H36z" /><path className="f" d="M50 10 61.5 22H78V38.5L90 50 78 61.5V78H61.5L50 90 38.5 78H22V61.5L10 50 22 38.5V22H38.5z" /></>,
  en: <><path className="t" d="M50 2 91.6 26V74L50 98 8.4 74V26z" /><path className="f" d="M50 11 83.8 30.5V69.5L50 89 16.2 69.5V30.5z" /></>,
  sci: <><circle cx="50" cy="50" r="37" className="f" /><ellipse className="t" cx="50" cy="50" rx="49" ry="19" transform="rotate(-28 50 50)" /><ellipse className="t" cx="50" cy="50" rx="49" ry="19" transform="rotate(28 50 50)" /></>,
}
export interface Stop { key: string | number; label: string; ltr?: boolean; sub: ReactNode; mark: ReactNode; state: 'done' | 'cur' | 'open' | 'lock'; onClick: () => void }
const ROW = 132
/** خط السير: محطات متعرّجة على خط واحد، والجزء المنجز مضاء */
export function Route({ stops, theme }: { stops: Stop[]; theme: Theme }) {
  const x = (i: number) => (i % 2 ? 26 : 74), y = (i: number) => ROW * i + ROW / 2
  const seg = (i: number) => { const a = y(i), b = y(i + 1), m = (a + b) / 2; return `M${x(i)} ${a}C${x(i)} ${m} ${x(i + 1)} ${m} ${x(i + 1)} ${b}` }
  return (
    <div className="pa-route" style={{ height: ROW * stops.length }}>
      <svg className="pa-line" viewBox={`0 0 100 ${ROW * stops.length}`} preserveAspectRatio="none" aria-hidden="true">
        {stops.slice(1).map((_, i) => <g key={i}><path className="rail" d={seg(i)} />{stops[i].state === 'done' && <path className="lit" d={seg(i)} />}</g>)}
      </svg>
      {stops.map((s, i) => {
        const right = x(i) > 50
        return (
          <div key={s.key}>
            <button type="button" className={'pa-stop ' + s.state} disabled={s.state === 'lock'} aria-label={s.label} style={{ left: `${x(i)}%`, top: y(i) }} onClick={s.onClick}>
              <svg viewBox="0 0 100 100" aria-hidden="true">{SHAPE[theme]}</svg><span>{s.mark}</span>
            </button>
            <div className={'pa-tag ' + s.state} style={{ top: y(i), ...(right ? { right: 'calc(26% + 58px)', left: 0, textAlign: 'right' } : { left: 'calc(26% + 58px)', right: 0, textAlign: 'left' }) }}>
              <b dir={s.ltr ? 'ltr' : 'rtl'}>{s.label}</b>{s.sub}
            </div>
          </div>
        )
      })}
    </div>
  )
}
