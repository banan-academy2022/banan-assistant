// ذكاء الامتحانات للطاقم فقط: تصحيح الأسئلة المفتوحة، وتحليل نتائج الامتحان للإدارة، واقتراح تصحيح التعبير.
// لا يصل إلى Gemini أي اسم أو معرّف طالب: نصوص الإجابات بمفاتيح داخلية، والتحليل من إحصاءات مجمّعة ورموز (ط١، ط٢…).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { aiGrade, gemini, QuotaError } from './ai.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
class UserError extends Error {}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const T0 = Date.now()
  try {
    const auth = req.headers.get('Authorization')
    if (!auth) throw new UserError('يلزم تسجيل الدخول.')
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
    const { data: ok } = await db.rpc('is_active_user')
    if (!ok) throw new UserError('هذه الخدمة للطاقم فقط.')
    const b = await req.json()
    if (b.action === 'grade_short') {
      const items = (Array.isArray(b.items) ? b.items : []).slice(0, 200).map((x: Record<string, unknown>) => ({
        k: String(x.k ?? '').slice(0, 60), q: String(x.q ?? '').slice(0, 600), model: String(x.model ?? '').slice(0, 1000), ans: String(x.ans ?? '').slice(0, 1500), of: Math.max(0, Number(x.of) || 1),
      })).filter((x: { k: string }) => x.k)
      const out: Record<string, { got: number; why?: string }> = {}
      for (let i = 0; i < items.length; i += 40) {
        const r = await aiGrade(items.slice(i, i + 40), Math.max(8_000, T0 + 130_000 - Date.now()))
        if (!r) throw new UserError('تعذّر التصحيح الآلي الآن (قد تكون حصة Gemini اليومية انتهت). أعد المحاولة لاحقًا، أو صحّح يدويًا.')
        Object.assign(out, r)
      }
      return json({ r: out })
    }
    if (b.action === 'report') return json(await report(b.stats, T0 + 130_000))
    if (b.action === 'essay') return json(await essay(b, T0 + 120_000))
    if (b.action === 'convert') {
      // تحويل امتحان ملصوق كنص عادي (أو JSON معطوب) إلى صيغة مبتكر بنان — بدون أيّ بيانات طلاب
      const text = String(b.text ?? '').slice(0, 60_000), spec = String(b.spec ?? '').slice(0, 8_000)
      if (text.trim().length < 20) throw new UserError('النص قصير جدًا.')
      const prompt = `${spec}\n\nقواعد إضافية مهمّة:\n- حوّل الامتحان التالي كما هو، دون حذف أو تغيير أي سؤال أو خيار أو نص.\n- إذا لم توجد إجابات مكتوبة، استنتج الإجابة الصحيحة بدقة.\n- استعمل الأنواع التي تُصحَّح تلقائيًا (mcq, tf, fill, match, order, pick) لكلّ سؤال ممكن، و"short" فقط للأسئلة المفتوحة الحقيقية (تعبير، شرح، علّل).\n- أعد JSON فقط.\n\nالامتحان:\n${text}`
      try {
        const r = await gemini(prompt, { pro: true, timeout: Math.max(20_000, T0 + 130_000 - Date.now()), temperature: 0.1 })
        return json({ content: r })
      } catch (e) {
        if (e instanceof QuotaError) throw new UserError('خدمة الذكاء الاصطناعي مشغولة الآن (انتهت الحصة اليومية). حاول بعد قليل.')
        throw new UserError('تعذّر تحويل النص. حاول لصق الامتحان كاملًا.')
      }
    }
    if (b.action === 'convert_file') {
      // ملف امتحان (صفحات PDF/صور، أو نص Word مع علامات صور) ← صيغة مبتكر بنان مع مواقع الصور
      const spec = String(b.spec ?? '').slice(0, 9_000)
      const pages: string[] = (Array.isArray(b.pages) ? b.pages : []).slice(0, 12).map(String)
      const text = String(b.text ?? '').slice(0, 60_000)
      const imgs: string[] = (Array.isArray(b.imgs) ? b.imgs : []).slice(0, 60).map(String)
      if (!pages.length && text.trim().length < 20) throw new UserError('الملف فارغ أو تعذّرت قراءته.')
      const how = pages.length
        ? `الامتحان مرفق كصور صفحات بالترتيب (الصفحة ١ أول صورة). إذا كان السؤال يعتمد على صورة/رسمة/شكل/جدول مرسوم/خريطة، ضع للعنصر:\n"image": {"page": رقم الصفحة يبدأ من 1, "box": [ymin, xmin, ymax, xmax], "desc": "وصف قصير"}\nحيث box إحداثيات الصورة فقط (بدون نص السؤال) من 0 إلى 1000 نسبةً لأبعاد الصفحة. لا تضع image للأسئلة النصية العادية.`
        : `الامتحان نص مستخرج من ملف Word، والصور مكانها علامات مثل [IMG3]. إذا كان السؤال يعتمد على صورة، ضع للعنصر "image": "IMG3" (اسم العلامة كما هي) واحذف العلامة من نص السؤال. الصور الموجودة: ${imgs.join('، ') || 'لا يوجد'}.`
      const prompt = `${spec}\n\nقواعد إضافية مهمّة:\n- حوّل الامتحان كما هو دون حذف أو تغيير أي سؤال أو خيار أو نص، واقرأ كل الصفحات.\n- تجاهل ترويسة المدرسة واسم الطالب والتاريخ والتوقيع.\n- إذا لم توجد إجابات مكتوبة، حُلّ كل سؤال بدقة.\n- استعمل الأنواع التي تُصحَّح تلقائيًا لكلّ سؤال ممكن، و"short" فقط للأسئلة المفتوحة الحقيقية.\n- ${how}\n- أعد JSON فقط.${text ? `\n\nالامتحان:\n${text}` : ''}`
      const parts = pages.map((d) => ({ inline_data: { mime_type: 'image/jpeg', data: d.replace(/^data:image\/\w+;base64,/, '') } }))
      try {
        const r = await gemini(prompt, { pro: true, timeout: Math.max(30_000, T0 + 140_000 - Date.now()), temperature: 0.1 }, parts)
        return json({ content: r })
      } catch (e) {
        if (e instanceof QuotaError) throw new UserError('خدمة الذكاء الاصطناعي مشغولة الآن (انتهت الحصة اليومية). حاول بعد قليل.')
        throw new UserError('تعذّرت قراءة الملف. جرّب ملفًا أوضح أو صفحات أقل.')
      }
    }
    throw new UserError('طلب غير معروف.')
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'حدث خطأ، أعد المحاولة.'
    if (!(e instanceof UserError)) console.error(e)
    return json({ error: msg }, 400)
  }
})

async function report(stats: unknown, deadline: number) {
  const s = JSON.stringify(stats ?? {}).slice(0, 60_000)
  const prompt = `أنت مشرف تربوي خبير في مدرسة أساسية فلسطينية («أكاديمية بنان الإبداعية»). أمامك إحصاءات نتائج امتحان واحد لصف واحد (الطلاب برموز ط١، ط٢… لا بأسمائهم).
حلّل النتائج للإدارة والمساعدة الأكاديمية تحليلًا عميقًا وعمليًا، مبنيًا على الأرقام فقط:
- فرّق بين المشكلة الجماعية (نسبة الخطأ ٤٠٪ فأكثر من الصف في سؤال أو مهارة: غالبًا خلل في التدريس أو الفهم العام) والمشكلة الفردية أو لمجموعة صغيرة (تحتاج علاجًا لطلاب محددين).
- انظر في الخيار الخاطئ الأكثر اختيارًا لكل سؤال: ماذا يكشف عن المفهوم الخطأ عند الطلاب؟
- نبّه إلى الأسئلة المشكوك فيها: سؤال أخطأه حتى المتفوقون، أو خيار خاطئ اختاره أغلب الصف (قد يكون السؤال غامضًا أو مفتاح الإجابة خطأ).
- اربط بالمهارات، وقدّم خطة علاجية محددة قابلة للتنفيذ في الأسبوع القادم (ماذا، لمن، كيف، متى).
- كن صريحًا ومختصرًا، بالعربية الفصحى، بلا عموميات.
أعد JSON فقط بهذا الشكل:
{"headline":"جملة واحدة تلخّص الحال","level":"ممتاز|جيد|متوسط|ضعيف","summary":"٣–٤ جمل",
"collective":[{"title":"المشكلة","evidence":"الدليل بالأرقام وأرقام الأسئلة","why":"السبب المرجّح","action":"ماذا نفعل"}],
"groups":[{"title":"المشكلة","students":["ط٣","ط٧"],"evidence":"…","action":"…"}],
"strengths":["نقطة قوة مع دليلها"],
"misconceptions":[{"q":رقم السؤال,"wrong":"الخيار الخاطئ الشائع","meaning":"المفهوم الخطأ الذي يكشفه"}],
"suspicious":[{"q":رقم السؤال,"note":"لماذا قد يكون السؤال أو مفتاحه بحاجة لمراجعة"}],
"plan":[{"step":"خطوة علاجية محددة","who":"المعلمة / المساعدة / الإدارة","when":"متى"}],
"forTeacher":"رسالة قصيرة للمعلمة: ما الذي تعيد شرحه وكيف"}
الإحصاءات:
${s}`
  try {
    const r = await gemini(prompt, { pro: true, timeout: Math.max(20_000, deadline - Date.now()), temperature: 0.3 })
    return { ...r, at: new Date().toISOString() }
  } catch (e) {
    throw new UserError(e instanceof QuotaError ? 'انتهت حصة Gemini المجانية لليوم (استُهلكت في توليد المواد). تتجدد تلقائيًا، أو فعّل الدفع في Google AI Studio لتعمل دون انقطاع.' : 'تعذّر إعداد التحليل الآن. أعد المحاولة بعد دقيقة.')
  }
}

/** اقتراح تصحيح لتعبير طالب (بلا اسم): علامات حسب المعيار + ملاحظات للطالب بلغة مشجّعة + أخطاء إملائية ولغوية محددة. المعلمة تعتمد أو تعدّل. */
async function essay(b: Record<string, unknown>, deadline: number) {
  const text = String(b.text ?? '').slice(0, 6000)
  if (text.trim().length < 10) throw new UserError('النصّ قصير جدًّا.')
  const prompt = `أنت معلّم لغة عربية خبير في تعليم التعبير الكتابيّ لطلّاب الصفّ ${String(b.grade ?? '')} الأساسيّ في فلسطين.
صحّح كتابة الطالب الآتية تصحيحًا تربويًّا دقيقًا ومشجّعًا، مراعيًا مستوى صفّه وهدف المهمّة.
المهمّة: ${String(b.task ?? '').slice(0, 600)}
هدف الخطوة: ${String(b.goal ?? '').slice(0, 300)}
${b.blocks ? 'المطلوب أجزاء: ' + String(b.blocks).slice(0, 400) : ''}
المعيار (المجموع ١٠): الفكرة والمحتوى (من ٤)، التنظيم والترابط (من ٢)، اللغة والأسلوب (من ٢)، الإملاء وعلامات الترقيم (من ٢). يجوز نصف العلامة.
أعد JSON فقط:
{"scores":{"content":0,"org":0,"lang":0,"mech":0},
"strengths":["نقطة قوّة محدّدة من نصّه"],
"improve":["نصيحة محدّدة قابلة للتطبيق في المرّة القادمة"],
"errors":[{"wrong":"الكلمة أو العبارة كما كتبها","right":"الصواب","type":"إملاء|نحو|ترقيم|أسلوب|عامّيّة"}],
"feedback":"رسالة قصيرة للطالب (٢–٣ جمل) بالفصحى، تبدأ بما أحسن فيه ثمّ أهمّ ما يحسّنه",
"redo":false}
اجعل redo = true فقط إذا كان النصّ لا يحقّق المهمّة أصلًا.
نصّ الطالب:
${text}`
  try {
    return await gemini(prompt, { pro: true, timeout: Math.max(20_000, deadline - Date.now()), temperature: 0.2 })
  } catch (e) {
    throw new UserError(e instanceof QuotaError ? 'انتهت حصة Gemini لليوم. صحّح يدويًّا أو أعد المحاولة لاحقًا.' : 'تعذّر اقتراح التصحيح الآن. أعد المحاولة بعد دقيقة.')
  }
}
