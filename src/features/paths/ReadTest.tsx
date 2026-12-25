/** تجربة القراءة بالصوت (للإدارة): يقرأ النص فتتلوّن الكلمات، ويتوقف بعد الحد المسموح من الأخطاء، ثم تُراجع النتيجة باليد. لا يُحفظ شيء. */
import { useEffect, useRef, useState } from 'react'
import { Notice } from '../../components/ui'
import { num } from '../../lib/dates'
import { align, isErr, words } from './readAlign'
import type { Heard, Out } from './readAlign'
import { azureEar, azureToken, deviceEar, deviceOk, loadOwn, ownEar } from './readEar'
import type { Ear } from './readEar'

const AR = 'خرج سامر مع جده إلى الحقل في صباح بارد. حمل الجد سلة صغيرة، ومشى بين أشجار الزيتون على مهل. سأل سامر: لماذا تزرع شجرة لن تأكل من ثمرها إلا بعد سنوات طويلة؟ ابتسم الجد وقال: أكلنا مما زرعه من قبلنا، ونزرع ليأكل من يأتي بعدنا. حفر الولد حفرة عميقة، ووضع فيها غرسة خضراء، ثم سقاها بالماء. ومنذ ذلك اليوم صار يزورها كل أسبوع، ويشعر أنه يكبر معها.'
const EN = 'Last summer, Adam found an old radio in his uncle\'s garage. It was dusty, and one button was broken. He cleaned it carefully and watched some videos to learn how it worked. After three days, he replaced a small wire and turned it on. At first, there was only noise. Then a clear voice filled the room, and everyone started to smile. Adam learned that patience can bring quiet things back to life.'
const LIM = [3, 5, 7], mm = (s: number) => `${num(Math.floor(s / 60))}:${num(Math.floor(s % 60)).padStart(2, '٠')}`
type End = 'errs' | 'time' | 'done' | 'user'
export function ReadTest() {
  const [en, setEn] = useState(false), [own, setOwn] = useState<string | null>(null), [lim, setLim] = useState(5), [az, setAz] = useState<boolean | null>(null), [eng, setEng] = useState<'own' | 'device' | 'azure'>('own'), [dl, setDl] = useState<number | null>(null), [err, setErr] = useState('')
  const [ph, setPh] = useState<'idle' | 'wait' | 'on' | 'end'>('idle'), [out, setOut] = useState<Out[]>([]), [reach, setReach] = useState(0), [sec, setSec] = useState(0), [why, setWhy] = useState<End>('done'), [url, setUrl] = useState<string | null>(null), [fix, setFix] = useState<Record<number, boolean>>({})
  const ear = useRef<Ear | null>(null), got = useRef<{ out: Out[]; reach: number } | null>(null), last = useRef<(() => { out: Out[]; reach: number } | null) | null>(null), heard = useRef<Heard[]>([]), t0 = useRef(0), live = useRef(false), tail = useRef(0), at = useRef(0)
  useEffect(() => { azureToken().then((x) => { setAz(!!x.on) }).catch((e) => { setAz(false); setErr(e.message) }); return () => { live.current = false; ear.current?.stop() } }, [])
  const text = own ?? (en ? EN : AR), W = words(text), max = Math.max(40, Math.round(W.length / (en ? 1.1 : 1)))
  const finish = async (r: End) => { if (!live.current) return; live.current = false; clearTimeout(tail.current); setWhy(r); setSec(Math.min(max, (Date.now() - t0.current) / 1000)); setPh('wait'); const u = await ear.current?.stop() ?? null; ear.current = null; const a = last.current ? last.current() ?? got.current ?? { out: [], reach: 0 } : align(W, heard.current, true); setOut(a.out); setReach(a.reach); setUrl(u); setPh('end') }
  const start = async () => { setErr(''); setOut([]); setReach(0); setFix({}); setSec(0); heard.current = []; at.current = 0; got.current = null; last.current = null; if (url) URL.revokeObjectURL(url); setUrl(null); setPh('wait')
    try {
      const step = (o: Out[], n: number) => { if (!live.current) return; setOut(o); setReach(n); if (o.filter((x) => isErr(x.st)).length > lim) return finish('errs'); if (n === at.current) return; at.current = n; clearTimeout(tail.current); if (n >= W.length - 2) tail.current = window.setTimeout(() => finish('done'), n >= W.length ? 1800 : 4000) } // آخر كلمة قد تُقال بصوت خافت فلا تُسمع
      if (eng === 'own') { setDl(0); await loadOwn(setDl, en); setDl(null)
        const e = await ownEar({ ref: W, en, onOut: (o, n) => { got.current = { out: o, reach: n }; step(o, n) }, onFail: (m) => { setErr(m); finish('user') } }); ear.current = e; last.current = e.final
      } else ear.current = await (eng === 'azure' ? azureEar : deviceEar)({ text: W.join(' '), en, onFail: (m) => { setErr(m); if (heard.current.length) finish('user'); else { live.current = false; ear.current?.stop(); setPh('idle') } },
        onHeard: (l) => { heard.current = l; if (!live.current) return; const a = align(W, l, false); step(a.out, a.reach) } })
      t0.current = Date.now(); live.current = true; setPh('on')
    } catch (e) { setErr((e as Error).message); setDl(null); setPh('idle') } }
  useEffect(() => { if (ph !== 'on') return; const i = setInterval(() => { const s = (Date.now() - t0.current) / 1000; setSec(s); if (s >= max) finish('time') }, 250); return () => clearInterval(i) }) // يتجدد مع كل رسم ليرى آخر نص
  const bad = (k: number) => fix[k] ?? isErr(out[k]?.st ?? 'wait'), errs = W.filter((_, k) => k < reach && bad(k)).length, maybe = out.filter((o, k) => o.st === 'maybe' && fix[k] === undefined).length, right = reach - errs
  const mark = Math.round((right / W.length) * 20) / 2, over = errs > lim, list = W.map((w, k) => ({ w, k, o: out[k] })).filter((x) => x.k < reach && (bad(x.k) || (x.o?.st === 'maybe' && fix[x.k] === undefined)))
  const busy = ph === 'on' || ph === 'wait'
  return <div className="rt">
    {!busy && ph === 'idle' && <><div className="pd-k">{([[false, 'عربي'], [true, 'إنجليزي']] as const).map(([v, n]) => <button key={n} type="button" className="mg-pick mg-chip" aria-pressed={en === v} onClick={() => { setEn(v); setOwn(null); if (eng !== 'azure') setEng('own') }}>{n}</button>)}<button type="button" className="mg-pick mg-chip" aria-pressed={own !== null} onClick={() => setOwn(own === null ? text : null)}>نص من عندي</button></div>
      {own !== null && <textarea className="input" rows={5} maxLength={1500} dir="auto" value={own} onChange={(e) => setOwn(e.target.value)} aria-label="النص" />}
      <div className="pd-k"><span className="muted">الأخطاء المسموحة</span>{LIM.map((n) => <button key={n} type="button" className="mg-pick mg-chip" aria-pressed={lim === n} onClick={() => setLim(n)}>{num(n)}</button>)}</div>
      <div className="pd-k"><span className="muted">من يسمع؟</span><button type="button" className="mg-pick mg-chip" aria-pressed={eng === 'own'} onClick={() => setEng('own')}>{en ? 'المحرّك الإنجليزي' : 'المحرّك العربي'}، داخل جهازك</button>{en && <button type="button" className="mg-pick mg-chip" aria-pressed={eng === 'device'} onClick={() => setEng('device')}>تعرّف المتصفح</button>}<button type="button" className="mg-pick mg-chip" aria-pressed={eng === 'azure'} disabled={!az} onClick={() => setEng('azure')}>Azure{az === false ? ' (ينتظر المفتاح)' : ''}</button></div>
      {eng === 'device' && !deviceOk() && <Notice tone="warn">هذا المتصفح لا يتعرّف على الصوت. افتح الموقع من Safari على آيفون، أو من Chrome على الكمبيوتر.</Notice>}</>}
    {eng === 'own' && ph === 'idle' && <small className="muted">أول مرة ينزل المحرّك إلى جهازك (نحو {num(en ? 58 : 140)} ميغابايت)، فافتحه على واي فاي. بعدها يعمل مباشرة، وصوتك لا يخرج من الجهاز.</small>}
    {err && <Notice tone="warn">{err}</Notice>}
    {busy && <div className="rt-top" aria-live="polite"><b>{dl !== null ? `ينزل المحرّك: ${num(dl)}٪` : ph === 'wait' ? 'لحظة' : 'اقرأ الآن'}</b><span>{mm(Math.max(0, max - sec))}</span><span>الأخطاء {num(errs)} من {num(lim)}</span></div>}
    {ph === 'end' && <div className={'rt-end' + (over ? ' over' : '')}><b>{over ? (why === 'errs' ? `توقف التسجيل: أخطأت أكثر من ${num(lim)} أخطاء` : `الأخطاء أكثر من ${num(lim)}`) : why === 'time' ? 'انتهى الوقت' : reach >= W.length ? 'أنهيت النص' : 'انتهت القراءة'}</b>
      <dl><div><dt>العلامة المقترحة</dt><dd>{over ? 'يعيد القراءة' : `${num(mark)} من ${num(10)}`}</dd></div><div><dt>الأخطاء</dt><dd>{num(errs)}</dd></div><div><dt>الوقت</dt><dd>{mm(sec)}</dd></div><div><dt>قرأ</dt><dd>{num(reach)} من {num(W.length)} كلمة</dd></div></dl></div>}
    <p className="rt-t" dir={en && own === null ? 'ltr' : 'auto'} lang={en ? 'en' : 'ar'}>{W.map((w, k) => { const s = k >= reach && ph === 'end' ? 'wait' : fix[k] === undefined ? out[k]?.st ?? 'wait' : fix[k] ? 'sub' : 'ok', c = isErr(s) ? 'e' : s; return ph === 'end' && k < reach ? <button key={k} type="button" className={c} aria-label={`${w}: ${c === 'e' ? 'خطأ' : c === 'maybe' ? 'غير متأكد' : 'صحيح'}`} onClick={() => setFix({ ...fix, [k]: !bad(k) })}>{w}</button> : <span key={k} className={c + (ph === 'on' && k === reach ? ' at' : '')}>{w}</span> })}</p>
    {ph === 'end' && <><small className="muted">اضغط أي كلمة لتغيّر حكمها، كما ستفعل المعلمة. المنقّطة غير مؤكدة، ولا تُحسب خطأ.</small>
      {list.length > 0 && <ul className="rt-l">{list.map((x) => <li key={x.k}><b dir="auto">{x.w}</b><span>{x.o?.st === 'miss' ? 'لم تُقرأ' : x.o?.st === 'bad' ? 'لفظها غير صحيح' : x.o?.heard ? <>سمعتُ: <bdi>{x.o.heard}</bdi></> : 'خطأ'}{x.o?.st === 'maybe' && fix[x.k] === undefined ? ' (غير متأكد)' : ''}</span></li>)}</ul>}
      {maybe > 0 && <small className="muted">كلمات تحتاج إلى أذن المعلمة: {num(maybe)}</small>}
      {url ? <audio controls src={url} /> : <small className="muted">التسجيل غير متاح للاستماع على هذا الجهاز.</small>}</>}
    {ph === 'on' ? <button type="button" className="btn btn-primary gp-go" onClick={() => finish('user')}>انتهيت</button> : <button type="button" className="btn btn-primary gp-go" disabled={ph === 'wait' || W.length < 5 || (eng === 'device' && !deviceOk())} onClick={ph === 'end' ? () => setPh('idle') : start}>{ph === 'end' ? 'اختبار جديد' : ph === 'wait' ? 'لحظة' : 'ابدأ القراءة'}</button>}
  </div>
}
