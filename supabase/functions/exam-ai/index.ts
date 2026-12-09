// ذكاء الامتحانات للطاقم فقط: تصحيح الأسئلة المفتوحة، وتحليل نتائج الامتحان للإدارة.
// لا يصل إلى Gemini أي اسم أو معرّف طالب: نصوص الإجابات بمفاتيح داخلية، والتحليل من إحصاءات مجمّعة ورموز (ط١، ط٢…).
import { createClient } from 'npm:@supabase/supabase-js@2'
import { aiGrade } from './ai.ts'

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
        if (!r) throw new UserError('تعذّر التصحيح الآلي الآن. أعد المحاولة بعد قليل.')
        Object.assign(out, r)
      }
      return json({ r: out })
    }
    if (b.action === 'report') return json(await report(b.stats, T0 + 130_000))
    throw new UserError('طلب غير معروف.')
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'حدث خطأ، أعد المحاولة.'
    if (!(e instanceof UserError)) console.error(e)
    return json({ error: msg }, 400)
  }
})

async function report(stats: unknown, deadline: number) {
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) throw new UserError('لم يُضبط مفتاح Gemini.')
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
  const models = ['gemini-pro-latest', Deno.env.get('GEMINI_MODEL'), 'gemini-flash-latest', 'gemini-2.5-flash'].filter(Boolean) as string[]
  let last = ''
  for (const m of [...new Set(models)]) {
    const left = deadline - Date.now()
    if (left < 8_000) break
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
        method: 'POST', signal: AbortSignal.timeout(m.includes('pro') ? Math.min(left - 30_000, 75_000) : left - 2_000),
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.3 } }),
      })
      if (!res.ok) { last = String(res.status); console.error('report', m, res.status, (await res.text()).slice(0, 200)); continue }
      const out = await res.json()
      const t: string = out?.candidates?.[0]?.content?.parts?.map((p: { text?: string; thought?: boolean }) => (p.thought ? '' : p.text ?? '')).join('') ?? ''
      return { ...JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)), model: m, at: new Date().toISOString() }
    } catch (e) { last = String(e); console.error('report', m, last) }
  }
  throw new UserError(last === '429' ? 'انتهت الحصة المتاحة لمحرك التحليل حاليًا. أعد المحاولة بعد دقيقة.' : 'تعذّر إعداد التحليل الآن. أعد المحاولة.')
}
