// ✍️ التعبير المتدرّج للطالب: ما فتحته المعلمة فقط. افهم ← تدرّب ← اكتب، والتصحيح للمعلمة (لا ذكاء اصطناعي)، ولا علامة رقمية تظهر للطالب.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { check, publicItem, solution } from './check.ts'
import type { Item } from './check.ts'

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
// حساب المعاينة: تفتحه الإدارة لترى صفحة الصف كما يراها طلابه. غير مفعّل، فلا يدخل القوائم ولا العلامات
const PREVIEW = /^طالب افتراضي/
class UserError extends Error {}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const PASS = 0.75
const words = (t: string) => t.split(/\s+/).filter((w) => /[\u0621-\u064A]/.test(w)).length
interface Field { k: string; label: string; min: number; start?: string }
// deno-lint-ignore no-explicit-any
interface Station { id: number; stage: number; title: string; goal: string; content: { cards: unknown[]; items: any[]; write: { prompt: string; topics?: string[]; carry?: string[]; fields: Field[]; model: unknown[]; rubric: { k: string; t: string }[] } } }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    if (!jwt) throw new UserError('سجّل الدخول أولًا.')
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: u } = await db.auth.getUser(jwt)
    if (!u?.user) throw new UserError('انتهت الجلسة، سجّل الدخول من جديد.')
    const { data: acc } = await db.from('student_accounts').select('student_id').eq('user_id', u.user.id).maybeSingle()
    if (!acc) throw new UserError('هذا الحساب ليس حساب طالب.')
    const { data: st } = await db.from('students').select('id, status, full_name, class_id').eq('id', acc.student_id).single()
    if (!st || (st.status !== 'active' && !PREVIEW.test(st.full_name))) throw new UserError('الحساب غير مفعّل.')
    const sid = st.id as number, b = await req.json()
    const { data: q } = await db.rpc('track_steps', { p_student: sid, p_track: 'write' }).maybeSingle() as { data: { seq: boolean; steps: string[] } | null }
    const open = q?.seq ? q.steps.map(Number) : []
    const { data: sts } = open.length ? await db.from('write_stations').select('*').in('id', open).eq('ok', true).order('id') : { data: [] }
    const { data: ws } = await db.from('write_work').select('*').eq('student_id', sid).order('station')
    const work = (n: number) => (ws ?? []).find((w) => w.station === n)
    if (b.action === 'list') return json({ stations: ((sts ?? []) as Station[]).map((s) => { const w = work(s.id); return { id: s.id, title: s.title, goal: s.goal, status: w?.status ?? 'new', learned: !!w?.learned, passed: !!w?.passed_at } }) })

    const s = ((sts ?? []) as Station[]).find((x) => x.id === Math.round(Number(b.station)))
    if (!s) throw new UserError('هذه المحطة غير مفتوحة لك الآن.')
    const w = work(s.id), W = s.content.write
    const put = async (patch: Record<string, unknown>) => {
      const { error } = await db.from('write_work').upsert({ student_id: sid, station: s.id, class_id: st.class_id, ...patch, secs: (w?.secs ?? 0) + Math.min(900, Math.max(0, Math.round(Number(b.secs) || 0))), updated_at: new Date().toISOString() }, { onConflict: 'student_id,station' })
      if (error) throw error
    }
    // القطع التي كتبها في محطات سابقة، والموضوع الذي اختاره
    const carry = (W.carry ?? []).map((k) => ({ k, t: String([...(ws ?? [])].reverse().find((x) => x.station < s.id && x.parts?.[k])?.parts[k] ?? '') }))
    const topic = w?.topic ?? (W.carry ? (ws ?? []).find((x) => x.station === 4)?.topic ?? null : null)

    if (b.action === 'get') return json({
      id: s.id, title: s.title, goal: s.goal, cards: s.content.cards, write: W, carry, topic,
      learned: !!w?.learned, passed: !!w?.passed_at, status: w?.status ?? 'draft', parts: w?.parts ?? {}, note: w?.status === 'sent' ? null : w?.note ?? null,
      marks: ['ok', 'redo'].includes(w?.status) ? w!.marks : null,
    })
    if (b.action === 'learned') { await put({ learned: true }); return json({ ok: true }) }
    if (b.action === 'begin') {
      if (!w?.learned) throw new UserError('ابدأ ببطاقات «افهم».')
      await put({ answers: {}, rounds: (w.rounds ?? 0) + 1 })
      const its = s.content.items.map((x) => publicItem(x as Item))
      return json({ items: its.map((x) => ({ x, r: Math.random() })).sort((a, z) => a.r - z.r).map((y) => y.x) })
    }
    if (b.action === 'answer') {
      const it = s.content.items.find((x) => x.id === Math.round(Number(b.item)))
      if (!it || !w) throw new UserError('سؤال غير معروف.')
      const r = check(it as Item, b.value), answers = { ...(w.answers ?? {}) } as Record<string, boolean>
      if (!(it.id in answers)) { answers[it.id] = r.ok; await put({ answers }) }
      return json({ ok: r.ok, why: '', explain: it.body.explain ?? '', solution: solution(it as Item) })
    }
    if (b.action === 'finish') {
      const a = (w?.answers ?? {}) as Record<string, boolean>, n = s.content.items.length
      if (s.content.items.some((x) => !(x.id in a))) throw new UserError('بقيت أسئلة لم تجب عنها.')
      const passed = s.content.items.filter((x) => a[x.id]).length / n >= PASS
      if (passed && !w!.passed_at) await put({ passed_at: new Date().toISOString() })
      return json({ passed: passed || !!w!.passed_at, now: passed })
    }
    if (b.action === 'save' || b.action === 'send') {
      if (!w?.passed_at) throw new UserError('أنهِ التدريب أولًا، ثم اكتب.')
      if (w.status === 'sent') throw new UserError('كتابتك عند معلمتك. انتظر رأيها.')
      if (w.status === 'ok') throw new UserError('اعتمدت معلمتك كتابتك في هذه المحطة.')
      const parts = Object.fromEntries(W.fields.map((f) => [f.k, String(b.parts?.[f.k] ?? '').trim().slice(0, 3000)]))
      const tp = W.topics ? (String(b.topic ?? '').trim().slice(0, 80) || null) : null
      if (b.action === 'save') { await put({ parts, topic: tp }); return json({ ok: true }) }
      if (W.topics && !tp) throw new UserError('اختر موضوعًا أولًا.')
      const lost = carry.find((c) => !c.t)
      if (lost) throw new UserError('أكمل كتابتك في المحطات السابقة أولًا، فهذه المحطة تبني عليها.')
      const short = W.fields.find((f) => words(parts[f.k]) < f.min)
      if (short) throw new UserError(`«${short.label}» قصيرة. اكتب ${short.min} كلمات على الأقل.`.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]))
      await put({ parts, topic: tp, status: 'sent', sent_at: new Date().toISOString(), tries: (w.tries ?? 0) + 1, reviewed_at: null, reviewed_by: null })
      return json({ ok: true })
    }
    throw new UserError('طلب غير معروف.')
  } catch (e) {
    if (!(e instanceof UserError)) console.error(e)
    return json({ error: e instanceof UserError ? e.message : 'حدث خطأ، أعد المحاولة.' }, 400)
  }
})
