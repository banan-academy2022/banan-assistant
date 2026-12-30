/** لوحة حروف داخل الصفحة: برامج الكتابة والإملاء، وأسئلة إملاء الدرس. (نفس الملف في المستودعين) */
import { useEffect, useRef } from 'react'
import './keys.css'

/* ===== الكتابة بلوحة حروف داخل الصفحة: حتى لا يصحّح الجهاز الإملاء عنه ===== */
const ROWS = ['ابتثجحخد', 'ذرزسشصضط', 'ظعغفقكلم', 'نهوي'], EXTRA = 'ءأإآؤئةى', EN = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
export function Keys({ v, set, more, line, off, only, en, onGo }: { v: string; /** لوحة إنجليزية: لإملاء كلمة */ en?: boolean; set: (v: string) => void; more?: boolean; line?: string; off?: boolean; only?: string; onGo: () => void }) {
  const R = useRef({ v, set, off, onGo }); useEffect(() => { R.current = { v, set, off, onGo } })
  useEffect(() => { const f = (e: KeyboardEvent) => { const r = R.current; if (r.off || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement)?.tagName === 'TEXTAREA') return; if (e.key === 'Backspace') { e.preventDefault(); r.set(r.v.slice(0, -1)) } else if (e.key === 'Enter') { e.preventDefault(); if (r.v.trim()) r.onGo() } else if (en ? /^[a-z]$/i.test(e.key) || (!!line && (line + ' ').includes(e.key)) : /^[\u0621-\u063A\u0641-\u064A]$/.test(e.key) || (line && (line + ' ').includes(e.key))) { e.preventDefault(); r.set(r.v + (en ? e.key.toLowerCase() : e.key)) } }; window.addEventListener('keydown', f); return () => window.removeEventListener('keydown', f) }, [line, en])
  const K = (c: string) => <button key={c} type="button" disabled={off} onClick={() => set(v + c)}>{c}</button>
  if (en) return <div className="pp-kb en" aria-label="لوحة الحروف الإنجليزية">{EN.map((r, i) => <div key={r}>{[...r].map(K)}{i === 2 && <button type="button" className="wide" disabled={off || !v} onClick={() => set(v.slice(0, -1))}>امسح</button>}</div>)}{line && <div>{[...line].map(K)}<button type="button" className="space" disabled={off} onClick={() => set(v + ' ')}>space</button></div>}</div>
  return <div className="pp-kb" aria-label="لوحة الحروف">{only ? <div className="few">{[...only].map(K)}</div> : <>{ROWS.map((r) => <div key={r}>{[...r].map(K)}{r === 'نهوي' && !more && !line && <button type="button" className="wide" disabled={off || !v} onClick={() => set(v.slice(0, -1))}>امسح</button>}</div>)}{(more || line) && <div>{[...EXTRA].map(K)}</div>}</>}
    {(more || line || only) && <div>{line && [...line].map(K)}{line && <button type="button" className="space" disabled={off} onClick={() => set(v + ' ')}>مسافة</button>}<button type="button" className="wide" disabled={off || !v} onClick={() => set(v.slice(0, -1))}>امسح</button></div>}</div>
}
