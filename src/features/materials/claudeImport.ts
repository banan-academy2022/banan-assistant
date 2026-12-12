/* استيراد امتحان أو كويز أو ورقة عمل كتبها Claude:
   المعلم ينسخ البرومبت، يلصقه في Claude مع طلبه، ثم يلصق ردّ Claude هنا.
   نقرأ الرد، نفحص كل سؤال، نصلح ما يمكن إصلاحه، ونبلّغ بما حُذف. */

export const CLAUDE_PROMPT = `حوّل الامتحان (أو الكويز أو ورقة العمل) الذي عملناه في هذه المحادثة إلى صيغة JSON لموقع «مُبتكِر بنان»، دون أن تغيّر الأسئلة أو النص أو الإجابات.
اكتب النتيجة كاملة داخل كتلة كود واحدة، بلا أي كلام قبلها أو بعدها.
تحقق من كل إجابة صحيحة قبل الكتابة. وإذا لم نعمل امتحانًا بعد، فاعمله أولًا حسب طلبي المكتوب تحت هذه التعليمات، ثم حوّله.

الصيغة (المفاتيح بالإنجليزية كما هي حرفيًا):
{
  "kind": "exam" أو "quiz" أو "worksheet",
  "title": "عنوان الامتحان",
  "duration": "٤٥ دقيقة",
  "passage": { "title": "عنوان النص", "text": "نص القراءة كاملًا، والفقرات مفصولة بـ \\n" },
  "sections": [
    { "type": "mcq", "title": "السؤال الأول: اختر الإجابة الصحيحة", "marks": 10, "items": [ … ] }
  ]
}

أنواع الأسئلة وشكل كل فرع:
- "mcq" اختيار من متعدد: { "q": "السؤال", "options": ["أ","ب","ج","د"], "answer": رقم الخيار الصحيح يبدأ من 0 }
- "tf" صح أو خطأ: { "q": "العبارة", "answer": true أو false, "fix": "التصحيح إن كانت خاطئة" }
- "fill" أكمل الفراغ: { "q": "جملة فيها ________", "answer": "الكلمة الصحيحة", "options": ["٤ كلمات منها الصحيحة"] }
- "match" صِل: بدل items اكتب "pairs": [ { "a": "الكلمة", "b": "ما يقابلها" } ] من ٤ إلى ٦ أزواج
- "order" رتّب: { "q": "رتّب …", "items": ["العناصر بالترتيب الصحيح"] }
- "pick" اضغط على الكلمة في النص: { "q": "اضغط في النص على …", "answer": ["الكلمة كما وردت في النص حرفيًا"] } (فقط مع وجود passage)
- "short" سؤال مفتوح: { "q": "السؤال", "answer": "الإجابة النموذجية" } (يصححه المعلم يدويًا)

قواعد:
- "passage" فقط إذا كان في الامتحان نص قراءة، وإلا احذفه.
- "marks" عدد صحيح لكل قسم، ومجموع العلامات يساوي العلامة الكلية.
- ضع "skill" على كل فرع: اسم المهارة بكلمتين أو ثلاث، مثل «الاستنتاج» أو «المفردات في السياق».
- كل سؤال له إجابة صحيحة واحدة واضحة، وخيارات الاختيار من متعدد معقولة ومتقاربة.

طلبي (اتركه فارغًا إذا كان الامتحان جاهزًا في المحادثة):
`

type Obj = Record<string, unknown>
const TYPES = ['mcq', 'tf', 'fill', 'match', 'order', 'pick', 'short']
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
  const psRaw = pickKey(r, ['passage', 'reading', 'text', 'story', 'نص'])
  const ps0 = (typeof psRaw === 'string' ? { title: '', text: psRaw } : psRaw) as Obj | undefined
  const passage = ps0 && typeof ps0 === 'object' && str(ps0.text).length > 20 ? { title: str(ps0.title), text: str(ps0.text) } : null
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
  secsIn.forEach((s, si) => {
    const type = str(s.type)
    const name = str(s.title) || `القسم ${si + 1}`
    if (!TYPES.includes(type)) { warnings.push(`حُذف «${name}»: نوعه غير معروف (${type || 'بلا نوع'}).`); return }
    if (type === 'match') {
      const pairs = (Array.isArray(s.pairs) ? s.pairs as Obj[] : []).map((p) => ({ a: str(p.a), b: str(p.b) })).filter((p) => p.a && p.b)
      if (pairs.length < 2) { warnings.push(`حُذف «${name}»: المزاوجة تحتاج زوجين على الأقل.`); return }
      sections.push({ ...s, type, title: name, pairs, items: undefined }); return
    }
    if (type === 'pick' && !words) { warnings.push(`حُذف «${name}»: أسئلة «اضغط على الكلمة» تحتاج نص قراءة.`); return }
    const items: Obj[] = []
    ;(Array.isArray(s.items) ? s.items as Obj[] : []).forEach((it0, ii) => {
      const it: Obj = { ...it0, q: str(it0.q) }
      const bad = (why: string) => warnings.push(`حُذف السؤال ${ii + 1} من «${name}»: ${why}.`)
      if (!it.q && type !== 'order') return bad('بلا نص')
      if (type === 'mcq') {
        const opts = (Array.isArray(it.options) ? it.options : []).map(str).filter(Boolean)
        let ans = toNum(it.answer)
        if (!Number.isInteger(ans) || !opts[ans]) { const i = opts.findIndex((o) => o === str(it.answer)); ans = i }
        if (opts.length < 2) return bad('خياراته أقل من اثنين')
        if (ans < 0) return bad('الإجابة الصحيحة غير محددة')
        it.options = opts; it.answer = ans
      } else if (type === 'tf') {
        const v = it.answer
        const ans = v === true || /^(true|صح|صحيح|صحيحة|✓)$/i.test(str(v)) ? true : v === false || /^(false|خطأ|خاطئ|خاطئة|✗)$/i.test(str(v)) ? false : null
        if (ans == null) return bad('لم يُحدَّد صح أم خطأ')
        it.answer = ans
      } else if (type === 'fill') {
        const ans = str(it.answer)
        if (!ans) return bad('بلا إجابة')
        if (Array.isArray(it.options)) {
          const opts = (it.options as unknown[]).map(str).filter(Boolean)
          if (!opts.some((o) => normW(o) === normW(ans))) opts.splice(Math.floor(Math.random() * (opts.length + 1)), 0, ans)
          it.options = opts.slice(0, 5)
        }
        it.answer = ans
      } else if (type === 'order') {
        const w = (Array.isArray(it.items) ? it.items : []).map(str).filter(Boolean)
        if (w.length < 3) return bad('يحتاج ٣ كلمات على الأقل')
        it.items = w
        if (!it.q) it.q = 'رتّب الكلمات لتكوّن جملة مفيدة'
      } else if (type === 'pick') {
        const ans = (Array.isArray(it.answer) ? it.answer : [it.answer]).map(str).filter((x) => x && words!.has(normW(x)))
        if (!ans.length) return bad('الكلمة المطلوبة غير موجودة في النص')
        it.answer = ans
      } else if (type === 'short') { // قد تأتي الإجابة كائنًا (كلمات مفتاحية…): نحوّلها نصًّا مقروءًا للمعلم
        const flat = (x: unknown): string[] => Array.isArray(x) ? x.flatMap(flat) : x && typeof x === 'object' ? Object.values(x as Obj).flatMap(flat) : x == null ? [] : [String(x)]
        it.answer = typeof it.answer === 'string' ? it.answer.trim() : flat(it.answer).join('، ')
      }
      items.push(it)
    })
    if (!items.length) { warnings.push(`حُذف «${name}»: لم يبقَ فيه أسئلة صالحة.`); return }
    sections.push({ ...s, type, title: name, items })
  })
  if (!sections.length) throw new Error('لم يبقَ أي سؤال صالح بعد الفحص. السبب: ' + (warnings.slice(0, 3).join(' ') || 'غير معروف') + ' اطلب من Claude: «أعد كتابة الـ JSON بالصيغة نفسها تمامًا كما في البرومبت».')

  // العلامات: نحافظ على ما كتبه Claude ونصلح الأقسام التي بلا علامة
  const size = (s: Obj) => ((s.items as unknown[] | undefined)?.length ?? 0) + ((s.pairs as unknown[] | undefined)?.length ?? 0)
  sections.forEach((s) => { const m = Math.round(toNum(s.marks)); s.marks = Number.isFinite(m) && m > 0 ? m : size(s) })
  const total = sections.reduce((x, s) => x + (s.marks as number), 0)
  const count = sections.reduce((x, s) => x + size(s), 0)
  if (sections.some((s) => s.type === 'short')) warnings.push('في أسئلة مفتوحة: هذه تحتاج تصحيحك اليدوي بعد التسليم.')

  const content = {
    kind, title: str(r.title).slice(0, 200) || 'مادة من Claude', ...(str(r.duration) ? { duration: str(r.duration) } : {}),
    ...(passage ? { passage, format: 'reading' } : {}), sections, source: 'claude',
  } as ImportResult['content']
  return { content, count, total, warnings }
}
