/** ✍️ التعبير المتدرّج للطاقم: محتوى المحطة قبل اعتمادها، وتصحيح كتابات الطلاب بالمعايير (بلا علامات) */
import { useState } from 'react'
import { num } from '../../lib/dates'
import { PIECE, Para, WCardView } from '../writing/parts'
import type { WStation } from '../writing/parts'

export interface Work { student_id: number; station: number; status: string; topic: string | null; parts: Record<string, string>; tries: number; note: string | null; sent_at: string | null; history: { marks: string[] | null; note: string | null }[] }
const answerOf = (x: WStation['content']['items'][number]) => { const b = x.body
  return x.kind === 'choice' ? b.options![b.answer as number] : x.kind === 'tf' ? (b.answer ? 'صح' : 'خطأ') : x.kind === 'order' ? (b.items as string[]).join(' ← ') : b.bins!.map((n, i) => `${n}: ${(b.items as { t: string; b: number }[]).filter((y) => y.b === i).map((y) => y.t).join('، ')}`).join(' | ') }

export function StationContent({ s }: { s: WStation }) {
  const c = s.content
  return <div className="wrs-c"><h4>البطاقات</h4>{c.cards.map((x, i) => <div key={i}><b>{x.title}</b><WCardView c={x} /></div>)}
    <h4>التدريب</h4><ol className="wrs-q">{c.items.map((x) => <li key={x.id}><b>{x.body.q}</b><br />الجواب: {answerOf(x)}<br /><small className="muted">{x.body.explain}</small></li>)}</ol>
    <h4>الكتابة</h4><p style={{ margin: 0 }}>{c.write.prompt}</p>{c.write.topics && <p style={{ margin: 0 }}>المواضيع: {c.write.topics.join('، ')}</p>}<ul className="wrs-q">{c.write.fields.map((f) => <li key={f.k}>{f.label} ({num(f.min)} كلمات على الأقل)</li>)}</ul><b>مثال يراه الطالب</b><Para parts={c.write.model} />
    <h4>معايير التصحيح</h4><ul className="wrs-q">{c.write.rubric.map((r) => <li key={r.k}>{r.t}</li>)}</ul></div>
}

export function Review({ w, s, name, prev, busy, go }: { w: Work; s: WStation; name: string; prev: Work[]; busy: boolean; go: (marks: string[], note: string) => void }) {
  const [m, setM] = useState<string[]>([]), [note, setNote] = useState(''), R = s.content.write.rubric, full = m.length === R.length
  const last = w.history[w.history.length - 1], carry = (s.content.write.carry ?? []).map((k) => ({ k, t: prev.find((x) => x.parts[k])?.parts[k] })).filter((x) => x.t)
  return (
    <section className="wrs-w"><header><b>{name}</b><span>{s.title}</span>{w.topic && <span className="muted">الموضوع: {w.topic}</span>}{w.tries > 1 && <span className="muted">المحاولة {num(w.tries)}</span>}</header>
      {carry.length > 0 && <details><summary>ما كتبه في المحطات السابقة</summary><div className="wrs-t">{carry.map((x) => <div key={x.k}><small>{PIECE[x.k]}</small>{x.t}</div>)}</div></details>}
      <div className="wrs-t">{s.content.write.fields.map((f) => <div key={f.k}><small>{f.label}</small>{f.start ? f.start + ' ' : ''}{w.parts[f.k]}</div>)}</div>
      {last && <small className="muted">في المرة السابقة بقي: {R.filter((r) => !last.marks?.includes(r.k)).map((r) => r.t).join('، ')}{last.note ? `. كتبتِ له: «${last.note}»` : ''}</small>}
      <div className="sq-steps">{R.map((r) => { const on = m.includes(r.k); return <button key={r.k} type="button" role="checkbox" aria-checked={on} className="sq-t" disabled={busy} onClick={() => setM(on ? m.filter((x) => x !== r.k) : [...m, r.k])}><i aria-hidden="true">{on ? '✓' : ''}</i><span><b>{r.t}</b></span></button> })}</div>
      <textarea className="input" rows={2} maxLength={500} aria-label="ملاحظة للطالب" placeholder="ملاحظة قصيرة للطالب (اختياري)" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="ps-row"><button type="button" className="btn btn-primary" disabled={busy} onClick={() => go(m, note)}>{full ? 'أتقن المحطة' : 'أعدها للطالب ليحسّنها'}</button><small className="muted">{full ? 'كل المعايير متحققة' : 'يرى الطالب المعايير التي لم تضعي عليها صحًّا'}</small></div></section>
  )
}
