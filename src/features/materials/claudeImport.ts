/* استيراد امتحان أو كويز أو ورقة عمل كتبها Claude:
   المعلم ينسخ البرومبت، يلصقه في Claude مع طلبه، ثم يلصق ردّ Claude هنا.
   نقرأ الرد، نفحص كل سؤال، نصلح ما يمكن إصلاحه، ونبلّغ بما حُذف. */

export const CLAUDE_PROMPT = `أنت معلم فلسطيني خبير في المرحلة الأساسية تعمل في «أكاديمية بنان الإبداعية».
سأطلب منك بعد هذه التعليمات امتحانًا أو كويزًا أو ورقة عمل. اكتب المحتوى بجودة معلم متمرس، ثم أعطني النتيجة النهائية بصيغة JSON فقط، بلا أي شرح قبلها أو بعدها، داخل كتلة كود واحدة.

قواعد الجودة:
- لغة فصحى سليمة مناسبة لعمر الطلاب (أو لغة المادة إن كانت إنجليزية).
- كل سؤال له إجابة صحيحة واحدة واضحة، وتحقق من كل جواب بنفسك.
- تنوّع في المستويات: تذكّر، فهم (علّل، قارن، استنتج)، وتطبيق في مواقف جديدة.
- لا تكرر الفكرة نفسها في سؤالين، ولا تنسخ جملة من النص وتحذف منها كلمة.
- خيارات الاختيار من متعدد: ٤ خيارات معقولة ومتقاربة الطول، واحد منها صحيح، ونوّع موقع الإجابة الصحيحة.
- في فهم المقروء: الأسئلة تغطي بداية النص ووسطه ونهايته، وفيها فكرة رئيسة وعبرة وسبب ونتيجة ومفردات في السياق.
- اكتب الأرقام كما تُكتب في كتب الطلاب.

الصيغة المطلوبة (التزم بها حرفيًا، والمفاتيح بالإنجليزية كما هي):
{
  "kind": "exam" أو "quiz" أو "worksheet",
  "title": "عنوان قصير",
  "duration": "٣٠ دقيقة",
  "passage": { "title": "عنوان النص", "text": "النص كاملًا، والفقرات مفصولة بـ \\n" },
  "sections": [
    {
      "type": "mcq",
      "title": "السؤال الأول: اختر الإجابة الصحيحة",
      "marks": 10,
      "items": [
        { "q": "نص السؤال", "options": ["أ", "ب", "ج", "د"], "answer": 0, "skill": "الاستنتاج" }
      ]
    }
  ]
}

أنواع الأقسام المسموحة وشكل كل سؤال:
- "mcq": { "q": "…", "options": ["٤ خيارات"], "answer": رقم الخيار الصحيح يبدأ من 0 }
- "tf": { "q": "عبارة", "answer": true أو false, "fix": "التصحيح إن كانت خاطئة" }
- "fill": { "q": "جملة فيها ________", "answer": "الكلمة الصحيحة", "options": ["٤ كلمات منها الصحيحة"] }
- "match": بدل items ضع "pairs": [ { "a": "…", "b": "ما يقابله" } ] من ٤ إلى ٦ أزواج
- "order": { "q": "رتّب الكلمات لتكوّن جملة", "items": ["كلمات الجملة بالترتيب الصحيح"] }
- "pick": { "q": "اضغط في النص على …", "answer": ["الكلمات الصحيحة كما وردت في النص حرفيًا"] } (فقط إذا وُجد passage)
- "short": { "q": "سؤال مفتوح", "answer": "الإجابة النموذجية" } (يصححه المعلم يدويًا، فقلّل منه)

ملاحظات:
- "passage" فقط إذا كان فيه نص قراءة، وإلا احذفه.
- "marks" عدد صحيح لكل قسم، ومجموعها يساوي العلامة الكلية المطلوبة.
- "skill" على كل سؤال: اسم المهارة بكلمتين أو ثلاث.
- إذا أرفقتُ صفحات من الكتاب فابنِ الأسئلة منها فقط، وانسخ نص القراءة منها كما هو كاملًا.

طلبي:
`

type Obj = Record<string, unknown>
const TYPES = ['mcq', 'tf', 'fill', 'match', 'order', 'pick', 'short']
const KINDS = ['exam', 'quiz', 'worksheet']
const AR = '٠١٢٣٤٥٦٧٨٩'
const toNum = (x: unknown) => typeof x === 'number' ? x : Number(String(x ?? '').replace(/[٠-٩]/g, (d) => String(AR.indexOf(d))).trim())
const str = (x: unknown) => (typeof x === 'string' ? x : x == null ? '' : String(x)).trim()
const normW = (w: string) => w.normalize('NFKC').replace(/[ً-ْٰـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]/gu, '')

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
  const kind = (KINDS.includes(str(r.kind)) ? str(r.kind) : 'quiz') as ImportResult['content']['kind']
  const ps0 = r.passage as Obj | undefined
  const passage = ps0 && typeof ps0 === 'object' && str(ps0.text).length > 20 ? { title: str(ps0.title), text: str(ps0.text) } : null
  const words = passage ? new Set(passage.text.split(/\s+/).map(normW).filter(Boolean)) : null
  const secsIn = Array.isArray(r.sections) ? (r.sections as Obj[]) : []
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
      } else if (type === 'short') {
        it.answer = str(it.answer)
      }
      items.push(it)
    })
    if (!items.length) { warnings.push(`حُذف «${name}»: لم يبقَ فيه أسئلة صالحة.`); return }
    sections.push({ ...s, type, title: name, items })
  })
  if (!sections.length) throw new Error('لم يبقَ أي سؤال صالح بعد الفحص. راجع رد Claude واطلب منه الالتزام بالصيغة.')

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
