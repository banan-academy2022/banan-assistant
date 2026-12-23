/** مختبرات الرياضيات والعربية والإنجليزية: سحب وضغط وتركيب، وكل خطوة تظهر نتيجتها فورًا. */
import { useEffect, useRef, useState } from 'react'
import { Venn, useChips } from './item'
import type { Region } from './item'
import type { LabProps } from './Lab'

const AR = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d])
const S = (l: string[]) => l.length ? `{${l.join('، ')}}` : 'Ø'
/** ينتظر قليلًا ليرى الطالب ما فعل، ثم يعلن النجاح */
function useWin(ok: boolean, { win, done }: LabProps, wait = 600) { useEffect(() => { if (ok && !done) { const i = setTimeout(win, wait); return () => clearTimeout(i) } }) }

/* ---------- شكل فن الحيّ ---------- */
type At = Record<string, Region>
const VL: Record<number, { names: string[]; items: string[]; say: (g: (r: Region[]) => string[]) => string[]; ok: ((g: (r: Region[]) => string[]) => boolean)[]; hit?: Region[] }> = {
  1: { names: ['س'], items: ['٢', '٣', '٤', '٦', '٧', '٩'], say: (g) => [`س = ${S(g(['a']))}`], ok: [(g) => S(g(['a'])) === '{٢، ٤، ٦}', (g) => S(g(['a'])) === '{٦، ٧، ٩}', (g) => !g(['a']).length], hit: ['a'] },
  2: { names: ['س', 'ص'], items: ['٣', '٤', '٥', '٧', '٩'], say: (g) => [`س = ${S(g(['a', 'ab']))}`, `ص = ${S(g(['b', 'ab']))}`], ok: [(g) => g(['a', 'ab']).includes('٥') && g(['o']).includes('٧'), (g) => g(['ab']).length > 1 && !g(['b']).length && g(['a']).length > 0, (g) => g(['ab']).length > 1 && !g(['a', 'b']).length], hit: ['ab'] },
  4: { names: ['س'], items: ['١', '٢', '٣', '٤', '٥'], say: (g) => [`س = ${S(g(['a']))}`, `متممة س = ${S(g(['o']))}`], ok: [(g) => S(g(['o'])) === '{١، ٣}', (g) => !g(['o']).length, (g) => g(['o']).length === 5], hit: ['o'] },
  5: { names: ['س', 'ص'], items: ['١', '٢', '٣', '٤', '٥', '٦'], say: (g) => [`س ∩ ص = ${S(g(['ab']))}`, `س ∪ ص = ${S(g(['a', 'b', 'ab']))}`], ok: [(g) => S(g(['ab'])) === '{٢، ٣}', (g) => !g(['ab']).length && g(['a']).length > 1 && g(['b']).length > 1, (g) => g(['ab']).length === 1 && !g(['o']).length], hit: ['ab'] },
  6: { names: ['س', 'ص'], items: ['١', '٢', '٣', '٤', '٥'], say: (g) => [`س − ص = ${S(g(['a']))}`, `ص − س = ${S(g(['b']))}`], ok: [(g) => S(g(['a'])) === '{١، ٢}', (g) => S(g(['b'])) === '{٥}', (g) => !g(['a']).length && g(['ab']).length > 1], hit: ['a'] },
}
export function VennLab({ k, ...p }: LabProps & { k: number }) {
  const V = VL[k], [at, setAt] = useState<At>(() => Object.fromEntries(V.items.map((t) => [t, 'o' as Region])))
  const g = (r: Region[]) => V.items.filter((t) => r.includes(at[t])), c = useChips((t, r) => { if (r) setAt({ ...at, [t]: r as Region }) }, p.done), h = k === 6 && p.m === 1 ? ['b' as Region] : V.hit!
  useWin(V.ok[p.m](g), p, 700)
  return <><Venn names={V.names} at={at} cls={Object.fromEntries(h.map((r) => [r, 'on']))} chip={c.chip} region={(r) => c.drop(r)} /><p className="lb-set" aria-live="polite">{V.say(g).map((x) => <span key={x} style={{ display: 'block' }}>{x}</span>)}</p></>
}
/* ---------- المجموعات الجزئية ---------- */
export function Subsets(p: LabProps) {
  const E = ['١', '٣', '٥'], [on, setOn] = useState<string[]>([]), [got, setGot] = useState<string[]>([]), cur = S(E.filter((x) => on.includes(x))), have = got.includes(cur)
  useWin(p.m === 0 ? got.includes('Ø') : p.m === 1 ? got.includes('{١، ٣، ٥}') : got.length === 8, p)
  return <><div className="lb-lamps">{E.map((x) => <button key={x} type="button" className="lb-lamp" aria-pressed={on.includes(x)} disabled={p.done} onClick={() => setOn(on.includes(x) ? on.filter((y) => y !== x) : [...on, x])}>{x}</button>)}</div>
    <p className="lb-set">{cur}</p><div className="lb-c"><button type="button" className="lb-b go" disabled={p.done || have} onClick={() => setGot([...got, cur])}>{have ? 'جمعتها من قبل' : 'اجمعها'}</button></div>
    <div className="lb-jar" aria-label="ما جمعته">{got.length ? got.map((x) => <span key={x}>{x}</span>) : <small>هنا تظهر المجموعات التي تجمعها</small>}</div>{p.m === 2 && <p className="lb-set">جمعت {AR(got.length)}</p>}</>
}
/* ---------- حفظ اللسان ---------- */
const TALK: [string, boolean][] = [['شكرًا لك', true], ['غيبة', false], ['أحسنت', true], ['كذب', false], ['نصيحة', true], ['شتيمة', false]]
export function Fire(p: LabProps) {
  const [w, setW] = useState(0), [put, setPut] = useState<Record<number, string>>({}), [no, setNo] = useState(''), [held, setHeld] = useState<string[]>([]), size = Math.max(0, 1 - w / 6)
  useWin(p.m === 0 ? w >= 6 : p.m === 1 ? Object.keys(put).length === 3 : held.length === 3, p)
  if (p.m === 0) return <div className="lb-stage"><svg viewBox="0 0 320 220" role="img" aria-label="نار تصغر كلما ضغطت على الصدقة"><rect x="80" y="188" width="160" height="16" rx="8" fill="#7a5233" transform="rotate(5 160 196)" /><rect x="80" y="188" width="160" height="16" rx="8" fill="#94683f" transform="rotate(-6 160 196)" />
    <g style={{ transform: `translate(160px,192px) scale(${size})`, transition: 'transform .5s cubic-bezier(.2,1.3,.4,1)' }}><path d="M0 0C-62-6-66-62-30-98C-28-74-12-72-10-92C-8-122 10-140 26-152C20-122 62-92 56-46C52-14 32 0 0 0Z" fill="#e8743b"><animate attributeName="d" dur="1.1s" repeatCount="indefinite" values="M0 0C-62-6-66-62-30-98C-28-74-12-72-10-92C-8-122 10-140 26-152C20-122 62-92 56-46C52-14 32 0 0 0Z;M0 0C-58-6-60-58-38-90C-26-78-18-70-6-96C-2-126-4-136 8-160C22-120 56-96 58-50C54-14 32 0 0 0Z;M0 0C-62-6-66-62-30-98C-28-74-12-72-10-92C-8-122 10-140 26-152C20-122 62-92 56-46C52-14 32 0 0 0Z" /></path><path d="M0-4C-32-8-30-44-8-66C-4-44 28-44 28-26C28-10 16-4 0-4Z" fill="#ffd36b" /></g>
    {w > 0 && <g key={w}>{[0, 1, 2, 3, 4].map((i) => <path key={i} d="M0 0C-7 11-7 18 0 18C7 18 7 11 0 0Z" fill="#4aa3cf" transform={`translate(${110 + i * 25} 0)`}><animateTransform attributeName="transform" type="translate" from={`${110 + i * 25} ${-20 - i * 9}`} to={`${110 + i * 25} 180`} dur=".55s" fill="freeze" /><animate attributeName="opacity" from="1" to="0" begin=".45s" dur=".2s" fill="freeze" /></path>)}</g>}
    {size === 0 && <text x="160" y="120" textAnchor="middle" fontSize="26" fontWeight="800" fill="#3a5f3e">انطفأت</text>}</svg><button type="button" className="lb-b go" disabled={p.done || w >= 6} onClick={() => setW(w + 1)}>الصدقة</button></div>
  if (p.m === 1) { const Q = ['رأس الأمر (الأساس)', 'عموده', 'ذروة سنامه (أعلاه)'], A = ['الإسلام', 'الصلاة', 'الجهاد'], i = Object.keys(put).length
    return <><div className="lb-stage"><svg viewBox="0 0 320 220" role="img" aria-label="خيمة لها أساس وعمود وقمة"><rect x="40" y="184" width="240" height="18" rx="9" fill={put[0] ? '#4b7550' : '#c4cfc4'} style={{ transition: '.4s' }} />{put[1] && <path className="lb-pop" d="M160 40L52 184H268Z" fill="#f6e3b8" stroke="#b98a3a" strokeWidth="3" />}<rect x="153" y="42" width="14" height="142" rx="6" fill={put[1] ? '#8a5d2b' : '#c4cfc4'} style={{ transition: '.4s' }} />{put[2] ? <path className="lb-pop" d="M160 42V8L198 20L160 32Z" fill="#e2b04a" stroke="#8a5d2b" strokeWidth="4" /> : <circle cx="160" cy="36" r="9" fill="#c4cfc4" />}{put[0] && <text x="160" y="198" textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff">الإسلام</text>}{put[1] && <text x="160" y="150" textAnchor="middle" fontSize="19" fontWeight="800" fill="#4a2f0d">الصلاة</text>}{put[2] && <text x="236" y="28" textAnchor="middle" fontSize="19" fontWeight="800" fill="#4a2f0d">الجهاد</text>}</svg></div>
      {i < 3 && <><p className="lb-set">{Q[i]}؟</p><div className="lb-c">{['الصلاة', 'الجهاد', 'الإسلام'].filter((x) => !Object.values(put).includes(x)).map((x) => <button key={x + (no === x)} type="button" className={'lb-b' + (no === x ? ' bad' : '')} onClick={() => { if (x === A[i]) { setPut({ ...put, [i]: x }); setNo('') } else { setNo(''); setTimeout(() => setNo(x), 10) } }}>{x}</button>)}</div></>}</> }
  return <><div className="lb-stage"><div className="lb-c">{TALK.map(([x, good], i) => held.includes(x) ? <span key={x} className="lb-b lb-pop" style={{ opacity: 0.45, textDecoration: 'line-through' }}>{x}</span> : <button key={x + (no === x)} type="button" className={'lb-b' + (no === x ? ' bad' : '')} style={{ marginTop: (i % 3) * 14 }} disabled={p.done} onClick={() => { if (good) { setNo(''); setTimeout(() => setNo(x), 10) } else setHeld([...held, x]) }}>{x}</button>)}</div></div><p className="lb-set">{no ? 'هذه كلمة طيبة، دعها تخرج.' : `أمسكت ${AR(held.length)} من ٣`}</p></>
}
/* ---------- ورشة الجمل ---------- */
const MO: [string, string, number, boolean][] = [['المعلمانِ', 'مخلصانِ', 2, false], ['المعلمونَ', 'مخلصونَ', 3, false], ['المعلماتُ', 'مخلصاتٌ', 3, true]]
const Man = ({ f, i }: { f: boolean; i: number }) => <svg className="lb-pop" viewBox="0 0 80 130" width="78" aria-hidden="true" style={{ animationDelay: `${i * 0.15}s` }}>{f ? <path d="M40 6C16 6 14 34 16 58H64C66 34 64 6 40 6Z" fill="#6c5a86" /> : <path d="M20 26C20 4 60 4 60 26V34H20Z" fill="#3a2a1c" />}<circle cx="40" cy="33" r="17" fill="#e8b98f" /><path d={f ? 'M40 50C18 52 12 90 10 124H70C68 90 62 52 40 50Z' : 'M16 124V72C16 56 26 52 40 52C54 52 64 56 64 72V124Z'} fill={f ? '#7e6b9b' : '#4b7550'} /><circle cx="34" cy="32" r="2" fill="#2b2938" /><circle cx="46" cy="32" r="2" fill="#2b2938" /><path d="M34 40Q40 45 46 40" stroke="#2b2938" strokeWidth="2" fill="none" /></svg>
export function Morph(p: LabProps) {
  const [a, , n, f] = MO[p.m], [x, setX] = useState(''), [no, setNo] = useState(0), right = MO[p.m][1]
  useEffect(() => { setX(''); setNo(0) }, [p.m]); useWin(x === right, p)
  return <><div className="lb-stage"><div className="lb-people" key={p.m}>{Array.from({ length: n }, (_, i) => <Man key={i} f={f} i={i} />)}</div><div className="lb-sent"><span>{a}</span><span key={x + no} className={x === right ? 'new' : x ? 'no' : ''}>{x || '...'}</span></div></div>
    <div className="lb-c">{['مخلصٌ', 'مخلصةٌ', 'مخلصانِ', 'مخلصونَ', 'مخلصاتٌ'].map((w) => <button key={w} type="button" className="lb-b" disabled={p.done || x === right} onClick={() => { setX(w); setNo(no + 1) }}>{w}</button>)}</div>
    {x && x !== right && <p className="lb-set">{`كم شخصًا ترى؟ ${n === 2 ? 'اثنان' : f ? 'جمع مؤنث' : 'جمع مذكر'}، و«${x}» لا تناسب.`}</p>}</>
}
/* ---------- حلبة الحركات ---------- */
const DU: { w: [string, string]; seat: string; a: [string, string]; b: [string, string]; why: string }[] = [
  { w: ['سُ', 'َال'], seat: 'ؤ', a: ['الفتحة', 'ـَ'], b: ['الضمة', 'ـُ'], why: 'الضمة أقوى من الفتحة.' }, { w: ['بِ', 'ْر'], seat: 'ئ', a: ['الكسرة', 'ـِ'], b: ['السكون', 'ـْ'], why: 'السكون أضعف الحركات.' }, { w: ['رَ', 'ْس'], seat: 'أ', a: ['السكون', 'ـْ'], b: ['الفتحة', 'ـَ'], why: 'السكون أضعف الحركات.' }]
const POW: Record<string, number> = { الكسرة: 4, الضمة: 3, الفتحة: 2, السكون: 1 }
export function Duel(p: LabProps) {
  const D = DU[p.m], best = POW[D.a[0]] > POW[D.b[0]] ? D.a[0] : D.b[0], [x, setX] = useState(''), [no, setNo] = useState(0), ok = x === best
  useEffect(() => { setX(''); setNo(0) }, [p.m]); useWin(ok, p, 1100)
  return <div className="lb-stage"><div className="lb-word" aria-live="polite">{ok ? <>{D.w[0]}<em className="lb-pop">{D.seat}</em>{D.w[1]}</> : <>{D.w[0]}ـ<span style={{ opacity: 0.35 }}>ء</span>ـ{D.w[1].replace(/^[\u064E-\u0652]/, '')}</>}</div>
    <div className="lb-fight">{[D.a, D.b].map(([n, s]) => <button key={n + no} type="button" className={'lb-f1' + (ok ? (n === best ? ' w' : ' l') : x === n ? ' lb-b bad' : '')} style={x === n && !ok ? { background: '#484454', color: '#fff' } : undefined} disabled={ok} onClick={() => { setX(n); setNo(no + 1) }}><i>{s}</i><b>{n}</b></button>)}</div>{x && !ok && <p className="lb-set">{D.why} جرّب الأخرى.</p>}</div>
}
/* ---------- الإعلان ---------- */
export function Ad(p: LabProps) {
  const [h, setH] = useState<string[]>([]), [no, setNo] = useState(''), P: Record<string, string> = { when: 'السبت، العاشرة صباحًا', where: 'ساحة المدرسة', title: 'مهرجان القراءة', who: 'لجنة مكتبة المدرسة', lie: 'أعظم مهرجان في تاريخ العالم كله!' }
  const need = [['when', 'where'], ['title', 'who'], ['lie']][p.m], has = (k: string) => (p.m === 0 ? h.includes(k) : p.m === 1 ? ['when', 'where'].includes(k) || h.includes(k) : k !== 'lie' || !h.includes('lie')), good = need.every((k) => h.includes(k))
  useWin(good, p); const crowd = p.m === 0 ? h.filter((k) => k !== 'x').length * 3 : p.m === 1 ? 6 + h.filter((k) => ['title', 'who'].includes(k)).length * 2 : h.includes('lie') ? 12 : 8
  const add = (k: string) => { if (need.includes(k)) { setH([...h, k]); setNo('') } else { setNo(''); setTimeout(() => setNo(k), 10) } }, opts: [string, string][] = p.m === 0 ? [['when', P.when], ['color', 'ورق أزرق'], ['where', P.where]] : [['who', P.who], ['num', 'عدد الكراسي ٤٠'], ['title', P.title]]
  const Row = ({ k, q, c }: { k: string; q: string; c?: string }) => has(k) ? <div className={'lb-pop ' + (c ?? '')}>{P[k]}</div> : <div className="q">{q}</div>
  return <><div className="lb-stage"><div className="lb-poster"><Row k="title" q="عن ماذا؟" c="t" />{p.m === 2 && (h.includes('lie') ? null : <button type="button" onClick={() => add('lie')}>{P.lie}</button>)}<div>{p.m === 2 ? <button type="button" className={no === 'inv' ? 'lb-b bad' : ''} onClick={() => add('inv')}>ندعوكم إلى يوم من القصص والمسابقات</button> : 'ندعوكم إلى يوم من القصص والمسابقات'}</div><Row k="when" q="متى؟" /><Row k="where" q="أين؟" /><Row k="who" q="من يدعونا؟" /></div>
    <svg viewBox="0 0 330 56" role="img" aria-label={`الحضور ${crowd}`}>{Array.from({ length: crowd }, (_, i) => <g key={i} className="lb-pop"><circle cx={17 + i * 26} cy="16" r="9" fill="#e8b98f" /><rect x={6 + i * 26} y="26" width="22" height="30" rx="9" fill={['#4b7550', '#484454', '#e2b04a'][i % 3]} /></g>)}</svg></div>
    {p.m < 2 && <div className="lb-c">{opts.filter(([k]) => !h.includes(k)).map(([k, t]) => <button key={k + (no === k)} type="button" className={'lb-b' + (no === k ? ' bad' : '')} disabled={p.done} onClick={() => add(k)}>{t}</button>)}</div>}{no && <p className="lb-set">{no === 'inv' ? 'هذه جملة صادقة تعرّف بالمهرجان.' : 'هذه المعلومة لا تهم القارئ الآن.'}</p>}</>
}
/* ---------- الإنجليزي ---------- */
export function TimeLine(p: LabProps) {
  const [x, setX] = useState(-1), [no, setNo] = useState(0), W = ['ancient', 'We use', 'will'], C = ['People in ancient Egypt used a pump.', 'We use mobile phones to take photos.', 'Some scientists say there will be no schools.'], ok = x === p.m, [a, b] = C[p.m].split(W[p.m])
  useEffect(() => { setX(-1) }, [p.m]); useWin(ok, p, 900)
  return <div dir="ltr" lang="en" style={{ display: 'grid', gap: 12 }}><div className="lb-stage"><p key={`${p.m}${no}`} className={'lb-card lb-pop'}>{a}<span style={{ background: ok || x >= 0 ? '#f6c453' : 'none', borderRadius: 6 }}>{W[p.m]}</span>{b}</p>
    <div className="lb-line">{['Past', 'Today', 'Future'].map((t, i) => <button key={t} type="button" disabled={ok} onClick={() => { setX(i); setNo(no + 1) }} style={ok && i !== p.m ? { opacity: 0.35 } : ok ? { transform: 'scale(1.05)' } : undefined}><svg viewBox="0 0 60 44" width="60" aria-hidden="true">{i === 0 ? <path d="M4 40L30 6L56 40Z" fill="#f6e3b8" /> : i === 1 ? <><rect x="20" y="4" width="20" height="36" rx="4" fill="#fff" /><circle cx="30" cy="35" r="2" fill="#4b7550" /></> : <><path d="M30 2C42 12 42 26 36 34H24C18 26 18 12 30 2Z" fill="#fff" /><path d="M26 36L30 44L34 36Z" fill="#f6c453" /></>}</svg><br />{t}</button>)}</div></div>
    {x >= 0 && !ok && <p className="lb-set" dir="rtl">انظر إلى الكلمة الملوّنة، وحاول مرة أخرى.</p>}</div>
}
const YEARS = [0, 1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 4000]
export function TimeMachine(p: LabProps) {
  const [i, setI] = useState(0), y = YEARS[i], ok = y === [10, 100, 4000][p.m], sky = i < 5 ? '#bfe3ee' : i < 8 ? '#e9d9b5' : '#f0c98a'
  useEffect(() => { setI(0) }, [p.m]); useWin(ok, p, 1100)
  return <div dir="ltr" lang="en" style={{ display: 'grid', gap: 12 }}><div className="lb-stage" style={{ background: sky, transition: 'background .6s', padding: 0 }}><svg viewBox="0 0 360 220" role="img" aria-label={`${y} years ago`}><circle cx={300 - i * 16} cy="46" r="22" fill="#f6c453" style={{ transition: '.5s' }} /><rect y="176" width="360" height="44" fill={i < 5 ? '#7fa77f' : '#d3a765'} />
    {i < 5 && <g className="lb-pop"><rect x="60" y="70" width="52" height="106" fill="#5b6b8c" /><rect x="122" y="46" width="60" height="130" fill="#7b8bab" /><rect x="194" y="92" width="50" height="84" fill="#5b6b8c" />{[0, 1, 2, 3].flatMap((r) => [0, 1].map((k) => <rect key={`${r}${k}`} x={134 + k * 22} y={58 + r * 26} width="12" height="14" fill="#f6e08a" />))}</g>}
    {i >= 5 && i < 9 && <g className="lb-pop"><path d="M70 176V110L110 78L150 110V176Z" fill="#b98a5a" /><path d="M60 114L110 72L160 114Z" fill="#7a4a2b" /><rect x="100" y="138" width="22" height="38" fill="#5a3820" /><rect x="200" y="150" width="70" height="16" fill="#6b4a2b" /><circle cx="214" cy="172" r="11" fill="none" stroke="#3a2a1c" strokeWidth="4" /><circle cx="256" cy="172" r="11" fill="none" stroke="#3a2a1c" strokeWidth="4" /></g>}
    {i >= 9 && <g className="lb-pop"><path d="M40 176L130 62L220 176Z" fill="#d9a352" /><path d="M130 62L220 176H150Z" fill="#b98337" /><path d="M190 176L250 100L312 176Z" fill="#e2b468" /><path d="M250 100L312 176H264Z" fill="#c08b42" /></g>}
    <text x="180" y="208" textAnchor="middle" fontSize="22" fontWeight="800" fill="#2b2938">{y ? `${y.toLocaleString('en')} ${y === 1 ? 'year' : 'years'} ago` : 'Today'}</text></svg></div>
    <label className="lb-r"><span><b>Today</b><b>Long ago</b></span><input type="range" min={0} max={YEARS.length - 1} value={i} disabled={p.done} aria-label="Years ago" aria-valuetext={`${y} years ago`} onChange={(e) => setI(+e.target.value)} /></label></div>
}
const RP: { who: string; w: [string, string?][] }[] = [{ who: 'Hani', w: [['I', 'he'], ['have', 'has'], ['a'], ['new'], ['computer.']] }, { who: 'Jana', w: [["I'm not", "she isn't"], ['good'], ['at'], ['science.']] }, { who: 'Omar', w: [['My', 'his'], ['phone'], ['works'], ['well.']] }]
export function Reporter(p: LabProps) {
  const R = RP[p.m], [ch, setCh] = useState<number[]>([]), [no, setNo] = useState(-1), all = R.w.map((x, i) => (x[1] ? i : -1)).filter((i) => i >= 0)
  useEffect(() => { setCh([]); setNo(-1) }, [p.m]); const ok = all.every((i) => ch.includes(i)) && ch.length > 0; useWin(ok, p, 800)
  return <div dir="ltr" lang="en" style={{ display: 'grid', gap: 12 }}><div className="lb-stage" style={{ gap: 12 }}><div style={{ display: 'flex', gap: 10, alignItems: 'end', width: '100%' }}><Man f={R.who === 'Jana'} i={0} /><p className="lb-card">{R.who}: "{R.w.map((x) => x[0]).join(' ')}"</p></div>
    <div className="lb-sent" style={{ fontSize: 23 }}><span style={{ background: '#e3ece3' }}>{R.who} says</span>{R.w.map((x, i) => ch.includes(i) ? <span key={i} className="new">{x[1]}</span> : <button key={`${i}${no === i}`} type="button" className={no === i ? 'no' : ''} disabled={ok} onClick={() => { if (x[1]) { setCh([...ch, i]); setNo(-1) } else { setNo(-1); setTimeout(() => setNo(i), 10) } }}>{x[0]}</button>)}</div></div>
    {no >= 0 && <p className="lb-set" dir="rtl">«<bdi>{R.w[no][0]}</bdi>» لا تتغير. ابحث عن الكلمة التي تدل على المتكلم.</p>}</div>
}
export function Poll(p: LabProps) {
  const [on, setOn] = useState<number[]>([]), n = on.length, N = ['Lina', 'Sami', 'Nour', 'Adam'], ok = n === [3, 1, 4][p.m], first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } setOn([]) }, [p.m]); useWin(ok, p, 900)
  const t = ['No-one says', 'One of us says', 'Some of us say', 'Most of us say', 'We all say'][n]
  return <div dir="ltr" lang="en" style={{ display: 'grid', gap: 12 }}><div className="lb-stage"><p className="lb-card">Will there be more computers?</p><div className="lb-people">{N.map((x, i) => <button key={x} type="button" className="lb-p" aria-pressed={on.includes(i)} aria-label={x} disabled={p.done} onClick={() => setOn(on.includes(i) ? on.filter((y) => y !== i) : [...on, i])}><svg viewBox="0 0 80 120"><rect className="arm" x="58" y="58" width="11" height="40" rx="5" fill="#e8b98f" style={{ transformOrigin: '63px 62px' }} /><circle cx="40" cy="30" r="17" fill="#e8b98f" /><path d="M22 28C20 6 60 6 58 28C48 18 32 18 22 28Z" fill={['#3a2a1c', '#6b4a2b', '#2b2938', '#8a5d2b'][i]} /><rect x="18" y="50" width="44" height="66" rx="16" fill={['#7e6b9b', '#4b7550', '#c07a4a', '#4d5a94'][i]} /></svg><b>{x}</b></button>)}</div></div><p className="lb-set" aria-live="polite">{t} yes.</p></div>
}
