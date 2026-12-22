// ملاحظات الجدول بالعربي ← قواعد منظّمة يطبّقها مولّد الجدول. للإدارة فقط. لا بيانات طلاب: أسماء الطاقم والصفوف والمواد فقط.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { gemini, QuotaError } from './ai.ts'

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: u } = await db.auth.getUser(jwt)
    if (!u?.user) return json({ error: 'سجّل الدخول أولًا.' }, 401)
    const { data: p } = await db.from('profiles').select('role, active').eq('id', u.user.id).maybeSingle()
    if (!p || !['admin', 'manager', 'assistant'].includes(String(p.role))) return json({ error: 'هذه الميزة للإدارة فقط.' }, 403)
    const b = await req.json()
    const text = String(b.text ?? '').trim().slice(0, 1500)
    if (text.length < 3) return json({ error: 'اكتب الملاحظة أولًا.' }, 400)
    const ctx = {
      teachers: (b.teachers ?? []).slice(0, 80).map((t: { id: string; name: string }) => ({ id: String(t.id), name: String(t.name).slice(0, 60) })),
      classes: (b.classes ?? []).slice(0, 40).map((c: { id: number; name: string }) => ({ id: Number(c.id), name: String(c.name).slice(0, 40) })),
      subjects: (b.subjects ?? []).slice(0, 40).map((s: { id: number; name: string }) => ({ id: Number(s.id), name: String(s.name).slice(0, 40) })),
      days: (b.days ?? []).slice(0, 7).map((d: { d: number; name: string }) => ({ d: Number(d.d), name: String(d.name) })),
      periods: Number(b.periods) || 6,
    }
    const prompt = `أنت مساعد يحوّل ملاحظات مدير مدرسة عن الجدول المدرسي إلى قواعد منظّمة.
البيانات (استعمل المعرّفات كما هي فقط، ولا تخترع أسماء):
${JSON.stringify(ctx)}
أنواع القواعد المسموحة فقط:
1) {"kind":"teacher_max","teacherId":"…","day":رقم أو null,"max":عدد} = أقصى عدد حصص للمعلمة (في يوم محدد، أو كل الأيام إذا day=null).
2) {"kind":"teacher_block","teacherId":"…","day":رقم أو null,"periods":[أرقام الحصص، أو "F" للأولى، أو "L" للأخيرة]} = المعلمة لا تُوضع في هذه الحصص.
3) {"kind":"teacher_off","teacherId":"…","day":رقم} = المعلمة لا تأتي في هذا اليوم.
4) {"kind":"subject_block","classId":رقم أو null,"subjectId":رقم,"day":رقم أو null,"periods":[…]} = المادة لا تُوضع في هذه الحصص (لصف محدد أو لكل الصفوف إذا classId=null).
لكل قاعدة أضف "text": جملة عربية فصحى قصيرة تصفها كما فهمتها (مثلًا: «أروى: يوم الثلاثاء حصة واحدة كحدّ أقصى»).
"لا يكون لها حصتان" = max 1. "ما تكون أول اليوم" = periods ["F"]. "آخر حصة" = ["L"].
إذا كان جزء من الملاحظة غير مفهوم أو لا يطابق أي اسم، ضعه في "unclear" كما هو ولا تخمّن.
الملاحظة: «${text}»
أعد JSON فقط: {"rules":[…],"unclear":["…"]}`
    const out = await gemini(prompt, { timeout: 40_000, temperature: 0.1 })
    const tIds = new Set(ctx.teachers.map((t: { id: string }) => t.id)), cIds = new Set(ctx.classes.map((c: { id: number }) => c.id)), sIds = new Set(ctx.subjects.map((s: { id: number }) => s.id)), dIds = new Set(ctx.days.map((d: { d: number }) => d.d))
    const per = (x: unknown) => (Array.isArray(x) ? x : []).map((v) => (v === 'F' || v === 'L' ? v : Number(v))).filter((v) => v === 'F' || v === 'L' || (Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 10))
    const day = (x: unknown) => (x === null || x === undefined ? null : dIds.has(Number(x)) ? Number(x) : undefined)
    // deno-lint-ignore no-explicit-any
    const rules = (Array.isArray(out.rules) ? out.rules : []).map((r: any) => {
      const d = day(r.day)
      if (d === undefined) return null
      const text = String(r.text ?? '').slice(0, 160)
      if (r.kind === 'teacher_max' && tIds.has(String(r.teacherId)) && Number(r.max) >= 1) return { kind: r.kind, teacherId: String(r.teacherId), day: d, max: Math.min(10, Math.round(Number(r.max))), text }
      if (r.kind === 'teacher_block' && tIds.has(String(r.teacherId)) && per(r.periods).length) return { kind: r.kind, teacherId: String(r.teacherId), day: d, periods: per(r.periods), text }
      if (r.kind === 'teacher_off' && tIds.has(String(r.teacherId)) && d !== null) return { kind: r.kind, teacherId: String(r.teacherId), day: d, text }
      if (r.kind === 'subject_block' && sIds.has(Number(r.subjectId)) && (r.classId == null || cIds.has(Number(r.classId))) && per(r.periods).length) return { kind: r.kind, classId: r.classId == null ? null : Number(r.classId), subjectId: Number(r.subjectId), day: d, periods: per(r.periods), text }
      return null
    }).filter(Boolean)
    const unclear = (Array.isArray(out.unclear) ? out.unclear : []).map((x: unknown) => String(x).slice(0, 200)).slice(0, 5)
    await db.from('ai_usage').insert({ fn: 'tt-notes', feature: 'timetable', model: String(out._model ?? ''), status: 200 }).then(() => {}, () => {})
    return json({ rules, unclear })
  } catch (e) {
    if (e instanceof QuotaError) return json({ error: 'انتهت حصة الذكاء الاصطناعي المجانية لليوم، جرّب بعد قليل.' }, 429)
    console.error(e)
    return json({ error: 'تعذّر فهم الملاحظة، أعد المحاولة.' }, 500)
  }
})
