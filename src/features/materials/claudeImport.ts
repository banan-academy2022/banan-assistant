/* استيراد امتحان أو كويز أو ورقة عمل كتبها Claude:
   المعلم ينسخ البرومبت، يلصقه في Claude مع طلبه، ثم يلصق ردّ Claude هنا.
   نقرأ الرد، نفحص كل سؤال، نصلح ما يمكن إصلاحه، ونبلّغ بما حُذف. */

export const CLAUDE_PROMPT = `أنت محوّل امتحانات لموقع «مُبتكِر بنان»: يحلّ الطالب على الآيباد، ويصحّح النظام تلقائيًا.
حوّل الامتحان (أو الكويز أو ورقة العمل) الموجود في هذه المحادثة — أو الملصق في الأسفل — إلى JSON بالصيغة التالية.
- لا تغيّر نص أي سؤال أو خيار أو نص قراءة، ولا تحذف أي سؤال، ولا تضف أسئلة من عندك.
- إذا لم يكن هناك امتحان بعد، أعدّه أولًا حسب طلبي المكتوب في آخر هذه التعليمات، ثم حوّله.
- إذا كانت الإجابات غير مكتوبة، حُلّ كل سؤال بنفسك بدقة وتأكّد من كل إجابة مرّتين.
- اكتب النتيجة كاملة داخل كتلة كود واحدة \`\`\`json، بلا أي كلام قبلها أو بعدها.

الشكل العام (المفاتيح بالإنجليزية حرفيًا):
{
  "kind": "exam" أو "quiz" أو "worksheet",
  "title": "العنوان كما هو",
  "subject": "المادة إن عُرفت",
  "duration": "المدة فقط إذا كانت مكتوبة في الامتحان، وإلا احذف المفتاح",
  "total": مجموع العلامات الكلي (رقم),
  "passages": [ { "title": "عنوان النص", "text": "النص كاملًا والفقرات مفصولة بـ \\n" } ],
  "sections": [
    { "type": "…", "title": "عنوان السؤال كما في الامتحان", "instructions": "التعليمات إن وجدت", "marks": علامة القسم, "items": [ … ] }
  ]
}
- "passages": فقط إذا وُجد نص قراءة أو قصيدة أو فقرة (واحد أو أكثر)، وإلا احذفه.
- رتّب الأقسام بترتيب الامتحان نفسه. كل سؤال رئيسي (السؤال الأول، الثاني…) = قسم واحد، وفروعه (أ، ب، ج أو ١، ٢، ٣) = عناصر في items داخله. لا تحوّل كل فرع إلى قسم مستقل.
- "title" للقسم = نص السؤال الرئيسي كما هو (مثل «أكمل الفراغات الآتية بما يناسبها»).
- إذا كان في السؤال الرئيسي أنواع مختلفة من الفروع، فقسّمه إلى أقسام متتالية بالعنوان نفسه، لكل قسم نوعه.

أنواع الأقسام وشكل كل عنصر:
1. "mcq" اختيار من متعدد: { "q": "…", "options": ["…","…","…","…"], "answer": رقم الخيار الصحيح يبدأ من 0 }
   - إذا كان المطلوب «اختر كل الإجابات الصحيحة»: "answer": [أرقام الخيارات الصحيحة كلها].
2. "tf" صح أو خطأ: { "q": "العبارة", "answer": true أو false, "fix": "التصحيح إن كانت خاطئة" }
3. "fill" أكمل الفراغ / أجب بكلمة: { "q": "جملة فيها ______", "answer": "الإجابة" }
   - إذا كان في الامتحان صندوق كلمات أو خيارات للفراغات، فضع كلمات الصندوق نفسها كما هي في "options" لكل فرع.
   - إذا لم يوجد صندوق كلمات، فلا تخترع خيارات من عندك: احذف "options" ليكتب الطالب الإجابة بنفسه.
   - "answer" كلمة أو كلمتان بالضبط كما في الكتاب، بدون شرح.
4. "num" جواب رقمي (حساب، مسائل، قياس): { "q": "…", "answer": "الرقم فقط بأرقام إنجليزية مثل 12 أو 3.5 أو 3/4", "unit": "الوحدة إن وجدت" }
5. "match" صِل: بدل items اكتب "pairs": [ { "a": "…", "b": "…" } ]
6. "order" رتّب: { "q": "رتّب …", "items": ["العناصر بالترتيب الصحيح"] }
7. "pick" اضغط على الكلمة في النص: { "q": "استخرج من النص …", "answer": ["الكلمة كما وردت في النص حرفيًا"] } (فقط مع وجود نص)
8. "dict" إملاء مسموع: { "answer": "الجملة أو الكلمة التي يسمعها الطالب ويكتبها" }
9. "short" سؤال مفتوح (علّل، اشرح، عبّر، اكتب فقرة، ارسم): { "q": "…", "answer": "إجابة نموذجية واضحة بعناصرها" }

قواعد مهمّة:
- استعمل الأنواع ١–٨ (تُصحَّح تلقائيًا) لكل سؤال ممكن، و"short" فقط للأسئلة المفتوحة الحقيقية.
- العلامات: "marks" على كل قسم. إذا اختلفت علامات فروع القسم الواحد، فضع "marks" على كل عنصر أيضًا. ومجموع كل شيء يساوي "total".
- الصور والرسومات والجداول: إذا كان الفرع يعتمد على صورة أو شكل، أضف للعنصر "image": "وصف دقيق لما في الصورة". إذا كانت الصورة واحدة للسؤال الرئيسي كله (مثل مخطط تُكتب عليه أسماء)، ضع "image" على القسم نفسه مرّة واحدة وليس على كل فرع. واكتب الجداول نصًّا داخل السؤال.
- لا تحذف أي سؤال لأن فيه صورة أو رسمة: حوّله إلى أقرب نوع (أكمل، صِل، اختيار) واربطه بالصورة.
- ضع "skill" على كل عنصر: اسم المهارة بكلمتين أو ثلاث (مثل «الاستنتاج»، «جمع الكسور»، «المفردات في السياق»).
- اكتب الامتحان بلغته الأصلية (عربي أو إنجليزي) ولا تترجم شيئًا.
- خيارات الاختيار من متعدد معقولة ومتقاربة، ولكل سؤال إجابة صحيحة واضحة.

طلبي (اتركه فارغًا إذا كان الامتحان جاهزًا):
`

type Obj = Record<string, unknown>
const TYPES = ['mcq', 'tf', 'fill', 'match', 'order', 'pick', 'short', 'dict', 'num']
const KINDS = ['exam', 'quiz', 'worksheet']
const AR = '٠١٢٣٤٥٦٧٨٩'
const toNum = (x: unknown) => typeof x === 'number' ? x : Number(String(x ?? '').replace(/[٠-٩]/g, (d) => String(AR.indexOf(d))).trim())
const str = (x: unknown) => (typeof x === 'string' ? x : x == null ? '' : String(x)).trim()
const normW = (w: string) => w.normalize('NFKC').replace(/[ً-ْٰـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]/gu, '')

/* Claude وChatGPT أحيانًا يغيّران أسماء المفاتيح؛ نوحّدها قبل الفحص */
const TYPE_ALIAS: Record<string, string> = {
  mcq: 'mcq', multiple_choice: 'mcq', multiplechoice: 'mcq', choice: 'mcq', choose: 'mcq', select: 'mcq', 'اختيار': 'mcq', 'اختيار من متعدد': 'mcq',
  tf: 'tf', true_false: 'tf', truefalse: 'tf', boolean: 'tf', 'صح وخطأ': 'tf', 'صح أو خطأ': 'tf',
  fill: 'fill', fill_blank: 'fill', fill_in_the_blank: 'fill', fill_in_blank: 'fill', blank: 'fill', complete: 'fill', 'أكمل': 'fill', 'أكمل الفراغ': 'fill',
  match: 'match', matching: 'match', pairs: 'match', 'صل': 'match', 'صِل': 'match', 'توصيل': 'match',
  order: 'order', ordering: 'order', sequence: 'order', sort: 'order', arrange: 'order', 'رتب': 'order', 'ترتيب': 'order',
  pick: 'pick', tap: 'pick', select_word: 'pick', highlight: 'pick',
  num: 'num', numeric: 'num', number: 'num', calculation: 'num', calc: 'num', 'رقمي': 'num', 'احسب': 'num',
  dict: 'dict', dictation: 'dict', 'إملاء': 'dict', 'املاء': 'dict',
  multi: 'mcq', multi_select: 'mcq', multiple_answers: 'mcq', checkbox: 'mcq',
  short: 'short', short_answer: 'short', open: 'short', essay: 'short', written: 'short', 'مفتوح': 'short', 'سؤال مفتوح': 'short',
}
const pickKey = (o: Obj, keys: string[]) => { for (const k of keys) if (o[k] !== undefined && o[k] !== null && o[k] !== '') return o[k]; return undefined }
const LETTERS = ['أ', 'ب', 'ج', 'د', 'هـ', 'و']
function normItem(it: Obj): Obj {
  const o: Obj = { ...it }
  o.q = pickKey(it, ['q', 'question', 'prompt', 'text', 'stem', 'statement', 'title', 'سؤال'])
  const opts = pickKey(it, ['options', 'choices', 'answers_list', 'خيارات'])
  if (opts !== undefined) o.options = Array.isArray(opts) ? opts : typeof opts === 'object' ? Object.values(opts as Obj) : opts
  let ans = pickKey(it, ['answer', 'correct', 'correct_answer', 'correctAnswer', 'answer_index', 'answerIndex', 'correct_index', 'key', 'الإجابة'])
  if (typeof ans === 'string' && Array.isArray(o.options)) {
    const t = ans.trim().replace(/[).\s]/g, '')
    const li = LETTERS.indexOf(t), ei = 'abcdef'.indexOf(t.toLowerCase())
    if (t.length <= 2 && (li >= 0 || ei >= 0)) ans = li >= 0 ? li : ei
  }
  o.answer = ans
  const seq = pickKey(it, ['items', 'words', 'steps', 'correct_order', 'order', 'sequence'])
  if (Array.isArray(seq)) o.items = seq
  return o
}
function normSection(s0: Obj): Obj {
  const t = String(pickKey(s0, ['type', 'kind', 'question_type', 'نوع']) ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_')
  const s: Obj = { ...s0, type: TYPE_ALIAS[t] ?? TYPE_ALIAS[t.replace(/_/g, ' ')] ?? t }
  s.title = pickKey(s0, ['title', 'name', 'heading', 'instructions', 'عنوان'])
  s.marks = pickKey(s0, ['marks', 'points', 'score', 'mark', 'grade', 'علامة'])
  const items = pickKey(s0, ['items', 'questions', 'list', 'أسئلة'])
  if (s.type === 'match') {
    const pr = pickKey(s0, ['pairs', 'matches', 'items', 'questions'])
    s.pairs = Array.isArray(pr) ? (pr as Obj[]).map((p) => ({ a: pickKey(p, ['a', 'left', 'term', 'word', 'question', 'q', 'from']), b: pickKey(p, ['b', 'right', 'definition', 'meaning', 'answer', 'to', 'match']) })) : []
  } else s.items = Array.isArray(items) ? (items as Obj[]).map(normItem) : []
  return s
}

export interface ImportResult { content: Obj & { kind: 'exam' | 'quiz' | 'worksheet'; title: string }; count: number; total: number; warnings: string[] }

/** يقرأ رد Claude ويعيد مادة صالحة، أو يرمي رسالة خطأ واضحة */
export function parseClaude(raw: string): ImportResult {
  const t = raw.replace(/```(?:json)?/gi, '').replace(/[“”]/g, '"')
  const a = t.indexOf('{'), b = t.lastIndexOf('}')
  if (a < 0 || b <= a) throw new Error('لم أجد المحتوى في النص الملصق. انسخ ردّ Claude كاملًا (الكتلة التي تبدأ بـ { وتنتهي بـ }).')
  let r: Obj
  try { r = JSON.parse(t.slice(a, b + 1).replace(/,\s*([}\]])/g, '$1')) } catch {
    throw new Error('النص الملصق ناقص أو فيه خلل في الصيغة. اطلب من Claude: «أعد كتابة الـ JSON كاملًا في كتلة كود واحدة» ثم انسخه من جديد.')
  }
  const warnings: string[] = []
  const kind = (KINDS.includes(str(r.kind)) ? str(r.kind) : /امتحان|اختبار/.test(str(r.title)) ? 'exam' : 'quiz') as ImportResult['content']['kind']
  // نص واحد أو أكثر: نجمعها بنص واحد بعناوينها
  const psList = ([] as unknown[]).concat(pickKey(r, ['passages', 'texts']) ?? [], pickKey(r, ['passage', 'reading', 'text', 'story', 'نص']) ?? [])
    .map((p) => (typeof p === 'string' ? { title: '', text: p } : p as Obj)).filter((p) => p && str(p.text).length > 20)
  const passage = psList.length === 0 ? null : psList.length === 1 ? { title: str(psList[0].title), text: str(psList[0].text) }
    : { title: psList.map((p) => str(p.title)).filter(Boolean).join(' · '), text: psList.map((p, i) => `${str(p.title) || `النص ${i + 1}`}\n${str(p.text)}`).join('\n\n') }
  const words = passage ? new Set(passage.text.split(/\s+/).map(normW).filter(Boolean)) : null
  // الأقسام: sections أو questions؛ وإن كانت الأسئلة مسطّحة كل منها بنوعه نجمعها في أقسام حسب النوع
  let secRaw = (pickKey(r, ['sections', 'parts', 'أقسام']) ?? []) as Obj[]
  if (!Array.isArray(secRaw) || !secRaw.length) {
    const flat = pickKey(r, ['questions', 'items']) as Obj[] | undefined
    if (Array.isArray(flat) && flat.length) {
      const looksSections = flat.every((x) => Array.isArray(x.items) || Array.isArray(x.questions) || Array.isArray(x.pairs))
      if (looksSections) secRaw = flat
      else {
        const groups = new Map<string, Obj[]>()
        for (const q of flat) { const t = String(q.type ?? 'mcq'); groups.set(t, [...(groups.get(t) ?? []), q]) }
        secRaw = [...groups].map(([type, items]) => ({ type, items }))
      }
    }
  }
  const secsIn = Array.isArray(secRaw) ? secRaw.map(normSection) : []
  if (!secsIn.length) throw new Error('لا توجد أسئلة في النص الملصق (القائمة "sections" فارغة أو غير موجودة).')

  const sections: Obj[] = []
  for (let si = 0; si < secsIn.length; si++) { let s = secsIn[si]
    let type = str(s.type)
    const name = str(s.title) || `القسم ${si + 1}`
    // صورة على مستوى السؤال الرئيسي ← لكل فروعه (بتظهر مرّة واحدة)
    if (str(s.img) && Array.isArray(s.items)) s = { ...s, items: (s.items as Obj[]).map((it) => (it && !it.img ? { ...it, img: s.img } : it)) }
    if (!TYPES.includes(type)) { // نوع غير معروف: نخمّنه من شكل الفروع بدل ما نحذفه
      const its = Array.isArray(s.items) ? s.items as Obj[] : []
      const guess = Array.isArray(s.pairs) ? 'match' : its.some((it) => Array.isArray(it.options)) ? 'mcq' : its.some((it) => typeof it.answer === 'boolean') ? 'tf' : its.some((it) => str(it.answer).length && str(it.answer).length <= 40) ? 'fill' : its.length ? 'short' : ''
      if (!guess) { warnings.push(`حُذف «${name}»: لم أفهم نوعه (${type || 'بلا نوع'}).`); continue }
      warnings.push(`«${name}»: نوعه (${type || 'بلا نوع'}) تحوّل إلى «${guess}» — راجعه.`)
      type = guess; s = { ...s, type }
    }
    if (type === 'match') {
      const pairs = (Array.isArray(s.pairs) ? s.pairs as Obj[] : []).map((p) => ({ a: str(p.a), b: str(p.b) })).filter((p) => p.a && p.b)
      if (pairs.length >= 2) { sections.push({ ...s, type, title: name, pairs, items: undefined }); continue }
      if (pairs.length === 1) { s = { ...s, type: 'fill', items: [{ q: `${pairs[0].a}: ______`, answer: pairs[0].b, img: s.img }] }; type = 'fill' }
      else { warnings.push(`حُذف «${name}»: المزاوجة فارغة.`); continue }
    }
    if (type === 'pick' && !words) { // بدون نص قراءة ← أكمل بالكتابة
      s = { ...s, type: 'fill', items: (Array.isArray(s.items) ? s.items as Obj[] : []).map((it) => ({ ...it, answer: Array.isArray(it.answer) ? str((it.answer as unknown[])[0]) : it.answer })) }; type = 'fill'
    }
    // الأسئلة اللي بتعتمد على صورة: الوصف بيصير جزء من السؤال، والمعلمة بتتنبّه
    const imgs = (Array.isArray(s.items) ? s.items as Obj[] : []).filter((it) => str(it.image))
    if (imgs.length) warnings.push(`«${name}» فيه ${imgs.length} سؤال يعتمد على صورة — كتبنا وصفها داخل السؤال؛ راجعه أو أضف الصورة.`)
    if (type === 'num') { // جواب رقمي ← أكمل الفراغ بدون خيارات (التصحيح بيوحّد الأرقام العربية والإنجليزية)
      s = { ...s, type: 'fill', items: (s.items as Obj[]).map((it) => ({ ...it, options: undefined, answer: str(it.answer).replace(/\s+/g, ''), q: str(it.q) + (str(it.unit) ? ` (${str(it.unit)})` : '') })) }
    }
    if (type === 'mcq') { // «اختر كل الإجابات الصحيحة» ← صح/خطأ لكل خيار
      const multi = (s.items as Obj[]).filter((it) => Array.isArray(it.answer) && (it.answer as unknown[]).length > 1)
      if (multi.length) {
        const tf: Obj[] = []
        for (const it of multi) {
          const right = (it.answer as unknown[]).map(toNum)
          ;(Array.isArray(it.options) ? it.options : []).forEach((o, oi) => tf.push({ q: `${str(it.q)} — «${str(o)}»`, answer: right.includes(oi), skill: it.skill }))
        }
        // توزيع العلامة: من علامات الفروع إن وُجدت، وإلا بالتناسب
        const all = s.items as Obj[], rest = all.filter((it) => !multi.includes(it))
        const mk = (xs: Obj[]) => xs.reduce((x, it) => x + (toNum(it.marks) || 0), 0)
        const secM = toNum(s.marks)
        const mMulti = mk(multi) || (secM > 0 ? (secM * multi.length) / all.length : undefined)
        const mRest = mk(rest) || (secM > 0 ? (secM * rest.length) / all.length : undefined)
        secsIn.splice(si + 1, 0, { ...s, type: 'tf', title: name, marks: mMulti, items: tf.map((x) => ({ ...x, marks: undefined })) })
        s = { ...s, marks: mRest, items: rest }
        warnings.push(`«${name}»: أسئلة «اختر كل الصحيح» تحوّلت إلى صح/خطأ لكل خيار.`)
        if (!(s.items as Obj[]).length) continue
      }
    }
    const t2 = str(s.type)
    const items: Obj[] = []
    ;(Array.isArray(s.items) ? s.items as Obj[] : []).forEach((it0, ii) => {
      const it: Obj = { ...it0, q: str(it0.q) }
      const bad = (why: string) => warnings.push(`حُذف السؤال ${ii + 1} من «${name}»: ${why}.`)
      if (str(it.image)) it.q = `${it.q}\n🖼 [${str(it.image)}]`
      if (!it.q && t2 !== 'order' && t2 !== 'dict') return bad('بلا نص')
      if (t2 === 'mcq') {
        const opts = (Array.isArray(it.options) ? it.options : []).map(str).filter(Boolean)
        let ans = toNum(it.answer)
        if (!Number.isInteger(ans) || !opts[ans]) { const i = opts.findIndex((o) => o === str(it.answer)); ans = i }
        if (opts.length < 2) return bad('خياراته أقل من اثنين')
        if (ans < 0) return bad('الإجابة الصحيحة غير محددة')
        it.options = opts; it.answer = ans
      } else if (t2 === 'tf') {
        const v = it.answer
        const ans = v === true || /^(true|صح|صحيح|صحيحة|✓)$/i.test(str(v)) ? true : v === false || /^(false|خطأ|خاطئ|خاطئة|✗)$/i.test(str(v)) ? false : null
        if (ans == null) return bad('لم يُحدَّد صح أم خطأ')
        it.answer = ans
      } else if (t2 === 'fill') {
        const ans = str(it.answer)
        if (!ans) return bad('بلا إجابة')
        if (Array.isArray(it.options)) {
          const opts = (it.options as unknown[]).map(str).filter(Boolean)
          if (!opts.some((o) => normW(o) === normW(ans))) opts.splice(Math.floor(Math.random() * (opts.length + 1)), 0, ans)
          it.options = opts.slice(0, 5)
        }
        it.answer = ans
      } else if (t2 === 'order') {
        const w = (Array.isArray(it.items) ? it.items : []).map(str).filter(Boolean)
        if (w.length < 3) return bad('يحتاج ٣ كلمات على الأقل')
        it.items = w
        if (!it.q) it.q = 'رتّب الكلمات لتكوّن جملة مفيدة'
      } else if (t2 === 'pick') {
        const ans = (Array.isArray(it.answer) ? it.answer : [it.answer]).map(str).filter((x) => x && words!.has(normW(x)))
        if (!ans.length) return bad('الكلمة المطلوبة غير موجودة في النص')
        it.answer = ans
      } else if (t2 === 'dict') {
        it.answer = str(it.answer); if (!it.answer) return bad('بلا جملة إملاء'); it.say = str(it.say) || it.answer
      } else if (t2 === 'short') { // قد تأتي الإجابة كائنًا (كلمات مفتاحية…): نحوّلها نصًّا مقروءًا للمعلم
        const flat = (x: unknown): string[] => Array.isArray(x) ? x.flatMap(flat) : x && typeof x === 'object' ? Object.values(x as Obj).flatMap(flat) : x == null ? [] : [String(x)]
        it.answer = typeof it.answer === 'string' ? it.answer.trim() : flat(it.answer).join('، ')
      }
      items.push(it)
    })
    if (!items.length) { warnings.push(`حُذف «${name}»: لم يبقَ فيه أسئلة صالحة.`); continue }
    // علامات مختلفة للفروع بنفس القسم ← نقسمه لأقسام متتالية (كل قسم علاماته متساوية)
    const im = items.map((it) => toNum(it.marks))
    if (im.every((m) => Number.isFinite(m) && m > 0) && new Set(im).size > 1) {
      let i = 0
      while (i < items.length) {
        let j = i; while (j < items.length && im[j] === im[i]) j++
        sections.push({ ...s, type: t2, title: name, items: items.slice(i, j), marks: im[i] * (j - i) }); i = j
      }
      continue
    }
    sections.push({ ...s, type: t2, title: name, items })
  }
  if (!sections.length) throw new Error('لم يبقَ أي سؤال صالح بعد الفحص. السبب: ' + (warnings.slice(0, 3).join(' ') || 'غير معروف') + ' اطلب من Claude: «أعد كتابة الـ JSON بالصيغة نفسها تمامًا كما في التعليمات».')

  // العلامات: نحافظ على ما كتبه Claude ونصلح الأقسام التي بلا علامة
  const size = (s: Obj) => ((s.items as unknown[] | undefined)?.length ?? 0) + ((s.pairs as unknown[] | undefined)?.length ?? 0)
  sections.forEach((s) => { const m = Math.round(toNum(s.marks)); s.marks = Number.isFinite(m) && m > 0 ? m : size(s) })
  const total = sections.reduce((x, s) => x + (s.marks as number), 0)
  const count = sections.reduce((x, s) => x + size(s), 0)
  const declared = toNum(r.total)
  if (Number.isFinite(declared) && declared > 0 && Math.abs(declared - total) > 0.01) warnings.push(`المجموع المكتوب ${declared}، لكن مجموع الأقسام ${total} — تأكّد من عدم وجود سؤال ناقص.`)
  const nShort = sections.filter((s) => s.type === 'short').reduce((x, s) => x + ((s.items as unknown[])?.length ?? 0), 0)
  if (nShort) warnings.push(`في ${nShort} سؤال مفتوح: يصحّحه الذكاء الاصطناعي حسب الإجابة النموذجية، وأنتِ تراجعين العلامة وتعدّلينها إذا لزم.`)

  const content = {
    kind, title: str(r.title).slice(0, 200) || 'مادة من Claude', ...(str(r.duration) ? { duration: str(r.duration) } : {}),
    ...(passage ? { passage, format: 'reading' } : {}), sections, source: 'claude',
  } as ImportResult['content']
  return { content, count, total, warnings }
}
