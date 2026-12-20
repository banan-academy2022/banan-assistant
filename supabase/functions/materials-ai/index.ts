// مولّد المواد — أكاديمية بنان الإبداعية
// يستقبل طلب المعلمة، يقتطع صفحات الدرس من كتاب الصف، ويطلب من Gemini بناء المادة بصيغة JSON.
// كل قراءة وكتابة تتم بصلاحيات المستخدم نفسه (RLS)، ولا يُستخدم مفتاح الخدمة.
// المتغيّرات السرّية: GEMINI_API_KEY (إلزامي)، GEMINI_MODEL (اختياري).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { PDFDocument } from 'npm:pdf-lib@1.17.1'
import { decodeBase64, encodeBase64 } from 'jsr:@std/encoding@1/base64'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const MAX_PAGES = 60
const KINDS = ['aid', 'game', 'worksheet', 'exam', 'quiz', 'print']
const LEVELS: Record<string, string> = {
  easy: 'Level: SIMPLIFIED (مبسّط) for weaker students — very short clear sentences, direct recall questions, mostly mcq/tf/fill, few open questions, generous hints.',
  normal: 'Level: normal, suited to the grade.',
  hard: 'Level: ADVANCED (متقدّم) — include understanding, application and reasoning questions, while staying within the pages.',
}

class UserError extends Error {}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const T0 = Date.now() // حد الدالة ١٥٠ ثانية؛ نُنهي قبله برسالة واضحة
  try {
    // التوليد الليلي لبنك الأسئلة: يُستدعى من مجدول قاعدة البيانات بمفتاح داخلي، لا من مستخدم
    const hk = req.headers.get('x-bank-key')
    if (hk && hk.length >= 32 && hk === (await svc().from('bank_state').select('key').eq('id', 1).single()).data?.key) {
      FEATURE = 'bank'
      return json(await bankTick(svc(), T0))
    }
    const auth = req.headers.get('Authorization')
    if (!auth) throw new UserError('يلزم تسجيل الدخول.')
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } },
    })
    const { data: u } = await db.auth.getUser()
    if (!u?.user) throw new UserError('انتهت الجلسة، سجّل الدخول من جديد.')
    // الصفحات تصل ملفًا خامًا (multipart) لا نصًا base64 داخل JSON: أخف على الخادم وأسرع، وتسمح بعدد صفحات أكبر
    let body: Record<string, unknown>
    if ((req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) {
      const fd = await req.formData()
      body = JSON.parse(String(fd.get('params') ?? '{}'))
      const f = fd.get('pdf')
      if (f && typeof f !== 'string') body.pdfFile = f
    } else body = await req.json()
    body.deadline = T0 + 140_000
    FEATURE = String(body.action ?? '') + (body.kind ? ':' + String(body.kind) : '')
    if (body.action === 'lessons') return json(await extractLessons(db, Number(body.textbookId), body))
    if (body.action === 'models') return json(await pickModels()) // للتشخيص
    if (body.action === 'skills') return json(await suggestSkills(db, body))
    if (body.action === 'core') return json(await generateCore(db, body))
    if (body.action === 'generate') return json(await generate(db, body))
    if (body.action === 'revise') return json(await revise(db, Number(body.materialId), String(body.request ?? ''), body))
    throw new UserError('طلب غير معروف.')
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'حدث خطأ غير متوقع، أعد المحاولة.'
    if (!(e instanceof UserError)) console.error(e)
    return json({ error: msg }, 400)
  }
})

// ---------- أدوات ----------
type DB = ReturnType<typeof createClient>
const svc = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
let FEATURE = ''
/** سجلّ استهلاك الذكاء الاصطناعي (للعدّاد في الإعدادات). لا يحوي أي محتوى ولا بيانات طلاب */
async function logUsage(model: string, status: number) {
  try { await svc().from('ai_usage').insert({ fn: 'materials-ai', feature: FEATURE.slice(0, 40), model, status }) } catch { /* العدّاد اختياري */ }
}
/** نماذج ردّت «غير موجود/ملغى»: لا نجرّبها مجددًا حتى تُعاد تهيئة الدالة */
const DEAD = new Set<string>()

async function getBook(db: DB, id: number) {
  const { data, error } = await db.from('textbooks').select('*').eq('id', id).single()
  if (error || !data) throw new UserError('الكتاب غير متاح لحسابك.')
  return data
}

async function loadPdf(db: DB, path: string) {
  const { data, error } = await db.storage.from('textbooks').download(path)
  if (error || !data) throw new UserError('تعذّر فتح ملف الكتاب.')
  return await PDFDocument.load(await data.arrayBuffer(), { ignoreEncryption: true })
}

async function slice(src: PDFDocument, from: number, to: number) {
  const n = src.getPageCount()
  const a = Math.max(1, Math.min(n, from)), b = Math.max(a, Math.min(n, to, a + MAX_PAGES - 1))
  const out = await PDFDocument.create()
  const pages = await out.copyPages(src, Array.from({ length: b - a + 1 }, (_, i) => a - 1 + i))
  pages.forEach((p) => out.addPage(p))
  return { b64: encodeBase64(await out.save()), from: a, to: b }
}

/* اختيار النماذج: نسأل Google عن النماذج المتاحة لهذا المفتاح (مرة كل ٦ ساعات) بدل أسماء ثابتة قد تُلغى.
   الترتيب: المحدد في الإعدادات ← أحدث Flash ← Flash الأحدث ← أحدث Flash-Lite. لكل نموذج حصة مجانية مستقلة. */
let modelCache: { at: number; list: string[]; pro?: string[] } | null = null
const ver = (n: string) => (n.match(/gemini-([\d.]+)/)?.[1] ?? '0').split('.').map(Number)
const newer = (a: string, b: string) => { const x = ver(a), y = ver(b); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (y[i] ?? 0) - (x[i] ?? 0); return 0 }
async function pickModels(): Promise<string[]> {
  const key = Deno.env.get('GEMINI_API_KEY') ?? ''
  if (modelCache && Date.now() - modelCache.at < 6 * 3600_000) return modelCache.list
  const pref = Deno.env.get('GEMINI_MODEL')
  let list = [pref, 'gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest', 'gemini-3.5-flash-lite']
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=300', { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(6000) })
    const j = await res.json()
    const names: string[] = (j.models ?? []).filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m: { name: string }) => m.name.replace(/^models\//, ''))
    if (names.length) {
      const flash = names.filter((n) => /^gemini-[\d.]+-flash$/.test(n)).sort(newer)
      const lite = names.filter((n) => /^gemini-[\d.]+-flash-lite$/.test(n)).sort(newer)
      const has = (n: string) => names.includes(n) ? n : undefined
      list = [pref && has(pref), flash[0], has('gemini-flash-latest'), flash[1], lite[0], has('gemini-flash-lite-latest'), lite[1]] as string[]
    }
  } catch (e) { console.error('models list', String(e)) }
  const out = [...new Set(list.filter(Boolean) as string[])].slice(0, 6)
  modelCache = { at: Date.now(), list: out, pro: proCache }
  return out
}
/* نماذج Pro (أدق في الفهم والقراءة والأسئلة العميقة) — تُجرَّب أولًا للقراءة والامتحانات، ثم Flash احتياطًا */
let proCache: string[] = []
async function pickPro(): Promise<string[]> {
  if (modelCache?.pro?.length) return modelCache.pro.filter((m) => !DEAD.has(m))
  const key = Deno.env.get('GEMINI_API_KEY') ?? ''
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=300', { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(6000) })
    const j = await res.json()
    const names: string[] = (j.models ?? []).filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes('generateContent')).map((m: { name: string }) => m.name.replace(/^models\//, ''))
    const pro = names.filter((n) => /^gemini-[\d.]+-pro$/.test(n)).sort(newer)
    proCache = [...new Set([...pro.filter((m) => !DEAD.has(m)).slice(0, 1), names.includes('gemini-pro-latest') ? 'gemini-pro-latest' : undefined].filter(Boolean) as string[])].filter((m) => !DEAD.has(m)).slice(0, 2)
  } catch (e) { console.error('pro list', String(e)) }
  if (modelCache) modelCache.pro = proCache
  return proCache
}

// يجرّب النماذج بالترتيب: الازدحام (503) يُعاد مرة، والحصة (429) ننتقل فورًا للنموذج التالي أو ننتظر قليلًا إن كانت حصة الدقيقة
async function gemini(parts: unknown[], deadline = Date.now() + 115_000, pro = false) {
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) throw new UserError('لم يُضبط مفتاح Gemini بعد في إعدادات النظام.')
  const flash = await pickModels()
  const pros = pro ? await pickPro() : []
  const models = [...pros, ...flash.filter((m) => !pros.includes(m))].filter((m) => !DEAD.has(m))
  let last: 'busy' | 'quota' | 'timeout' | 'other' = 'other'
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const left = deadline - Date.now()
      if (left < 10_000) { if (last === 'other') last = 'timeout'; break }
      const ctl = new AbortController()
      const timer = setTimeout(() => ctl.abort(), Math.min(left - 1_500, pros.includes(model) ? Math.max(20_000, left - 45_000) : 90_000)) // نترك لـ Flash وقتًا إن تأخر Pro
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
          method: 'POST', signal: ctl.signal,
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0.6, maxOutputTokens: 32768 } }),
        })
        await logUsage(model, res.status)
        if (res.ok) {
          const out = await res.json()
          const text: string = out?.candidates?.[0]?.content?.parts?.map((p: { text?: string; thought?: boolean }) => (p.thought ? '' : p.text ?? '')).join('') ?? ''
          const t = text.replace(/```(?:json)?/g, '')
          try { return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)) } catch { console.error('gemini bad json', model, out?.candidates?.[0]?.finishReason); last = 'other'; continue }
        }
        const errText = await res.text()
        console.error('gemini', model, res.status, errText.slice(0, 300))
        if (res.status === 429) {
          last = 'quota'
          const wait = Number(errText.match(/"retryDelay":\s*"(\d+)/)?.[1] ?? 0) * 1000
          if (attempt === 0 && /PerMinute/i.test(errText) && wait && wait <= 25_000 && deadline - Date.now() > wait + 25_000) { await new Promise((r) => setTimeout(r, wait)); continue }
          break
        }
        if (res.status >= 500) { last = 'busy'; await new Promise((r) => setTimeout(r, 1_500)); continue }
        if (res.status === 404) { DEAD.add(model); modelCache = null } // نموذج ملغى: لا نعود إليه
        last = 'other'; break // 400/404: ننتقل للنموذج التالي
      } catch (e) {
        console.error('gemini', model, String(e))
        last = 'timeout'; break
      } finally { clearTimeout(timer) }
    }
  }
  throw new UserError(
    last === 'quota' ? 'انتهت الحصة المجانية المتاحة لمحرك التوليد حاليًا. انتظر دقيقة وأعد المحاولة، وإن تكرر فالحصة اليومية انتهت وتتجدد غدًا.'
    : last === 'busy' ? 'محرك Gemini مزدحم حاليًا. أعد المحاولة بعد دقيقة.'
    : last === 'timeout' ? 'استغرق التوليد وقتًا طويلًا. أعد المحاولة، أو اختر صفحات أقل.'
    : 'لم تكتمل المادة. أعد المحاولة.')
}

/** صفحات قصّها المتصفح مسبقًا (لتجنّب فتح الكتاب كاملًا على الخادم): ملف خام، أو base64 للطلبات القديمة */
type Part = { file?: Blob; b64?: string; from: number; to: number }
function clientPages(b: Record<string, unknown>): Part | null {
  const rng = { from: Math.max(1, Math.round(Number(b.pdfFrom) || 1)), to: Math.max(1, Math.round(Number(b.pdfTo) || 1)) }
  if (b.pdfFile instanceof Blob && b.pdfFile.size > 0) return { file: b.pdfFile, ...rng }
  const b64 = typeof b.pdfB64 === 'string' ? b.pdfB64 : ''
  if (!b64 || b64.length > 60_000_000 || !/^[A-Za-z0-9+/=]+$/.test(b64.slice(0, 200))) return null
  return { b64, ...rng }
}

const pdfPart = (b64: string) => ({ inline_data: { mime_type: 'application/pdf', data: b64 } })

/** الصفحات الصغيرة تُرسل مباشرة، والكبيرة (امتحان من عشرات الصفحات) تُرفع أولًا إلى Gemini Files دون فكّها في الذاكرة */
async function pdfInput(p: Part) {
  const size = p.file ? p.file.size : Math.floor((p.b64!.length * 3) / 4)
  if (size <= 7_000_000) return pdfPart(p.b64 ?? encodeBase64(new Uint8Array(await p.file!.arrayBuffer())))
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) throw new UserError('لم يُضبط مفتاح Gemini بعد في إعدادات النظام.')
  const body: Blob | Uint8Array = p.file ?? decodeBase64(p.b64!)
  const len = body instanceof Blob ? body.size : body.length
  const start = await fetch('https://generativelanguage.googleapis.com/upload/v1beta/files', {
    method: 'POST',
    headers: {
      'x-goog-api-key': key, 'X-Goog-Upload-Protocol': 'resumable', 'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(len), 'X-Goog-Upload-Header-Content-Type': 'application/pdf', 'Content-Type': 'application/json',
    },
    body: JSON.stringify({ file: { display_name: 'lesson-pages' } }),
  })
  const url = start.headers.get('x-goog-upload-url')
  if (!url) { console.error('upload start', start.status, (await start.text()).slice(0, 200)); throw new UserError('تعذّر تجهيز صفحات الدرس. أعد المحاولة.') }
  const up = await fetch(url, { method: 'POST', headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' }, body })
  let f = (await up.json())?.file
  if (!f?.uri) throw new UserError('تعذّر تجهيز صفحات الدرس. أعد المحاولة.')
  for (let i = 0; i < 40 && f.state === 'PROCESSING'; i++) {
    await new Promise((r) => setTimeout(r, 1000))
    f = await (await fetch(`https://generativelanguage.googleapis.com/v1beta/${f.name}`, { headers: { 'x-goog-api-key': key } })).json()
  }
  if (f.state && f.state !== 'ACTIVE') throw new UserError('تعذّر تجهيز صفحات الدرس. أعد المحاولة.')
  return { file_data: { mime_type: 'application/pdf', file_uri: f.uri } }
}

// ---------- استخراج الدروس من الفهرس ----------
async function extractLessons(db: DB, id: number, b: Record<string, unknown> = {}) {
  const book = await getBook(db, id)
  let total: number, head: Part
  const c = clientPages(b)
  if (c && Number(b.pdfTotal) > 0) { total = Number(b.pdfTotal); head = c }
  else {
    const pdf = await loadPdf(db, book.storage_path)
    total = pdf.getPageCount()
    head = await slice(pdf, 1, Math.min(14, total))
  }
  try {
    const r = await gemini([await pdfInput(head), { text: `These are the first pages of an Arabic school textbook (PDF has ${total} pages).
Find the table of contents (الفهرس / المحتويات) and return JSON only:
{"page_offset": integer, "lessons":[{"unit":"اسم الوحدة","title":"اسم الدرس","page_from":printed start page,"page_to":printed end page}]}
- Use the PRINTED page numbers from the table of contents.
- page_to of a lesson = (start page of the next lesson) - 1; for the last lesson use the last printed page you can infer.
- page_offset = (PDF page index, 1-based) - (printed page number), estimated from any of these pages that shows a printed page number. Use 0 if unknown.
- Keep Arabic titles exactly as written. If there is no table of contents, return {"page_offset":0,"lessons":[]}.` }])
    const lessons = (Array.isArray(r.lessons) ? r.lessons : [])
      .map((l: Record<string, unknown>, i: number) => ({
        textbook_id: id, unit: l.unit ? String(l.unit).slice(0, 200) : null, title: String(l.title ?? '').slice(0, 300),
        page_from: Math.max(1, Number(l.page_from) || 1), page_to: Math.max(Number(l.page_from) || 1, Number(l.page_to) || Number(l.page_from) || 1),
        sort_order: i,
      })).filter((l: { title: string }) => l.title)
    await db.from('textbook_lessons').delete().eq('textbook_id', id)
    if (lessons.length) {
      const { error } = await db.from('textbook_lessons').insert(lessons)
      if (error) throw new UserError('تعذّر حفظ الدروس.')
    }
    const offset = Number.isFinite(Number(r.page_offset)) ? Math.round(Number(r.page_offset)) : 0
    await db.from('textbooks').update({ page_count: total, page_offset: offset, lessons_status: lessons.length ? 'ready' : 'failed' }).eq('id', id)
    return { count: lessons.length, pageCount: total, pageOffset: offset }
  } catch (e) {
    await db.from('textbooks').update({ page_count: total, lessons_status: 'failed' }).eq('id', id)
    throw e
  }
}

// ---------- بناء المادة ----------
const SCHEMA = `Return ONE JSON object only. Shapes:
COMMON: {"kind":"aid|game|worksheet|exam|quiz|print","title":"…","subject":"…","grade":"…"}
worksheet: + {"instructions":"short note to the student (optional)","wordBox":["new words from the lesson"],"sections":[SECTION…]} (4–6 sections, varied types)
exam: + {"duration":"…","sections":[SECTION with integer "marks"…]} (5–7 sections like a real Palestinian school exam paper: section titles «السؤال الأول: …», «السؤال الثاني: …», varied types, from easy to hard)
quiz: + {"duration":"15 دقيقة","sections":[SECTION with integer "marks"…]} (a quiz of 3–4 sections: mcq, tf, fill and match; full, clear question stems)
SECTION: {"type":"mcq|tf|fill|match|short|pick|dict|order","title":"…","instructions":"…","marks":0,"items":[…]}
  mcq item {"q":"…","options":["4 options"],"answer":indexFrom0}; tf item {"q":"…","answer":true|false,"fix":"correction if false"};
  fill item {"q":"sentence with ________ blank","answer":"ONE word or a short term (max 2 words) exactly as written in the book","options":["4 short options in random order, one of them is the answer"]}; short item {"q":"…","answer":"model answer","lines":2};
  a match section uses "pairs":[{"a":"…","b":"…"}] (4–6 pairs) instead of items.
aid: + {"slides":[{"kind":"title|concept|words|fusha|example|check|summary","heading":"…","body":"…","points":["…"],"words":[{"w":"word","m":"simple meaning"}],"options":["…"],"answer":index}]}
  (8–12 slides: title first, a words slide (صندوق الكلمات), concept and example slides, 2–3 check slides with options+answer, summary last)
game: + {"intro":"one short motivating line","pairs":[{"a":"term","b":"its short meaning or match"}],"levels":[{"name":"المستوى السهل","questions":[{"type":"mcq","q":"…","options":["4 short options"],"answer":index},{"type":"tf","q":"…","answer":true},{"type":"fill","q":"sentence with ____ blank","options":["4 short options"],"answer":index},{"type":"order","q":"رتّب …","items":["3–5 short items in the CORRECT order"]}]}],"password":{"word":"one key term from the lesson, 4–7 Arabic letters, no spaces","meaning":"one sentence explaining it"},"misconceptions":[{"s":"a short statement students might believe","correct":false,"fix":"the correct idea in one sentence"}]}
  (exactly 3 levels: سهل، متوسط، صعب — 7 questions each, mostly mcq with 4 options, short text, the hard level needs thinking not recall; 6–8 pairs for memory cards, each side at most 5 words; 6 misconceptions, about half correct:true and half common mistakes with correct:false)
print: + {"format":"<given>","subtitle":"short line","center":"central concept (maps only)","blocks":[BLOCK…],"answers":[{"q":"question or task","a":"model answer"}]}
BLOCK: {"t":"h|p|list|box|know|q|table|step|quote|panel|node|card","title":"…","text":"…","items":["…"],"rows":[["header",…],[…]],"icon":"one emoji","tag":"…","link":"…"}
  h = section heading (text); p = paragraph (text); list = titled bullet list; box = highlighted idea; know = «هل تعلم؟» fact; q = questions for students (items);
  table = rows with a header row; step = numbered step (title+text); quote = a short quoted line; panel/node/card are explained in the format guide.
  Text must be short and child-friendly. Put the answers of every question/task in "answers".`

/* إرشادات كل شكل مطبوع — مأخوذة من برومبتات الأكاديمية */
const FORMATS: Record<string, string> = {
  news: 'A one-page class newspaper. Start with one "h" as the exciting main headline, then 6–9 blocks: news-style paragraphs explaining the key ideas, a short example, one "know" (هل تعلم؟), and one "q" with 3 thinking questions.',
  bulletin: 'A school news bulletin: "h" headline, a main news story, a simple report on the concept, an imaginary interview written as "list" of Q/A lines (title says it is imaginary), one "know", and one "q" with a closing question.',
  coop: 'A cooperative learning newspaper for teams: main news, a sub-news, an analytic article, a "table" linked to the concept, a "know", 3 graded questions ("q"), a "box" with a cooperative writing task, and a "table" of team roles (role | task).',
  mag: 'A learning magazine of 4–5 pages. Each page starts with an "h" (page title) followed by 2–4 blocks: explanation, examples, an activity, a riddle or challenge, and a self-check "q". Last page: answers are in "answers".',
  fold: 'A tri-fold brochure: EXACTLY 6 "panel" blocks in this order: 1 cover (title, icon, short text), 2 definition, 3 main ideas (items), 4 examples (items), 5 simple safe activity or experiment (items as steps), 6 review question + summary. Each panel short.',
  cube: 'A printable cube: EXACTLY 6 "panel" blocks (faces): definition, then the main sub-ideas, an example, and a short challenge. Each face: title + icon + at most 15 words of text or 3 tiny items.',
  cmap: 'A concept map: "center" = the main concept. 5–8 "node" blocks: each sub-concept as title with 1–3 short items, and "link" = 1–3 linking words from the center (e.g. «يتكوّن من»). Optionally one "box" summary.',
  mind: 'A colourful mind map: "center" = lesson topic. 5–7 "node" branches with an icon and 2–4 keyword items each. No long sentences.',
  summary: 'A one-page visual summary: "h" sections with short "box"/"list" blocks, key words, small examples, a "table" if useful, and a final "box" titled «الخلاصة».',
  info: 'An infographic: 6–9 short blocks in logical order, each with an "icon"; mostly "box" and "list" with very short text; include one "know" and end with one "q" with a short question.',
  cards: 'Learning flashcards: 12–15 "card" blocks, ONE idea each. "tag" is one of: مفهوم، سؤال وجواب، مثال، معلومة، مقارنة، سؤال للتفكير. title = front, text = back/explanation. Order them as in the lesson.',
  comic: 'A comic strip: 6–8 "panel" blocks in order. text = a short visual scene description for the drawer; items = 1–3 speech-bubble lines formatted «الاسم: الكلام»; title = an optional caption. Age-appropriate characters, the last panel gives the learning conclusion. Add one "q" with 3 comprehension questions.',
  story: 'A short story: "h" title line, then 5–8 "p" paragraphs with characters, simple dialogue and a clear ending that summarises the lesson, then one "q" with exactly 3 questions.',
  lab: 'A safe classroom experiment: "box" objective, "list" materials (simple, safe), "step" blocks for procedure, "box" «ماذا تتوقع أن تلاحظ؟», "table" for recording observations (with empty cells), "box" scientific explanation, "q" with thinking questions. If no real experiment fits, design a simulation or inquiry activity instead.',
  analogy: 'Explain the hardest concept in the pages with a simple everyday analogy: "box" the concept, "p" its precise meaning, "box" the analogy, a "table" with columns «المفهوم | التشبيه» showing the similarities, "box" titled «حدود التشبيه» so students do not misunderstand, "box" a short applied example, "q" with one check question.',
  misc: 'A «اكتشف المفاهيم الخاطئة» sheet: a short "p" instruction, then a "table" with header «العبارة | صح أم خطأ؟ | التصحيح» and 8 statements (about half wrong, common mistakes) with the last two cells left empty, then one "box" encouraging discussion. Put the correct judgement, correction and explanation for each statement in "answers".',
  evidence: 'An evidence-based reasoning file «مختبر الأدلة»: a short story "box" presenting a phenomenon, 4 evidence "card"-like "box" blocks (picture description, observation, experiment, data "table", short text), 3 «ماذا يخبرنا الدليل؟» questions ("q"), a "table" «ادعاء | دليل | تعليل» with empty rows, a cooperative task "box" with roles, and a reflection "box". Include safety notes if needed.',
  inquiry: 'An inquiry task file: an exciting real-life "box" hook, a main task "box", 3 evidence boxes (content clue, phenomenon/problem, picture/table/data), a verification card "box", an applied challenge "box", a "box" with the final product description and a success-criteria "list".',
  stations: 'Learning stations: a "p" intro, then 4–6 "panel" blocks (one per station): title = attractive station name, text = the task, items = materials and steps and time. Varied types (explore, experiment, read, analyse, play, build). Then a "table" rotation schedule (team | station per round) and a closing "q".',
  classgame: 'A classroom game: "box" game name and idea, "list" titled «القواعد», "list" titled «الأدوات», "step" blocks for how to play, "table" points system, "box" how the winner is decided and the duration, "q" with the game questions/tasks linked to the lesson, and a "box" with a quick way to assess understanding after the game.',
  snakes: 'A printable snakes-and-ladders game: a "list" titled «تعليمات اللعب» (answer a card, then roll the die and move), then EXACTLY 6 "card" blocks with short questions (title = question, tag = «سؤال»). Put answers in "answers".',
  board: 'A path board game: a "list" titled «قواعد اللعب» (how to move, points, how to win), then 14–18 "card" blocks: tag = سؤال (varied questions), مفاجأة (a fun cooperative surprise), تعاون (a challenge for all players), تأكد (asks for reasoning or solving a problem), تلميح; and one final card with tag «تحدٍّ ختامي». Put answers in "answers".',
}
/* قراءة وفهم: فقرة يقرأها الطالب ثم يجيب عن أسئلة عليها.
   مصدر النص: الصفحات المختارة (book) أو نص تلصقه المعلمة (paste) أو نص يكتبه النظام حسب المواصفات (ai) */
type ReadSpec = { src: 'book' | 'paste' | 'ai'; passage: string; topic: string; type: string; lines: number; goals: string[]; extract: string }
/* مخطط أسئلة الفهم القرائي: مستويات فهم متدرجة، لا أسئلة حفظ */
/* مخطط جودة الامتحانات والكويزات وأوراق العمل: عمق معرفي، تنوع، تغطية، ولا تكرار */
const EXAM_BLUEPRINT = `QUALITY BLUEPRINT (follow strictly — the teacher expects the quality of an experienced teacher's own exam):
- Depth (Bloom): about 30% remember (facts, terms), 35% understand (explain, classify, give the reason «علّل», compare, interpret a table/figure described in the pages), 35% apply and think (use the idea in a NEW real-life situation, solve, predict, choose the best action, spot the error). In "easy" level shift to 50/35/15, in "hard" to 15/35/50.
- Every item tests a DIFFERENT idea. Never ask the same fact twice in different forms (e.g. as mcq and again as fill).
- Coverage: list the lessons/topics in the pages and give each a fair share of the questions, in book order.
- Stems are complete, clear sentences that give context (a short situation, an example, a number, a picture description); avoid one-line "what is X?" for more than a third of the items.
- mcq: 4 options, ONE correct, three plausible distractors built from common student mistakes or related concepts, similar length; never "all of the above"/"none".
- tf: statements are paraphrased (not copied from the book); false ones change one key detail; give "fix".
- fill: test a key term or result in a NEW sentence (not a textbook sentence copied with a hole).
- match: 5–6 pairs of the same category (term ↔ definition, cause ↔ result, tool ↔ use).
- short (exams only): 2–4 items that need explaining, giving a reason, an example or the steps of a solution; model answer in "answer".
- Math: include multi-step word problems from children's daily life and questions that ask for the reasoning; all numbers checked.
- Languages (Arabic/English): include grammar in context, vocabulary in context and a short reading or sentence-level comprehension — in the language of the subject.`
const READ_BLUEPRINT = `COMPREHENSION BLUEPRINT (this decides quality — follow it strictly):
- Cover ALL comprehension levels, roughly: literal 30% (explicit facts: who, where, what happened), inferential 35% (why a character acted, cause and effect, feelings and traits, what a sentence implies, predicting), main idea / lesson / title 15%, vocabulary in context 20% (meaning of a word AS USED in this passage, synonym, opposite).
- The questions must span the WHOLE passage (beginning, middle AND end). Always include: one main-idea or best-title question, one question on the lesson/value or moral, one cause-and-effect question, and at least one question about the ending.
- NEVER copy a sentence from the passage and blank one word of it (that tests memory, not comprehension). "fill" items must test meaning: e.g. a paraphrased sentence, a synonym/opposite, or a conclusion — the student should need to UNDERSTAND the passage.
- Questions must be impossible to answer from general knowledge alone; the answer must depend on this passage.
- mcq distractors: 3 plausible options of similar length and form, drawn from the passage's world (other characters, events, places, words in it), each clearly wrong for a reader who understood the text. No joke or absurd options, no "all of the above".
- tf statements: paraphrase (do not copy) the passage; false statements must be close to the truth (a changed cause, person, order or detail), and give "fix".
- Order from easy to harder. Clear, short, age-appropriate Fusha.
- "skill" on every item, choose EXACTLY from: «الفهم الحرفي»، «الاستنتاج»، «السبب والنتيجة»، «الفكرة الرئيسة»، «القيمة والعبرة»، «المفردات في السياق»، «ترتيب الأحداث»، «إبداء الرأي». Tag honestly (a literal question is «الفهم الحرفي», not «الاستنتاج»).`
const READING = (r: ReadSpec, grade: string) => `READING COMPREHENSION TASK. Add to the JSON: "passage":{"title":"…","text":"…"} (paragraphs separated by \\n).
${r.src === 'paste' ? `The passage is given by the teacher below. Copy it into "passage.text" EXACTLY as written (fix nothing), and give it a short title if it has none.
TEACHER'S PASSAGE:
"""
${r.passage}
"""`
  : r.src === 'ai' ? `WRITE an ORIGINAL passage in correct, vivid الفصحى, fully suited in vocabulary and sentence length to students of ${grade}.
Topic: ${r.topic}. Text type: ${r.type || 'قصة قصيرة'}. Length: about ${r.lines} lines (≈ ${r.lines * 11} words). Put diacritics (تشكيل) only on words a child might misread.
It must be accurate, age-appropriate, with positive values, and rich enough to support the required questions.`
  : `Take the reading passage (the main text/story of the lesson) from the attached pages and copy it EXACTLY as printed (same words and diacritics, no summarising, no skipping). Copy the WHOLE text from its first line to its LAST line, including its ending — a story must be complete (up to ~900 words). Do not include exercises, instructions or captions.${r.topic ? ` Choose the passage that best matches: ${r.topic}.` : ''}`}
QUESTIONS — all answerable from the passage only.${r.goals.length ? ` The teacher's focus skills (give them most of the questions, still following the blueprint): ${r.goals.join('، ')}.` : ''}
${READ_BLUEPRINT}
Use section types mcq, tf, fill and "pick". A "pick" section asks the student to TAP a word in the passage:
  pick item {"q":"اضغط في النص على …","answer":["EVERY word of the passage that is a correct answer, copied exactly as written in the passage (one word each, without punctuation)"]}
  Use pick for word-extraction tasks (e.g. a past verb, a plural, an opposite of a given word, a word meaning …); each item must have at least one answer that really appears in the passage.
${r.extract ? `The teacher wants these extraction tasks (use "pick" items for them): ${r.extract}.` : 'Include one pick section with 2–4 items suited to the grade (vocabulary or simple grammar from the passage).'}
Do not repeat the whole passage inside the questions.`

/* إملاء وترتيب كلمات: من مفردات الصفحات أو حسب مهارة يحددها المعلم */
type LangSpec = { src: 'book' | 'ai'; skill: string }
const DICTATION = (l: LangSpec, count: number) => `DICTATION TASK (إملاء). Use ONE section of type "dict" with EXACTLY ${count} items:
  dict item {"say":"the sentence WITH FULL diacritics (تشكيل كامل) so a text-to-speech voice reads it correctly","answer":"the SAME sentence without diacritics, in perfect spelling, with its punctuation"}
Sentences of 4–9 words suited to the grade, clear and meaningful, graded from easy to harder.${l.skill ? ` Focus on this spelling skill: ${l.skill} (each sentence must contain at least one word that tests it).` : ''}
${l.src === 'book' ? 'Use the vocabulary and topics of the attached pages.' : 'Write original sentences (no textbook attached).'}
Do not add other sections. Set "title" to a short dictation title.`
const WORDORDER = (l: LangSpec, count: number) => `WORD-ORDER TASK (رتّب الكلمات). Use ONE section of type "order" with EXACTLY ${count} items:
  order item {"q":"رتّب الكلمات لتكوّن جملة مفيدة","items":["the words of ONE correct sentence, in the CORRECT order, one word per entry, no punctuation"]}
Each sentence 4–8 words, suited to the grade, and with ONLY ONE natural correct order (avoid sentences whose words can be validly rearranged).${l.skill ? ` Focus: ${l.skill}.` : ''}
${l.src === 'book' ? 'Use sentences built from the attached pages.' : 'Write original sentences (no textbook attached).'}
Do not add other sections.`

const THEMES: Record<string, string> = {
  steps: 'MATH THEME «حلّ المسائل خطوة بخطوة»: write 5 short word problems. For EACH problem add 4 mcq questions in order with "stage": «أفهم» (what is asked/given), «أخطّط» (choose the operation), «أحلّ» (the result with units), «أتحقّق» (check). Repeat the problem text at the start of each question. Put all 20 in one level named «المسائل». Give each a "hint" and an "explain".',
  shapes: 'MATH THEME «محقق الأشكال»: questions about the geometric shapes in the lesson: identify, classify, match with everyday objects, properties (sides, vertices). Each question has a "hint" and an "explain".',
  divide: 'MATH THEME «قسّم بالتساوي»: equal-sharing division problems with no remainder, using emojis to show items (e.g. «🍪🍪🍪🍪🍪🍪 على ٣ أطفال»), linking each to a division sentence; one question links division to multiplication. Each has "hint" and "explain".',
  garden: 'MATH THEME «حديقة الضرب»: flowers arranged in equal rows (show with 🌷 emojis), linking repeated addition to multiplication from the lesson tables. Each question has "hint" and "explain".',
  shop: 'MATH THEME «متجر الجمع والطرح»: shop items with prices in the currency of the lesson (default شيكل), asking for totals and change, within the lesson number range. Each question has "hint" and "explain".',
  train: 'MATH THEME «قطار الأعداد»: missing numbers in a sequence of train carriages (show as «٣ ← ٤ ← ؟ ← ٦»), ordering numbers and comparing two numbers, within the lesson number range. Each has "hint" and "explain".',
}

const isEnglish = (subject: string) => /إنجليز|انجليز|English/i.test(subject)
function rules(kind: string, grade: string, subject: string, note: string, level: string, count: number, marks: number, format = '', theme = '', qtypes: string[] = ['mcq', 'tf', 'fill'], read: ReadSpec | null = null, lang: LangSpec | null = null, diag = false, dSkills: string[] = [], dPer = 3, dSrc: 'book' | 'ai' = 'book', gLv = 0, gPer = 7) {
  return `You are an expert Palestinian primary-school teacher and instructional designer at "أكاديمية بنان الإبداعية".
${read && read.src !== 'book' ? 'Build the material strictly from the reading passage (see READING COMPREHENSION TASK).' : lang?.src === 'ai' || (diag && dSrc === 'ai') ? 'No textbook pages are attached; write original content as described below.' : 'Build classroom material strictly from the attached textbook pages. Do not add content that is not in these pages.'}
${isEnglish(subject) ? 'LANGUAGE: this is an ENGLISH-language subject. Write EVERYTHING in English only: the title, instructions, section titles (e.g. "Question 1: Choose the correct answer."), every question, option, answer, model answer, word box, hint and the duration (e.g. "15 minutes"). Do not write any Arabic at all. Use simple English suited to the students\' level and the book\'s vocabulary.' : 'Write in clear Modern Standard Arabic (الفصحى) suited to the students\' age. Keep the book\'s terms, examples and digit style.'}
Every answer must be correct and unambiguous; mcq has exactly one correct option; vary answer positions.
Subject: ${subject}. Grade: ${grade}.
${kind === 'auto' ? 'Choose the most suitable kind (aid, game, worksheet, quiz or exam) for these pages and set "kind".' : `Required kind: ${kind}.`}
${LEVELS[level] ?? LEVELS.normal}
${(kind === 'exam' || kind === 'worksheet' || kind === 'quiz') && !read && !lang ? 'COVERAGE: spread the questions over ALL the attached pages and every lesson/topic in them, in proportion to their length, in the same order as the book. Do not concentrate on the first pages.' : ''}
${(kind === 'exam' || kind === 'worksheet' || kind === 'quiz') ? 'SKILLS: tag EVERY item (and every match section) with "skill": a short Arabic label (2–4 words) of the specific sub-skill it measures, e.g. «حقائق الضرب», «الضرب مع إعادة التجميع», «المسائل الكلامية», «الاستنتاج», «الهمزة المتوسطة», «الجملة الاسمية». Reuse the SAME labels for items that measure the same skill (aim for 3–8 distinct skills).' : ''}
${(kind === 'exam' || kind === 'quiz' || kind === 'worksheet') && !read && !lang && !diag ? EXAM_BLUEPRINT : ''}
${kind === 'exam' || kind === 'quiz' ? `Write EXACTLY ${count} questions in total (each item and each match pair counts as one question). The section "marks" must add up to EXACTLY ${marks}. Suggest a suitable "duration".` : ''}
${kind === 'print' ? `Format: "${format}". ${FORMATS[format] ?? ''}` : ''}
${read ? READING(read, grade) : ''}
${diag ? DIAG(dSkills, dPer, dSrc, grade) : ''}
${lang && format === 'dictation' ? DICTATION(lang, count) : lang && format === 'wordorder' ? WORDORDER(lang, count) : ''}
${kind === 'game' && theme ? `${THEMES[theme] ?? ''} Question objects may include "stage","hint","explain".` : ''}
${kind === 'game' && gLv ? `GAME SIZE (overrides the default above): exactly ${gLv} level${gLv > 1 ? 's' : ''}${gLv === 3 ? ' (سهل، متوسط، صعب)' : gLv === 2 ? ' (سهل، صعب)' : ''} with EXACTLY ${gPer} questions each; keep pairs and misconceptions as described.` : ''}
${kind === 'game' && !theme ? `Question types to use (mix them across levels, use ONLY these): ${qtypes.join(', ')}.` : ''}
${note ? `Teacher's note (follow it): ${note}` : ''}
${SCHEMA}`
}

function clean(r: Record<string, unknown>, fallbackKind: string) {
  const kind = KINDS.includes(String(r.kind)) ? String(r.kind) : fallbackKind
  const ok = kind === 'aid' ? Array.isArray(r.slides) && r.slides.length
    : kind === 'game' ? Array.isArray(r.levels) && r.levels.length
    : kind === 'print' ? Array.isArray(r.blocks) && r.blocks.length
    : Array.isArray(r.sections) && r.sections.length // worksheet, exam, quiz
  if (!ok) throw new UserError('جاءت المادة ناقصة. أعد المحاولة.')
  return { ...r, kind, title: String(r.title || 'مادة تعليمية').slice(0, 200) }
}

type Section = { marks?: number; items?: unknown[]; pairs?: unknown[] }
/** يضمن أن مجموع علامات الأقسام يساوي العلامة المطلوبة بالضبط */
function fixMarks(sections: Section[], total: number) {
  if (!Array.isArray(sections) || !sections.length) return
  const size = (s: Section) => Math.max(1, (s.items?.length ?? 0) + (s.pairs?.length ?? 0))
  const cur = sections.reduce((a, s) => a + (Number(s.marks) || 0), 0)
  const base = cur > 0 ? sections.map((s) => Number(s.marks) || 0) : sections.map(size)
  const sum = base.reduce((a, x) => a + x, 0)
  const out = base.map((x) => Math.max(1, Math.floor((x / sum) * total)))
  let diff = total - out.reduce((a, x) => a + x, 0)
  const order = base.map((x, i) => i).sort((i, j) => base[j] - base[i])
  for (let k = 0; diff !== 0 && k < 1000; k++) {
    const i = order[k % order.length]
    if (diff > 0) { out[i]++; diff-- } else if (out[i] > 1) { out[i]--; diff++ }
  }
  sections.forEach((s, i) => { s.marks = out[i] })
}

async function context(db: DB, book: Record<string, unknown>, classId: number | null) {
  const { data: s } = await db.from('subjects').select('name').eq('id', book.subject_id).single()
  let grade = `الصف ${book.grade_level}`
  if (classId) {
    const { data: c } = await db.from('classes').select('name').eq('id', classId).single()
    if (c?.name) grade = c.name
  }
  return { subject: s?.name ?? '', grade }
}

function readSpec(b: Record<string, unknown>): ReadSpec {
  const passage = String(b.passage ?? '').trim().slice(0, 6000)
  const src = b.passageSrc === 'ai' ? 'ai' : b.passageSrc === 'paste' || (!b.passageSrc && passage) ? 'paste' : 'book'
  const s = (x: unknown, n: number) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
  const r: ReadSpec = {
    src, passage, topic: s(b.topic, 300), type: s(b.textType, 60),
    lines: Math.min(30, Math.max(3, Math.round(Number(b.lines) || 8))),
    goals: Array.isArray(b.goals) ? (b.goals as unknown[]).map((g) => s(g, 40)).filter(Boolean).slice(0, 8) : [],
    extract: s(b.extract, 400),
  }
  if (src === 'paste' && passage.length < 40) throw new UserError('الصق نص القراءة أولًا.')
  if (src === 'ai' && r.topic.length < 2) throw new UserError('اكتب موضوع النص المطلوب.')
  return r
}

/* أسئلة «اضغط على الكلمة»: نُبقي فقط الإجابات الموجودة فعلًا في النص، ونحذف السؤال الذي لا إجابة صالحة له */
const normW = (w: string) => w.normalize('NFKC').replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^\p{L}\p{N}]/gu, '')
function checkPicks(sections: Record<string, unknown>[], text: string) {
  if (!Array.isArray(sections)) return
  const words = new Set(text.split(/\s+/).map(normW).filter(Boolean))
  for (const sec of sections) {
    if (sec.type !== 'pick' || !Array.isArray(sec.items)) continue
    sec.items = (sec.items as Record<string, unknown>[]).map((it) => {
      const ans = (Array.isArray(it.answer) ? it.answer : [it.answer]).map((x) => String(x ?? '').trim()).filter((x) => words.has(normW(x)))
      return { ...it, answer: ans }
    }).filter((it) => (it.answer as string[]).length)
  }
  const keep = sections.filter((x) => x.type !== 'pick' || (x.items as unknown[]).length)
  sections.splice(0, sections.length, ...keep)
}

/* مراجعة ثانية للامتحان: نتحقق من كل سؤال وجوابه مقابل الصفحات ونصحح الأخطاء فقط (مخرجات صغيرة وسريعة) */
async function verify(pdf: unknown | null, r: Record<string, unknown>, deadline: number) {
  const secs = r.sections as Record<string, unknown>[] | undefined
  if (!Array.isArray(secs) || deadline - Date.now() < 35_000) return
  try {
    const ps = r.passage as { text?: unknown } | undefined
    const reading = !!(ps && typeof ps.text === 'string')
    const out = await gemini([...(pdf && !reading ? [pdf] : []), { text: `You are a strict senior ${r.lang === 'en' ? 'English-language' : 'Arabic-language'} supervisor reviewing ${reading ? 'a READING COMPREHENSION quiz on the passage below' : `an exam ${pdf ? 'built from the attached textbook pages' : 'for primary students'}`}. Check EVERY item:
${reading ? `- REPLACE (same type, same shape) any item that: copies a sentence of the passage with one blank word (memory, not comprehension); can be answered without reading the passage; has weak, silly or obviously wrong distractors; or repeats another item. Replacements must test understanding (inference, cause-and-effect, main idea, lesson, vocabulary in context) and keep the set covering the beginning, middle and end of the passage.
- fix any wrong "skill" tag (use exactly: «الفهم الحرفي»، «الاستنتاج»، «السبب والنتيجة»، «الفكرة الرئيسة»، «القيمة والعبرة»، «المفردات في السياق»، «ترتيب الأحداث»، «إبداء الرأي»).
` : `- REPLACE (same type, same shape) any item that repeats an idea already tested by another item, or copies a textbook sentence with one blank word; replacements must test a different idea from the pages at the understand/apply level.
`}
- the marked answer is truly correct ${pdf ? 'according to the pages' : '(compute every arithmetic item yourself, carefully; check spelling and grammar rules; reading items must follow the passage)'} (mcq "answer" is the 0-based index of the ONE correct option; tf answer matches the facts; fill answer fits the blank; match pairs are correct);
- the question is clear, has exactly one correct answer, and is in correct ${r.lang === 'en' ? 'English (keep EVERYTHING in English, never translate to Arabic)' : 'Arabic'}.
Return JSON only: {"fixes":[{"s":sectionIndex,"i":itemIndex,"item":{FULL corrected item, same type and shape}}]} — include ONLY items that need a fix; return {"fixes":[]} if all are correct.
${reading ? `PASSAGE:\n${ps!.text}\n` : ''}EXAM JSON:
${JSON.stringify(secs.map((x) => ({ type: x.type, items: x.items, pairs: x.pairs })))}` }], deadline - 4_000)
    let n = 0
    for (const f of Array.isArray(out.fixes) ? out.fixes : []) {
      const sec = secs[Number(f?.s)]
      const items = sec?.items as Record<string, unknown>[] | undefined
      const i = Number(f?.i), it = f?.item
      if (!Array.isArray(items) || !items[i] || !it || typeof it !== 'object' || typeof it.q !== 'string') continue
      if (sec.type === 'mcq' && !(Array.isArray(it.options) && it.options[Number(it.answer)] != null)) continue
      items[i] = { ...items[i], ...it }; n++
    }
    r.reviewed = n
  } catch (e) { console.error('verify', String(e)) } // المراجعة تحسين اختياري؛ لا نُفشل التوليد بسببها
}

/* نتأكد أن كل سؤال موسوم بمهارة من القائمة، ونفحص أسئلة «اضغط على الكلمة» على النص */
function tagSkills(r: Record<string, unknown>, list: string[]) {
  const ps = r.passage as { text?: unknown } | undefined
  if (ps && typeof ps.text === 'string') checkPicks(r.sections as Record<string, unknown>[], ps.text)
  const norm = (x: string) => x.replace(/[«»"]/g, '').trim()
  const pickSkill = (x: unknown) => { const v = norm(String(x ?? '')); if (!v) return ''; return list.find((k) => k === v) ?? list.find((k) => k.endsWith(v) || v.endsWith(k.split(':').pop()!.trim())) ?? '' }
  for (const sec of (r.sections ?? []) as Record<string, unknown>[]) {
    const sk = pickSkill(sec.skill)
    if (sk) sec.skill = sk
    for (const it of (Array.isArray(sec.items) ? sec.items : []) as Record<string, unknown>[]) { const v = pickSkill(it.skill) || sk; if (v) it.skill = v }
  }
}

/* ---------- المهارات الأساسية (علاج وإثراء): مسار مستقل عن الكتب والمواد ---------- */
async function generateCore(db: DB, b: Record<string, unknown>) {
  const s = (x: unknown, n: number) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
  const skills = Array.isArray(b.skills) ? [...new Set((b.skills as unknown[]).map((x) => s(x, 60)).filter(Boolean))].slice(0, 14) : []
  if (!skills.length) throw new UserError('اختر مهارة واحدة على الأقل.')
  const purpose = b.purpose === 'task' ? 'task' : 'diag'
  const per = Math.min(5, Math.max(2, Math.round(Number(b.perSkill) || 3)))
  const level = ['easy', 'normal', 'hard'].includes(String(b.difficulty)) ? String(b.difficulty) : 'normal'
  const marks = Math.min(100, Math.max(5, Math.round(Number(b.totalMarks) || 20)))
  const classId = b.classId ? Number(b.classId) : null
  const { data: cls } = classId ? await db.from('classes').select('name, grade_level').eq('id', classId).single() : { data: null }
  const grade = cls?.name ?? `الصف ${Number(b.gradeLevel) || 4}`
  const gradeLevel = Number(cls?.grade_level ?? b.gradeLevel ?? 4)
  const { data: subj } = await db.from('subjects').select('id').ilike('name', '%التأسيس%').limit(1).maybeSingle()
  if (!subj) throw new UserError('لم أجد مادة «التأسيس والمتابعة الدراسية».')
  const needsPassage = skills.some((k) => /فهم المقروء|الثروة اللغوية|الإملاء|القواعد/.test(k))
  const lines = Math.min(30, Math.max(3, Math.round(Number(b.lines) || 8)))
  const kind = purpose === 'diag' ? 'exam' : 'quiz'
  const prompt = `You are an expert Palestinian primary teacher building material for «المهارات الأساسية» (foundational skills: reading comprehension, vocabulary, spelling, writing, arithmetic) at "أكاديمية بنان الإبداعية". This is NOT tied to any textbook.
Students: ${grade}. ${LEVELS[level]}
Purpose: ${purpose === 'diag' ? 'a DIAGNOSTIC test that measures each listed skill separately, to reveal each student\'s strengths and weaknesses.' : 'a PRACTICE task that strengthens the listed skills, from easy to harder.'}
Skills (labels «المجال: المهارة»): ${skills.map((k) => `«${k}»`).join('، ')}.
For EACH skill write EXACTLY ${per} items that measure ONLY that skill, and set "skill" on every item to the EXACT label above.
${needsPassage ? `Write ONE original passage "passage":{"title":"…","text":"…"} (paragraphs separated by \\n) in vivid, correct الفصحى suited to this age: about ${lines} lines (≈ ${lines * 11} words), type: ${s(b.textType, 40) || 'قصة قصيرة'}, topic: ${s(b.topic, 200) || 'a topic close to children\'s lives with positive values'}.${s(b.goal, 300) ? ` Special goal for the passage: ${s(b.goal, 300)}.` : ''}
If spelling skills are listed, the passage must contain many words using those spelling rules. If vocabulary skills are listed, include 6–8 rich age-appropriate words whose meaning is clear from context and list them in "words":[{"w":"…","m":"simple meaning"}].
Base the reading, vocabulary, grammar and extraction items on the passage (use "pick" items to tap words in it).
For reading-comprehension skills also follow these quality rules: questions span the whole passage; test understanding (inference, cause and effect, main idea, lesson, vocabulary in context), never copy a sentence with one blank word; plausible distractors of similar length; tf statements paraphrased and close to the truth.` : 'No passage is needed.'}
Use ONLY auto-graded types: mcq, tf, fill (with "options"), pick, order, dict.
- Spelling: "dict" items {"say":"sentence with FULL diacritics","answer":"the sentence"}, mcq «اختر الكتابة الصحيحة» with 4 spellings, or mcq «أين الخطأ الإملائي؟».
- Writing: "order" items (build a correct sentence) and mcq (best connector, punctuation mark, or word choice).
- Arithmetic: mcq or fill with options, digits like ٠١٢٣٤٥٦٧٨٩, clear realistic word problems; every answer computed exactly.
Group items into sections by domain (section "title" = the domain), with integer "marks" adding up to EXACTLY ${marks}. Every answer must be correct and unambiguous.
Required kind: ${kind}.
${SCHEMA}`
  const deadline = Number(b.deadline) || Date.now() + 120_000
  const r = clean(await gemini([{ text: prompt }], deadline, true), kind)
  r.kind = kind
  if (needsPassage) {
    const ps = r.passage as { text?: unknown } | undefined
    if (!ps || typeof ps.text !== 'string' || ps.text.trim().length < 40) throw new UserError('لم يكتمل النص. أعد المحاولة.')
  }
  tagSkills(r, skills)
  await verify(null, r, deadline)
  fixMarks(r.sections as Section[], marks)
  Object.assign(r, { track: 'core', purpose, level, skills })
  const { data, error } = await db.from('generated_materials').insert({
    textbook_id: null, lesson_id: null, class_id: classId, subject_id: subj.id, grade_level: gradeLevel,
    kind, title: String(r.title).slice(0, 200), page_from: null, page_to: null, content: r,
  }).select('*').single()
  if (error) { console.error('core insert', error.message); throw new UserError('أُنشئت المادة لكن تعذّر حفظها.') }
  return data
}

/* الامتحان التشخيصي: لكل مهارة مختارة عدد ثابت من الأسئلة التي تقيسها وحدها */
const DIAG = (skills: string[], per: number, src: 'book' | 'ai', grade: string) => `DIAGNOSTIC EXAM. Its goal is to show, for each student, which sub-skills are strong and which are weak.
Skills to measure (labels may be «المجال: المهارة»): ${skills.map((k) => `«${k}»`).join('، ')}.
For EACH skill write EXACTLY ${per} items that measure ONLY that skill, from easy to harder, and set "skill" on each item to the EXACT label given above.
Group sections by domain/skill (section "title" = the domain or skill name). Use ONLY auto-graded types: mcq, tf, fill (with "options"), pick, order, dict.
${src === 'book' ? 'Build the items from the attached pages.' : `No pages are attached: write original items suited to ${grade}.`}
Reading-comprehension skills need a passage: add "passage":{"title","text"} (${src === 'book' ? 'copied exactly from the pages' : 'original, about 8–12 lines'}) and base those items on it; grammar items may also use "pick" on the passage.
Spelling (إملاء) skills: use mcq «اختر الكتابة الصحيحة» with 4 spellings, or fill with options, or "dict" items {"say":"sentence with full diacritics","answer":"sentence"}.
Expression/writing skills: use "order" items (build a sentence) and mcq (best connector / punctuation / word choice).
Math skills: computation items as mcq or fill with options (numbers as in the book), and word problems as mcq.`

const DOMAINS_HINT = 'For Arabic language use domains like «فهم المقروء», «القواعد», «الإملاء», «التعبير والكتابة»; for math use the topic (e.g. «الضرب»); for other subjects use the lesson/unit.'
async function suggestSkills(db: DB, b: Record<string, unknown>) {
  const book = await getBook(db, Number(b.textbookId))
  const ctx = await context(db, book, b.classId ? Number(b.classId) : null)
  const part = clientPages(b)
  const r = await gemini([...(part ? [await pdfInput(part)] : []), { text: `You help a teacher at an Arabic primary school build a DIAGNOSTIC exam. Subject: ${ctx.subject}. Grade: ${ctx.grade}.
${part ? 'Read the attached textbook pages and list' : 'List'} 6–10 specific, measurable sub-skills ${part ? 'that these pages teach' : 'suitable for this grade'}${b.topic ? ` (focus: ${String(b.topic).slice(0, 200)})` : ''}.
Each label: «المجال: المهارة», short Arabic (2–5 words for the skill). ${DOMAINS_HINT}
Example for multiplication: «الضرب: حقائق الضرب»، «الضرب: الضرب في عدد من منزلتين»، «الضرب: إعادة التجميع»، «الضرب: المسائل الكلامية»، «الضرب: التقدير».
Return JSON only: {"skills":["…"]}` }], Number(b.deadline) || undefined)
  const list = (Array.isArray(r.skills) ? r.skills : []).map((x: unknown) => String(x).replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean)
  return { skills: [...new Set(list)].slice(0, 12) }
}

async function generate(db: DB, b: Record<string, unknown>) {
  const kind = KINDS.includes(String(b.kind)) ? String(b.kind) : 'auto'
  const book = await getBook(db, Number(b.textbookId))
  const classId = b.classId ? Number(b.classId) : null
  const from = Number(b.pageFrom), to = Number(b.pageTo)
  const format0 = String(b.format ?? '')
  const read = kind === 'quiz' && format0 === 'reading' ? readSpec(b) : null
  const isLang = kind === 'quiz' && (format0 === 'dictation' || format0 === 'wordorder')
  const lang: LangSpec | null = isLang ? { src: b.passageSrc === 'ai' ? 'ai' : 'book', skill: String(b.topic ?? '').replace(/\s+/g, ' ').trim().slice(0, 200) } : null
  if (lang?.src === 'ai' && lang.skill.length < 2) throw new UserError('اكتب المهارة أو الموضوع المطلوب.')
  const diag = kind === 'exam' && format0 === 'diagnostic'
  const dSkills = diag && Array.isArray(b.skills) ? [...new Set((b.skills as unknown[]).map((x) => String(x).replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean))].slice(0, 12) : []
  if (diag && !dSkills.length) throw new UserError('اختر مهارة واحدة على الأقل.')
  const dPer = Math.min(4, Math.max(2, Math.round(Number(b.perSkill) || 3)))
  const dSrc: 'book' | 'ai' = diag && from && to ? 'book' : 'ai'
  const noPages = (!!read && read.src !== 'book') || lang?.src === 'ai' || (diag && dSrc === 'ai')
  if (!noPages && (!from || !to || to < from)) throw new UserError('حدّد الصفحات بشكل صحيح.')
  const part = noPages ? null : clientPages(b) ?? await slice(await loadPdf(db, book.storage_path), from + book.page_offset, to + book.page_offset)
  const ctx = await context(db, book, classId)
  const note = String(b.note ?? '').slice(0, 500)
  const level = ['easy', 'normal', 'hard'].includes(String(b.difficulty)) ? String(b.difficulty) : 'normal'
  const count = diag ? Math.min(48, dSkills.length * dPer) : Math.min(50, Math.max(3, Math.round(Number(b.questionCount) || (kind === 'quiz' ? 12 : 25))))
  const marks = Math.min(100, Math.max(1, Math.round(Number(b.totalMarks) || (kind === 'quiz' ? 20 : 40))))
  const format = kind === 'print' && FORMATS[String(b.format)] ? String(b.format) : kind === 'quiz' && ['reading', 'dictation', 'wordorder'].includes(format0) ? format0 : diag ? 'diagnostic' : ''
  if (kind === 'print' && !format) throw new UserError('نوع المطبوعة غير معروف.')
  const theme = kind === 'game' && THEMES[String(b.theme)] ? String(b.theme) : ''
  const startGame = kind === 'game' && /^[a-z]{3,12}$/.test(String(b.game ?? '')) ? String(b.game) : ''
  const gLv = kind === 'game' && theme !== 'steps' && Number(b.gameLevels) ? Math.min(3, Math.max(1, Math.round(Number(b.gameLevels)))) : 0
  const gPer = Math.min(15, Math.max(3, Math.round(Number(b.gamePer) || 7)))
  const qt = Array.isArray(b.qtypes) ? (b.qtypes as unknown[]).map(String).filter((x) => ['mcq', 'tf', 'fill', 'order'].includes(x)) : []
  const prompt = { text: rules(kind, ctx.grade, ctx.subject, note, level, count, marks, format, theme, qt.length ? qt : undefined, read, lang, diag, dSkills, dPer, dSrc, gLv, gPer) }
  const pdf = part ? await pdfInput(part) : null
  const quality = !!read || diag || kind === 'exam' || kind === 'quiz' || kind === 'worksheet'
  const r = clean(await gemini(pdf ? [pdf, prompt] : [prompt], Number(b.deadline) || undefined, quality && !b.bank), kind === 'auto' ? 'worksheet' : kind)
  if (isEnglish(ctx.subject)) r.lang = 'en'
  if (format === 'reading') {
    const ps = r.passage as { title?: unknown; text?: unknown } | undefined
    if (!ps || typeof ps.text !== 'string' || ps.text.trim().length < 40) throw new UserError('لم يكتمل نص القراءة. أعد المحاولة.')
    if (read?.src === 'paste') ps.text = read.passage // نص المعلمة كما هو حرفيًا
    checkPicks(r.sections as Record<string, unknown>[], String(ps.text))
  }
  if (lang) { // نُبقي القسم المطلوب فقط ونتأكد من صلاحية كل بند
    const want = format === 'dictation' ? 'dict' : 'order'
    const secs = (Array.isArray(r.sections) ? r.sections : []) as Record<string, unknown>[]
    const items = secs.filter((x) => x.type === want).flatMap((x) => (Array.isArray(x.items) ? x.items : []) as Record<string, unknown>[])
      .filter((it) => want === 'dict' ? typeof it.say === 'string' && typeof it.answer === 'string' && String(it.answer).trim().split(/\s+/).length >= 2
        : Array.isArray(it.items) && (it.items as unknown[]).length >= 3)
      .map((it) => want === 'order' ? { ...it, items: (it.items as unknown[]).map((w) => String(w).replace(/[.،,؟?!:؛]/g, '').trim()).filter(Boolean) } : it)
    if (!items.length) throw new UserError('جاءت المادة ناقصة. أعد المحاولة.')
    r.sections = [{ type: want, title: format === 'dictation' ? 'اكتب ما تسمعه' : 'رتّب الكلمات', marks, items }]
  }
  if (diag) tagSkills(r, dSkills)
  if (!lang && (kind === 'exam' || kind === 'quiz') && (pdf || read)) await verify(pdf, r, Number(b.deadline) || Date.now() + 100_000)
  if (format === 'reading') checkPicks(r.sections as Record<string, unknown>[], String((r.passage as { text?: unknown }).text ?? ''))
  r.level = level
  if (format) r.format = format
  if (b.bank) r.bank = true
  if (theme) r.theme = theme
  if (startGame) r.startGame = startGame
  if ((r.kind === 'exam' || r.kind === 'quiz') && (kind === 'exam' || kind === 'quiz')) fixMarks(r.sections as Section[], marks)
  const { data, error } = await db.from('generated_materials').insert({
    textbook_id: book.id, lesson_id: b.lessonId ? Number(b.lessonId) : null, class_id: classId,
    subject_id: book.subject_id, grade_level: book.grade_level, kind: r.kind, title: r.title,
    page_from: part ? part.from - book.page_offset : null, page_to: part ? part.to - book.page_offset : null, content: r,
    ...(b.createdBy ? { created_by: String(b.createdBy) } : {}),
  }).select('*').single()
  if (error) throw new UserError('أُنشئت المادة لكن تعذّر حفظها.')
  return data
}

async function revise(db: DB, id: number, request: string, b: Record<string, unknown> = {}) {
  if (!request.trim()) throw new UserError('اكتب التعديل المطلوب.')
  const { data: m } = await db.from('generated_materials').select('*').eq('id', id).single()
  if (!m) throw new UserError('المادة غير متاحة.')
  const parts: unknown[] = []
  const c = clientPages(b)
  if (c) parts.push(await pdfInput(c))
  else if (m.textbook_id && m.page_from) {
    try {
      const book = await getBook(db, m.textbook_id)
      const pdf = await loadPdf(db, book.storage_path)
      parts.push(await pdfInput(await slice(pdf, m.page_from + book.page_offset, m.page_to + book.page_offset)))
    } catch { /* نكمل بدون الصفحات */ }
  }
  parts.push({ text: `Here is classroom material (JSON) built from the attached textbook pages. Apply the teacher's requested change and return the FULL updated JSON (keep "passage" and every section you were not asked to change exactly as they are) in the same schema and the same kind "${m.kind}"${m.content?.format ? ` and format "${m.content.format}" (${FORMATS[m.content.format] ?? ''})` : ''}. Keep everything correct, in الفصحى, and based on the pages.
Teacher's request: ${request.slice(0, 500)}
${SCHEMA}

CURRENT JSON:
${JSON.stringify(m.content)}` })
  const r = clean(await gemini(parts, Number(b.deadline) || undefined), m.kind)
  r.kind = m.kind
  // النص لا يضيع بالتعديل: إن لم تطلب المعلمة تغييره نعيده كما كان، ونضبط العلامة وأسئلة «اضغط على الكلمة»
  const old = m.content ?? {}
  if (old.passage && !/النص|الفقرة|القطعة|passage/i.test(request)) r.passage = old.passage
  else if (old.passage && !r.passage) r.passage = old.passage
  if (old.words && !r.words) r.words = old.words
  const ps = r.passage as { text?: unknown } | undefined
  if (ps && typeof ps.text === 'string') checkPicks(r.sections as Record<string, unknown>[], ps.text)
  const oldMarks = Array.isArray(old.sections) ? (old.sections as Section[]).reduce((a, x) => a + (Number(x.marks) || 0), 0) : 0
  if ((m.kind === 'exam' || m.kind === 'quiz') && oldMarks > 0 && !/علام|marks/i.test(request)) fixMarks(r.sections as Section[], oldMarks)
  for (const k of ['format', 'theme', 'startGame', 'level', 'track', 'purpose', 'skills']) if (m.content?.[k]) r[k] = m.content[k]
  const { data, error } = await db.from('generated_materials')
    .update({ content: r, title: r.title, updated_at: new Date().toISOString() }).eq('id', id).select('*').single()
  if (error) throw new UserError('تعذّر حفظ التعديل.')
  return data
}

// ---------- بنك الأسئلة الليلي ----------
// كل استدعاء يولّد كويزًا واحدًا لدرس من الطابور. عند انتهاء الحصة يتوقف حتى الليلة التالية ولا يُفشل الدرس.
const BANK_OWNER = 'e07b55a8-27f7-476f-886e-31481d3b82d1' // حساب «إدارة بنان»
async function bankTick(db: DB, T0: number) {
  const { data: st } = await db.from('bank_state').select('*').eq('id', 1).single()
  const now = new Date()
  if (st?.paused_until && new Date(st.paused_until) > now) return { skipped: 'paused' }
  const today = new Date(now.getTime() + 2 * 3600_000 - 12 * 3600_000).toISOString().slice(0, 10) // «الليلة» من الظهر للظهر بتوقيت فلسطين
  const night = st?.night === today ? st : { night: today, done_tonight: 0 }
  const cap = Number(st?.nightly_cap ?? 40)
  if ((night.done_tonight ?? 0) >= cap) return { skipped: 'cap' }
  // نأخذ أول درس منتظر (ونعيد ما علق في «قيد التوليد» أكثر من ١٠ دقائق)
  await db.from('bank_jobs').update({ status: 'pending' }).eq('status', 'running').lt('updated_at', new Date(Date.now() - 10 * 60_000).toISOString())
  const { data: job } = await db.from('bank_jobs').select('id, lesson_id, kind, attempts, level, part, parts, page_from, page_to').eq('status', 'pending').order('priority').order('id').limit(1).maybeSingle()
  if (!job) return { skipped: 'empty' }
  const { data: claimed } = await db.from('bank_jobs').update({ status: 'running', updated_at: now.toISOString() }).eq('id', job.id).eq('status', 'pending').select('id').maybeSingle()
  if (!claimed) return { skipped: 'race' }
  const { data: l } = await db.from('textbook_lessons').select('id, textbook_id, page_from, page_to').eq('id', job.lesson_id).single()
  try {
    if (!l) throw new UserError('الدرس غير موجود.')
    // الدرس الطويل مقسوم مسبقًا لأجزاء (≤ ٨ صفحات) حتى تُغطّى كل صفحاته
    const from = job.page_from ?? l.page_from, to = job.page_to ?? Math.min(l.page_to, from + 7)
    const np = to - from + 1
    const ws = job.kind === 'worksheet'
    const m = await generate(db, { kind: job.kind, textbookId: l.textbook_id, lessonId: l.id, pageFrom: from, pageTo: to, classId: null,
      questionCount: np <= 2 ? 8 : 12, totalMarks: 20, difficulty: job.level ?? 'normal', bank: true, createdBy: BANK_OWNER, deadline: T0 + 138_000,
      note: ws ? 'COMPREHENSIVE worksheet: it must cover EVERY idea, term, rule, example and skill in the attached pages (go page by page, nothing skipped), so a student who completes it has fully practised the lesson. Use 6–8 varied sections with 20–30 items in total: wordBox of the new words, mcq, fill (with options), match, tf with fix, short written answers (explain, give a reason «علّل», give an example), and at least one application/real-life section; for math include computation and multi-step word problems; for languages include grammar and spelling practice in context. Graded from easy to harder. Every answer correct; put model answers in "answer".' : '' })
    const id = (m as { id: number }).id
    if (job.parts > 1) { // نميّز أجزاء الدرس الطويل
      const { data: g } = await db.from('generated_materials').select('title, content').eq('id', id).single()
      if (g) await db.from('generated_materials').update({ title: `${g.title} (الجزء ${job.part} من ${job.parts})`.slice(0, 200), content: { ...g.content, part: job.part, parts: job.parts } }).eq('id', id)
    }
    await db.from('bank_jobs').update({ status: 'done', material_id: id, last_error: null, updated_at: new Date().toISOString() }).eq('id', job.id)
    await db.from('bank_state').update({ night: today, done_tonight: (night.done_tonight ?? 0) + 1, last_run: new Date().toISOString(), last_msg: 'ok' }).eq('id', 1)
    return { done: job.id }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    const quota = /الحصة/.test(msg)
    await db.from('bank_jobs').update({ status: quota || job.attempts < 2 ? 'pending' : 'failed', attempts: job.attempts + (quota ? 0 : 1), last_error: msg.slice(0, 200), updated_at: new Date().toISOString() }).eq('id', job.id)
    // الحصة انتهت: نتوقف حتى ليلة الغد (١٨:٠٠ بتوقيت فلسطين = ١٦:٠٠ UTC)
    const next = new Date(now); next.setUTCHours(16, 0, 0, 0); if (next <= now) next.setUTCDate(next.getUTCDate() + 1)
    await db.from('bank_state').update({ night: today, done_tonight: night.done_tonight ?? 0, last_run: new Date().toISOString(), last_msg: msg.slice(0, 200), ...(quota ? { paused_until: next.toISOString() } : {}) }).eq('id', 1)
    return { error: msg, quota }
  }
}
