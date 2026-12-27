/**
 * دليل الطالب: يفترض أنه لم يستعمل النظام من قبل.
 * Welcome: تجربة قصيرة يتعلّم فيها بالضغط لا بالقراءة. Act: شرح أول مرة لكل نوع واجب، وزر «كيف أحلّ هذا؟» فوقه دائمًا.
 */
import { useState } from 'react'
import type { ReactNode } from 'react'
import { SND, sb } from './core'

/** ما شرحناه له من قبل: على الجهاز، وفي حسابه حتى لا يتكرر على جهاز آخر */
let seen = new Set<string>(), uid = ''
export function loadSeen(user: { id: string; user_metadata?: Record<string, unknown> }) {
  uid = user.id
  let l: string[] = []; try { l = JSON.parse(localStorage.getItem('banan-guide-' + uid) ?? '[]') } catch { /* */ }
  const m = user.user_metadata?.guide
  seen = new Set([...l, ...(Array.isArray(m) ? m.map(String) : [])])
}
export const hasSeen = (k: string) => seen.has(k)
export function markSeen(k: string) {
  if (seen.has(k)) return
  seen.add(k)
  try { localStorage.setItem('banan-guide-' + uid, JSON.stringify([...seen])) } catch { /* */ }
  sb?.auth.updateUser({ data: { guide: [...seen] } }).catch(() => {})
}

/** نوع الواجب: كيف يُحل، ومتى ينتهي */
export type GKind = 'recall' | 'mix' | 'story' | 'book' | 'skills' | 'mental' | 'lesson' | 'learn' | 'round' | 'quiz' | 'aloud' | 'aloudEn' | 'talk' | 'write' | 'lit' | 'spelling' | 'rec' | 'sheet' | 'reading' | 'progw' | 'progd' | 'progg'
export const GUIDE: Record<GKind, { do: string; title: string; steps: string[] }> = {
  mix: { title: 'الخليط', do: 'أسئلة مخلوطة من كل ما تعلّمته اليوم.', steps: ['اقرأ السؤال، وفكّر أولًا: ماذا يطلب مني؟', 'السؤال لا يقول لك من أي درس هو. هذا دورك.', 'إذا أخطأت يظهر لك الشرح، ثم يأتيك سؤال آخر على الفكرة نفسها.'] },
  story: { title: 'أكتب بكلماتي', do: 'تكتب جملة بعد جملة، ثم ترسلها إلى معلمتك.', steps: ['في كل خطوة سؤال واحد. أجب عنه بجملة من عندك.', 'إذا لم تعرف كيف تبدأ، فاضغط «ابدأ لي». وإذا احترت فاضغط «أرني مثالًا».', 'في الآخر اقرأ كتابتك كاملة، ثم أرسلها.'] },
  recall: { title: 'تذكّر', do: 'أسئلة قصيرة من دروس أخذتها من قبل.', steps: ['أجب وحدك من ذاكرتك، دون أن ترجع إلى الدفتر.', 'إذا أخطأت يظهر لك الشرح، ويعود إليك السؤال في يوم آخر. الخطأ هنا عادي.', 'أكمل الأسئلة حتى آخرها.'] },
  mental: { title: 'الحساب الذهني', do: 'تحسب في رأسك وتكتب الجواب.', steps: ['يظهر لك سؤال حساب. احسبه في رأسك دون ورقة.', 'اكتب الجواب بالأرقام التي على الشاشة، ثم اضغط ✓. لكل سؤال وقت قصير.', 'إذا نجحت انتهى الواجب. وإن لم تنجح فأعد الجولة.'] },
  learn: { title: 'افهم الفكرة', do: 'تقرأ شرحًا قصيرًا.', steps: ['اقرأ البطاقة جيدًا. وإذا رأيت «اضغط لتعرف» فاضغط.', 'اضغط «التالي» لتنتقل إلى البطاقة التي بعدها.', 'في آخر بطاقة اضغط «فهمت، إلى التدريب».'] },
  lesson: { title: 'ورقة عمل', do: 'تقرأ شرحًا قصيرًا، ثم تجيب عن أسئلته.', steps: ['اقرأ بطاقات الشرح، واضغط «التالي» بعد كل بطاقة.', 'بعدها مباشرة تأتي أسئلة قصيرة. إذا أخطأت يظهر لك الشرح.', 'عندما تنتهي الأسئلة تنتهي ورقة العمل.'] },
  skills: { title: 'ورقة عمل', do: 'أسئلة قصيرة على ما شرحته معلمتك.', steps: ['اقرأ الشرح القصير، ثم أجب عن أسئلته، وهي تبدأ سهلة. ويمكنك أن تفتح المختبر لتجرّب بيدك.', 'إذا أخطأت يظهر لك أين الخطأ، ثم يأتيك سؤالان على الفكرة نفسها.', 'في الوسط يطلب منك أن تكتب أو ترسم في دفترك، فجهّز دفترك وقلمك. وعندما تنهي المهارة تظهر عليها علامة ✓.'] },
  round: { title: 'ورقة عمل', do: 'تجيب عن أسئلة قصيرة.', steps: ['اقرأ السؤال، ثم اختر الجواب.', 'إذا أخطأت يظهر لك الشرح. الخطأ عادي، فأنت تتدرّب.', 'أكمل الأسئلة حتى آخرها.'] },
  quiz: { title: 'كويز', do: 'تجيب وحدك عن أسئلة الدرس.', steps: ['أجب عن كل سؤال، ثم اضغط «التالي».', 'لك محاولة واحدة، فاقرأ السؤال مرتين.', 'في آخر سؤال اضغط «سلّم الكويز».'] },
  aloud: { title: 'اقرأ بصوتك', do: 'تقرأ النص وتسجّل صوتك.', steps: ['اجلس في مكان هادئ، واضغط «ابدأ التسجيل».', 'إذا سألك الجهاز عن الميكروفون فاضغط «سماح».', 'بعد القراءة اضغط «أنهيت القراءة»، ثم «أرسل إلى معلمتي».'] },
  aloudEn: { title: 'اقرأ بالإنجليزية', do: 'تستمع إلى النص، ثم تقرؤه وتسجّل صوتك.', steps: ['اضغط «استمع». وأي كلمة لا تعرفها اضغط عليها لتسمعها.', 'اقرأ النص وحدك مرة أو أكثر. لا وقت هنا.', 'اضغط «أنا جاهز للتسجيل»، ثم «ابدأ التسجيل». إذا سألك الجهاز عن الميكروفون فاضغط «سماح».', 'بعد القراءة اضغط «أنهيت القراءة»، ثم «أرسل إلى معلمتي».'] },
  talk: { title: 'محادثة الإنجليزية', do: 'تسمع الجهاز وتردّ عليه بصوتك.', steps: ['اجلس في مكان هادئ. وإذا سألك الجهاز عن الميكروفون فاضغط «سماح».', 'اسمع السؤال، ثم تكلّم بعد أن يظهر «تكلّم الآن». إذا سكتّ يفهم الجهاز أنك انتهيت.', 'إذا لم تعرف ماذا تقول فاضغط «ساعدني».', 'الكلمة البرتقالية لم يسمعها الجهاز واضحة. اسمعها، ثم قل الجملة مرة أخرى.', 'صوتك يبقى على جهازك. معلمتك ترى كلماتك مكتوبة فقط.'] },
  write: { title: 'التعبير', do: 'تتعلّم فكرة، ثم تكتب.', steps: ['اقرأ الشرح القصير، ثم حلّ التدريب.', 'اكتب جملك في المربعات. يمكنك أن تضغط «أرني مثالًا».', 'اضغط «أرسل إلى معلمتي». ستقرأ كتابتك وتردّ عليك.'] },
  lit: { title: 'لغتي المتقدّمة', do: 'تقرأ وتجيب.', steps: ['اختر التدريب المفتوح.', 'اقرأ النص، ثم أجب عن الأسئلة.', 'يمكنك أن ترجع إلى النص متى شئت.'] },
  spelling: { title: 'القراءة والإملاء', do: 'تسمع الكلمة وتكتبها.', steps: ['اضغط «استمع» لتسمع الكلمة. يمكنك إعادتها.', 'اكتبها بالحروف التي على الشاشة.', 'اضغط «تحقّق».'] },
  book: { title: 'على الدفتر', do: 'تكتب في دفترك، ثم تضغط «أنجزته».', steps: ['اقرأ المطلوب خطوة خطوة.', 'اكتبه في دفترك بخط واضح.', 'عندما تنتهي اضغط «أنجزته». ثم اعرض دفترك على مشرفك.'] },
  rec: { title: 'تسجيل صوتي', do: 'تسجّل صوتك وترسله.', steps: ['إن كان أمامك نص، فاضغط أي كلمة لتسمعها، وتدرّب حتى تجهز.', 'ابدأ، واقرأ بصوت واضح. إذا سألك الجهاز عن الميكروفون فاضغط «سماح».', 'عندما تنتهي، أرسل قراءتك إلى معلمتك.'] },
  progw: { title: 'الكتابة', do: 'تتعلّم كيف تكتب، على الشاشة وفي دفترك.', steps: ['اقرأ المطلوب في أعلى الشاشة. في كل شاشة مطلوب واحد.', 'إذا أخطأت فلا بأس. سترى الصحيح، ويعود إليك السؤال.', 'عندما ترى «في دفترك» اكتب بقلمك على الورق، ثم اضغط «كتبتها».'] },
  progd: { title: 'الإملاء', do: 'تسمع الكلمة وتكتبها.', steps: ['اضغط السمّاعة لتسمع، ثم اضغط الحروف لتكتب.', 'اضغط «تحقّق». إذا أخطأت سترى الصحيح وسببه، ويعود إليك السؤال.', 'عندما ترى «في دفترك» اكتب بقلمك على الورق، ثم اضغط «كتبتها».'] },
  progg: { title: 'القواعد', do: 'تجرّب، وتكتشف القاعدة، ثم تتدرّب.', steps: ['اضغط الأزرار وانظر ماذا يحدث للكلمة.', 'اقرأ القاعدة القصيرة، ثم أجب.', 'إذا أخطأت فلا بأس. سترى السبب، ويعود إليك السؤال.'] },
  reading: { title: 'القراءة', do: 'تسمع، وتركّب، وتقرأ بصوتك.', steps: ['اضغط ما تراه لتسمعه، ثم قُله بصوتك.', 'إذا أخطأت فلا بأس. ستسمع الصحيح، ويعود إليك السؤال.', 'عندما تقرأ بصوتك وسألك الجهاز عن الميكروفون فاضغط «سماح».'] },
  sheet: { title: 'أسئلة من معلمتك', do: 'تجيب عن الأسئلة ثم تسلّمها.', steps: ['أجب عن الأسئلة واحدًا بعد آخر.', 'يُحفظ حلك وحده، ويمكنك أن تخرج وتعود.', 'عندما تنتهي اضغط زر التسليم في الأسفل.'] },
}

function How({ k }: { k: GKind }) {
  return <ol className="gd-how">{GUIDE[k].steps.map((s, i) => <li key={s}><i>{(i + 1).toLocaleString('ar-EG')}</i><span>{s}</span></li>)}</ol>
}

/** يغلّف أي واجب: شرح قبل أول مرة، ثم زر الشرح أعلى الصفحة */
export function Act({ kind, onExit, children }: { kind: GKind; onExit: () => void; children: ReactNode }) {
  const [first, setFirst] = useState(!hasSeen(kind)), [help, setHelp] = useState(false)
  if (first) return (
    <div className="gd"><main className="gd-box">
      <p className="gd-k">أول مرة تحلّ هذا النوع</p>
      <h1>{GUIDE[kind].title}</h1>
      <How k={kind} />
      <button type="button" className="gd-go" onClick={() => { SND.tap(); markSeen(kind); setFirst(false) }}>فهمت، ابدأ</button>
      <button type="button" className="gd-low" onClick={onExit}>رجوع إلى واجباتي</button>
    </main></div>
  )
  return (
    <>
      <div className="gd-bar"><button type="button" aria-expanded={help} onClick={() => setHelp(!help)}>{help ? 'أخفِ الشرح' : 'كيف أحلّ هذا؟'}</button></div>
      {help && <div className="gd-inl"><How k={kind} /></div>}
      {children}
    </>
  )
}

/** التجربة الأولى: أربع خطوات يضغطها بنفسه، ولا يُحفظ منها شيء */
export function Welcome({ name, onDone }: { name: string; onDone: () => void }) {
  const [s, setS] = useState(0), [bad, setBad] = useState<number | null>(null), [ok, setOk] = useState(false)
  const next = () => { SND.tap(); setOk(false); setBad(null); setS(s + 1) }
  const end = () => { markSeen('welcome'); SND.win(); onDone() }
  const good = (t: string) => <><p className="gd-good">{t}</p><button type="button" className="gd-go" onClick={next}>التالي</button></>
  return (
    <div className="gd"><main className="gd-box" key={s}>
      {s > 0 && s < 5 && <div className="gd-dots" aria-label={`الخطوة ${s} من 4`}>{[1, 2, 3, 4].map((i) => <i key={i} className={i <= s ? 'on' : ''} />)}</div>}
      {s === 0 && <><h1>أهلًا {name}</h1><p>هنا تحلّ واجباتك كل يوم.</p><p>جرّب معنا مرة واحدة لتعرف كيف. هذه تجربة، ولا يُحسب عليك فيها شيء.</p>
        <button type="button" className="gd-go" onClick={next}>هيا نجرّب</button><button type="button" className="gd-low" onClick={end}>أعرف كيف أستعمله</button></>}
      {s === 1 && <><h1>هكذا تظهر مهامك</h1><p>تجد مهام اليوم مرتبة. والمطلوبة الآن في بطاقة كبيرة. اضغط «ابدأ».</p>
        <div className="dy-next"><small>الرياضيات</small><b>جمع الأعداد</b><button type="button" className="gd-hit" onClick={next}>ابدأ</button></div></>}
      {s === 2 && <><h1>اختر الجواب</h1><p className="gd-q">كم يساوي ٢ + ٣؟</p>
        <div className="gd-opts">{[4, 5, 6].map((n) => <button key={n} type="button" disabled={ok} className={ok && n === 5 ? 'ok' : bad === n ? 'no' : ''} onClick={() => { SND.tap(); if (n === 5) { setOk(true); setBad(null) } else setBad(n) }}>{n.toLocaleString('ar-EG')}</button>)}</div>
        {ok ? good('أحسنت، جواب صحيح.') : bad != null && <p className="gd-try">ليس هذا هو الجواب. لا بأس، اختر جوابًا آخر.</p>}</>}
      {s === 3 && <><h1>واجب على الدفتر</h1><p>بعض الواجبات تحلّها على دفترك. حلّها أولًا، ثم ارجع واضغط «أنجزته».</p>
        <div className="dy-next"><small>العلوم، على الدفتر</small><b>أسئلة صفحة ١٢</b>{!ok && <button type="button" className="gd-hit" onClick={() => { SND.tap(); setOk(true) }}>أنجزته</button>}</div>
        {ok && good('سُجّل أنك أنجزته.')}</>}
      {s === 4 && <><h1>إذا احترت</h1><p>في أعلى الصفحة زر «مساعدة». اضغطه الآن.</p>
        <div className="gd-top"><span>واجباتي</span><button type="button" className={ok ? '' : 'gd-hit'} onClick={() => { SND.tap(); setOk(true) }}>مساعدة</button></div>
        {ok && good('تجد فيه ما تفعله، وتكتب منه إن تعطّل شيء.')}</>}
      {s === 5 && <><h1>أنت جاهز</h1><p>ابدأ بالبطاقة الكبيرة. وعندما تنهيها تظهر عليها علامة ✓، وتأتي المهمة التالية وحدها.</p><button type="button" className="gd-go" onClick={end}>إلى واجباتي</button></>}
    </main></div>
  )
}
