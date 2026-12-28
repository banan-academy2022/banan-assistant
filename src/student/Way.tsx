/** خطوات المادة اليوم بالترتيب: كل هدف وأفكاره، ثم الكويز إن فُتح، ثم خليط الأهداف، ثم مراجعة من دروس سابقة. الخطوة التالية تُفتح بعد إنهاء التي قبلها. */
import { useEffect } from 'react'
import { N, SND } from './core'

export interface WStep { id: string; /** اسم الدرس، يُكتب مرة فوق أول خطوة منه */ lesson?: string; kind: string; title: string; ideas?: string[]; st: 'done' | 'todo' | 'stuck'; /** بدأ به ولم يكمل */ open?: boolean; run?: () => void }
const steps = (n: number) => n === 1 ? 'خطوة واحدة' : n === 2 ? 'خطوتان' : `${N(n)} ${n <= 10 ? 'خطوات' : 'خطوة'}`
/** ما عليه في المادة، لبطاقة «مهام اليوم» */
export const wayNote = (l: WStep[]) => { const left = l.filter((x) => x.st === 'todo').length; return left === l.length ? steps(left) : left === 1 ? 'بقيت خطوة واحدة' : left === 2 ? 'بقيت خطوتان' : `بقيت ${steps(left)}` }

export function Way({ subj, list, onBack }: { subj: string; list: WStep[]; onBack: () => void }) {
  const now = list.find((x) => x.st === 'todo'), many = new Set(list.map((x) => x.lesson).filter(Boolean)).size > 1
  useEffect(() => { window.scrollTo(0, 0); const t = setTimeout(() => { if (list.some((x) => x.st === 'done')) document.querySelector('.wy .n')?.scrollIntoView({ block: 'center' }) }, 80); return () => clearTimeout(t) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return <div className="dy wy"><main>
    <button type="button" className="wy-back" onClick={() => { SND.tap(); onBack() }}>→ مهام اليوم</button>
    <div className="dy-h"><h1>{subj}</h1><p>{!now ? 'أنهيت خطوات اليوم كلها.' : list.some((x) => x.st === 'done') ? `أحسنت، ${wayNote(list)}.` : 'امشِ عليها بالترتيب، خطوة بعد خطوة.'}</p></div>
    <ol className="dy-day">{list.map((s, i) => <li key={s.id} className={s.st === 'done' ? 'd' : s === now ? 'n' : 'z'}>
      {s.lesson && s.lesson !== list[i - 1]?.lesson && many && <h2 dir="auto">{s.lesson}</h2>}
      <i aria-label={s.st === 'done' ? 'أنهيتها' : `الخطوة ${N(i + 1)}`}>{s.st === 'done' ? '✓' : N(i + 1)}</i>
      <div className="wy-c"><small>{s.kind}</small><b dir="auto">{s.title}</b>
        {s.st === 'stuck' && <p>ستشرحها لك معلمتك.</p>}
        {s.st !== 'done' && !!s.ideas?.length && s.ideas.length > 1 && <ol className="wy-i">{s.ideas.map((x) => <li key={x}><bdi>{x}</bdi></li>)}</ol>}
        {s === now && s.run && <button type="button" className="gd-hit" onClick={() => { SND.tap(); s.run!() }}>{s.open ? 'أكمل' : 'ابدأ'}</button>}</div></li>)}</ol>
    {!now && <button type="button" className="gd-hit" onClick={() => { SND.tap(); onBack() }}>إلى مهام اليوم</button>}
  </main></div>
}
