// ✍️ القراءة والإملاء للطلاب: الدرجات المفتوحة يختارها المعلم لكل صف، والطالب يبدأ بامتحان تحديد المستوى فتُفتح له درجته تلقائيًا.
// البنك نسخة من src/features/spelling/bank.ts — الخادم يصحّح كل إجابة بنفسه ويصنّف نوع الخطأ.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { ITEM, MAX_STAGE, PLACEMENT_STAGES, STAGES, judge, stageOfItem, starsOf } from './bank.ts'
import type { Cat } from './bank.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
// حساب المعاينة: تفتحه الإدارة لترى صفحة الصف كما يراها طلابه. غير مفعّل، فلا يدخل القوائم ولا العلامات
const PREVIEW = /^طالب افتراضي/
class UserError extends Error {}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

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
    const sid = st.id as number
    const b = await req.json()

    const load = async () => {
      const { data } = await db.from('sp_progress').select('stars, errors, place, placed_at').eq('student_id', sid).maybeSingle()
      return data ?? { stars: {} as Record<string, number>, errors: {} as Record<string, number>, place: null as number | null, placed_at: null }
    }
    const classCfg = async () => {
      const { data } = st.class_id ? await db.from('sp_class').select('open, round_size, pass_pct, placement').eq('class_id', st.class_id).maybeSingle() : { data: null }
      return { open: ((data?.open ?? []) as number[]).filter((n) => n >= 1 && n <= MAX_STAGE), size: Number(data?.round_size ?? 10), pass: Number(data?.pass_pct ?? 85), placement: data?.placement ?? true }
    }
    const tasksOf = async () => {
      if (!st.class_id) return []
      const { data: ts } = await db.from('sp_tasks').select('id, stage, rounds, min_stars, student_ids, due_at, note, created_at').eq('class_id', st.class_id).eq('active', true).order('created_at')
      const mine = (ts ?? []).filter((t) => (!t.student_ids || (t.student_ids as number[]).includes(sid)) && (!t.due_at || new Date(t.due_at).getTime() > Date.now()))
      if (!mine.length) return []
      const since = mine.reduce((a, t) => (t.created_at < a ? t.created_at : a), mine[0].created_at)
      const { data: ss } = await db.from('sp_sessions').select('stage, stars, created_at').eq('student_id', sid).gte('created_at', since)
      return mine.map((t) => ({ id: t.id, stage: t.stage, rounds: t.rounds, minStars: t.min_stars, dueAt: t.due_at, note: t.note,
        done: Math.min(t.rounds, (ss ?? []).filter((x) => x.stage === t.stage && x.created_at >= t.created_at && x.stars >= t.min_stars).length) }))
    }
    /** الدرجات المتاحة للطالب: ما فتحته المعلمة + درجته من تحديد المستوى + درجات المهام */
    const openFor = (cfg: Awaited<ReturnType<typeof classCfg>>, p: Awaited<ReturnType<typeof load>>, tasks: { stage: number }[]) =>
      [...new Set([...cfg.open, ...(p.place && p.place <= MAX_STAGE ? [p.place] : []), ...tasks.map((t) => t.stage)])].sort((x, y) => x - y)

    if (b.action === 'get') {
      const [p, cfg, tasks] = await Promise.all([load(), classCfg(), tasksOf()])
      const { data: recent } = await db.from('sp_sessions').select('stage, correct, total, passed, stars, created_at').eq('student_id', sid).order('created_at', { ascending: false }).limit(5)
      return json({ stars: p.stars, errors: p.errors, place: p.place, placed: !!p.placed_at, needPlacement: cfg.placement && !p.placed_at, open: openFor(cfg, p, tasks), size: cfg.size, pass: cfg.pass, tasks, recent: recent ?? [] })
    }

    if (b.action === 'finish') {
      const [p, cfg, tasks] = await Promise.all([load(), classCfg(), tasksOf()])
      const stage = Math.round(Number(b.stage))
      const ans = (Array.isArray(b.ans) ? b.ans : []).slice(0, 30) as { id: string; given: unknown }[]
      const placement = stage === 0
      if (placement) {
        if (p.placed_at) throw new UserError('أنهيت امتحان تحديد المستوى من قبل.')
        if (ans.length < PLACEMENT_STAGES.length) throw new UserError('الامتحان غير مكتمل.')
      } else {
        if (!(stage >= 1 && stage <= MAX_STAGE)) throw new UserError('درجة غير معروفة.')
        if (!openFor(cfg, p, tasks).includes(stage)) throw new UserError('هذه الدرجة مقفلة، تفتحها المعلمة.')
        if (ans.length < Math.min(cfg.size, STAGES[stage - 1].items.length)) throw new UserError('الجولة غير مكتملة.')
      }
      const seen = new Set<string>()
      const res: { id: string; ok: boolean; right: string; cats: Cat[] }[] = []
      const errs: Record<string, number> = {}
      const wrong: { id: string; given: unknown }[] = []
      for (const a of ans) {
        const it = ITEM.get(String(a.id)); const sn = stageOfItem(String(a.id))
        if (!it || seen.has(a.id)) continue
        if (placement ? !PLACEMENT_STAGES.includes(sn) : sn !== stage) continue
        seen.add(a.id)
        const j = judge(it, a.given, STAGES[sn - 1].cat)
        res.push({ id: a.id, ok: j.ok, right: j.right, cats: j.cats })
        if (!j.ok) { wrong.push({ id: a.id, given: typeof a.given === 'string' ? a.given.slice(0, 200) : a.given }); for (const c of j.cats) errs[c] = (errs[c] ?? 0) + 1 }
      }
      if (!res.length) throw new UserError('لم تصل إجابات صالحة.')
      const correct = res.filter((r) => r.ok).length, total = res.length
      const stars = placement ? 0 : starsOf(correct, total, cfg.pass)
      const passed = placement ? true : stars > 0
      await db.from('sp_sessions').insert({ student_id: sid, stage, correct, total, passed, stars, errors: errs, wrong })
      const allErr = { ...(p.errors as Record<string, number>) }
      for (const [k, v] of Object.entries(errs)) allErr[k] = (allErr[k] ?? 0) + v
      const st2 = { ...(p.stars as Record<string, number>) }
      let place = p.place as number | null
      if (placement) { // أول درجة أخطأ فيها = درجة البداية
        const firstWrong = PLACEMENT_STAGES.find((n) => res.some((r) => stageOfItem(r.id) === n && !r.ok))
        place = firstWrong ?? MAX_STAGE
      } else if (stars > (st2[String(stage)] ?? 0)) st2[String(stage)] = stars
      // بعد إتقان درجة التحديد ننقله تلقائيًا إلى التالية التي أخطأ فيها
      if (!placement && passed && place === stage) place = Math.min(MAX_STAGE, stage + 1)
      await db.from('sp_progress').upsert({ student_id: sid, stars: st2, errors: allErr, place, ...(placement ? { placed_at: new Date().toISOString() } : {}), updated_at: new Date().toISOString() })
      return json({ correct, total, stars, passed, place, res, errs, up: !placement && passed && !((p.stars as Record<string, number>)[String(stage)] > 0) })
    }
    throw new UserError('طلب غير معروف.')
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'حدث خطأ، أعد المحاولة.'
    if (!(e instanceof UserError)) console.error(e)
    return json({ error: msg }, 400)
  }
})
