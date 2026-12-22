/** ✍️ التعبير المتدرّج: الأنواع، وبطاقات الشرح والفقرة الملوّنة (مشترك بين الطالب والطاقم) */
import './writing.css'

export interface Part { r: 'main' | 'sup' | 'exp' | 'end' | 'conn'; t: string }
export interface WCard { title: string; body?: string; parts?: Part[]; bad?: string; good?: string }
export interface WField { k: string; label: string; hint: string; min: number; start?: string; big?: boolean }
export interface WTask { prompt: string; topics?: string[]; carry?: string[]; fields: WField[]; model: Part[]; rubric: { k: string; t: string }[] }
export interface WStation { id: number; stage: number; title: string; goal: string; ok: boolean; content: { cards: WCard[]; items: { id: number; kind: string; body: { q: string; answer?: number | boolean; options?: string[]; bins?: string[]; items?: (string | { t: string; b: number })[]; explain?: string } }[]; write: WTask } }
// eslint-disable-next-line react-refresh/only-export-components
export const W_STAGES = ['أبني الجملة', 'أبني أجزاء الفقرة', 'أكتب الفقرة']
const ROLE: Record<Part['r'], string> = { main: 'الجملة المفتاحية', sup: 'جملة داعمة', exp: 'جملة توسعية', end: 'الختام', conn: 'أداة ربط' }
// eslint-disable-next-line react-refresh/only-export-components
export const PIECE: Record<string, string> = { main: 'الجملة المفتاحية', s1: 'الداعمة الأولى', s2: 'الداعمة الثانية', s3: 'الداعمة الثالثة', x1: 'توسيع الأولى', x2: 'توسيع الثانية', x3: 'توسيع الثالثة', end: 'الختام' }
// eslint-disable-next-line react-refresh/only-export-components
export const pieceRole = (k: string): Part['r'] => (k[0] === 's' ? 'sup' : k[0] === 'x' ? 'exp' : k === 'end' ? 'end' : 'main')

/** فقرة تتلوّن فيها كل جملة حسب دورها، مع مفتاح الألوان */
export function Para({ parts, key2 = true }: { parts: Part[]; key2?: boolean }) {
  const used = (Object.keys(ROLE) as Part['r'][]).filter((r) => parts.some((p) => p.r === r))
  return <div className="wr-para"><p>{parts.map((p, i) => <span key={i} className={'wr-' + p.r}>{p.t} </span>)}</p>{key2 && used.length > 1 && <ul>{used.map((r) => <li key={r} className={'wr-' + r}>{ROLE[r]}</li>)}</ul>}</div>
}
export const WCardView = ({ c }: { c: WCard }) => (
  <div className="wr-card">
    {c.body && <div className="wr-body">{c.body.split('\n').map((l, i) => <p key={i}>{l}</p>)}</div>}
    {c.parts && <Para parts={c.parts} />}
    {c.bad && <div className="wr-ex bad"><b>قبل</b><div>{c.bad.split('\n').map((l, i) => <p key={i}>{l}</p>)}</div></div>}
    {c.good && <div className="wr-ex good"><b>{c.bad ? 'بعد' : 'مثال'}</b><div>{c.good.split('\n').map((l, i) => <p key={i}>{l}</p>)}</div></div>}
  </div>
)
