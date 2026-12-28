// مسارات بنان للطلاب: المحطات المفتوحة للصف، بطاقات الفهم، الجولات بالنجوم، وكويز القسم.
// الأسئلة تصل للطالب بلا إجابات، والتصحيح هنا. لا تصل للطالب أي علامة رقمية. لا يظهر إلا ما اعتمدته الإدارة وفتحته المعلمة.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { check, publicItem, solution } from './check.ts'
import type { Item } from './check.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
// حساب المعاينة: تفتحه الإدارة لترى صفحة الصف كما يراها طلابه. غير مفعّل، فلا يدخل القوائم ولا العلامات
const PREVIEW = /^طالب افتراضي/
class UserError extends Error {}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const ROUND = 8, MAX_FAILS = 3
const PLAY = ['easy', 'medium', 'hard']
const NAMES: Record<string, string> = { easy: 'السهل', medium: 'المتوسط', hard: 'التحدي', support: 'جولة الدعم', champ: 'تحدي الأبطال' }
const day = (d: string | Date) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Asia/Hebron' })
const shuffle = <T>(a: T[]): T[] => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }
const sum = (s: Record<string, number> | null | undefined) => PLAY.reduce((a, k) => a + Number(s?.[k] ?? 0), 0)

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

    // طلاب التجربة: مهمة اليوم تنزل من الإدارة أو من المحرّك حسب الأداء
    const { data: pilot } = await db.from('pilot_students').select('student_id').eq('student_id', sid).eq('active', true).maybeSingle()
    if (String(b.action).startsWith('pilot_')) {
      if (!pilot) return json({ ok: true })
      if (b.action === 'pilot_feel') {
        if (!['easy', 'ok', 'hard'].includes(b.feel)) throw new UserError('طلب غير معروف.')
        await db.from('pilot_tasks').update({ feel: b.feel, feel_at: new Date().toISOString() }).eq('id', Math.round(Number(b.task))).eq('student_id', sid)
        return json({ ok: true })
      }
      if (b.action === 'pilot_tick') { // «أنجزته»: واجب من الإدارة أو واجب ورقي من المعلمة، ويمكن التراجع
        const id = Math.round(Number(b.id)), at = b.off ? null : new Date().toISOString()
        if (b.hw) {
          const { data: h } = await db.from('homework').select('id, classes(grade_level)').eq('id', id).eq('status', 'active').maybeSingle()
          const { data: c } = await db.from('classes').select('grade_level').eq('id', st.class_id).maybeSingle()
          // deno-lint-ignore no-explicit-any
          if (!h || (h as any).classes?.grade_level !== c?.grade_level) throw new UserError('واجب غير معروف.')
          if (at) await db.from('homework_done').upsert({ homework_id: id, student_id: sid, done_at: at }); else await db.from('homework_done').delete().eq('homework_id', id).eq('student_id', sid)
        } else await db.from('pilot_tasks').update({ ticked_at: at }).eq('id', id).eq('student_id', sid).eq('kind', 'homework')
        return json({ ok: true })
      }
      if (b.action === 'pilot_issue') {
        const body = String(b.text ?? '').trim().slice(0, 500), source = b.auto ? 'auto' : 'student'
        if (body.length < 2) throw new UserError('اكتب المشكلة أولًا.')
        const { data: old } = await db.from('pilot_issues').select('id, body').eq('student_id', sid).eq('source', source).gte('created_at', new Date(Date.now() - 86400_000).toISOString())
        if ((old ?? []).length < 20 && !(b.auto && old?.some((x) => x.body === body))) await db.from('pilot_issues').insert({ student_id: sid, source, body, place: String(b.place ?? '').slice(0, 120) || null })
        return json({ ok: true })
      }
    }
    type PT = { id: number; day: string; kind: string; station_id: number | null; level: string | null; feel: string | null; done_at: string | null; title: string | null; auto?: boolean; step?: string | null; mins?: number; shown?: boolean }
    let mineT: PT[] = []
    if (pilot && ['list', 'start'].includes(b.action)) {
      const now = new Date(), t0 = day(now), from = day(new Date(now.getTime() - 14 * 86400_000))
      if (b.action === 'list') { const { error } = await db.rpc('pilot_fill', { p_student: sid }); if (error) console.error('pilot_fill', error.message) }
      const { data } = await db.rpc('pilot_state', { p_students: [sid], p_from: from, p_to: t0 }); mineT = (data ?? []) as PT[]
      if (b.action === 'list') { const { data: dv } = await db.rpc('day_view', { p_student: sid, p_day: t0 }); for (const t of mineT) { const v = (dv ?? []).find((x: { id: number }) => x.id === t.id); if (v) { t.mins = v.mins; t.shown = v.shown } } }
      const gen = mineT.filter((t) => t.kind === 'mental' || t.kind === 'lit' || t.kind === 'write' || t.kind === 'talk').map((t) => t.id)
      if (gen.length) { const { data: sp } = await db.from('pilot_tasks').select('id, step').in('id', gen); for (const t of mineT) t.step = sp?.find((x) => x.id === t.id)?.step ?? null }
    }

    // ما فُتح لصف الطالب، وفيه محتوى معتمد يكفي
    const { data: pc } = st.class_id ? await db.from('path_class').select('station_id, levels, aloud_secs, aloud_extra, free').eq('class_id', st.class_id) : { data: [] }
    const openIds = (pc ?? []).filter((x) => x.levels.length).map((x) => x.station_id as number)
    // تقدّم الطالب: أيام أسبوعه، وكم خطوة أنجز في كل مهارة (خطوات لا علامات)
    let prog: { week: { day: string; n: number; done: number }[]; skills: { k: string; done: number; total: number }[] } | null = null
    if (pilot && b.action === 'list') {
      const t0 = new Date(day(new Date()) + 'T12:00:00Z'), sat = new Date(t0.getTime() - ((t0.getUTCDay() + 1) % 7) * 86400_000)
      const week = [0, 2, 3, 4, 5].map((i) => new Date(sat.getTime() + i * 86400_000).toISOString().slice(0, 10)).map((d) => { const l = mineT.filter((t) => t.day === d && t.shown !== false), g = new Map<string, boolean>(); for (const t of l) { const k = t.kind === 'path' ? `p${t.station_id}` : `t${t.id}`; g.set(k, (g.get(k) ?? true) && !!t.done_at) } return { day: d, n: g.size, done: [...g.values()].filter(Boolean).length } })
      const [mm, ws, wa, tc, ta, tw] = await Promise.all([
        db.from('mm_progress').select('stars').eq('student_id', sid).maybeSingle(), db.from('write_stations').select('id').order('id'), db.from('write_work').select('station, status').eq('student_id', sid),
        db.from('talk_class').select('active').eq('class_id', st.class_id).maybeSingle(), db.from('talk_steps').select('id').eq('ok', true), db.from('talk_work').select('step, done_at').eq('student_id', sid)])
      const stars = (mm.data?.stars ?? {}) as Record<string, number>, M = [1, 2, 3, 4, 5, 6, 7, 8, 9, 14, 15, 16, 17, 18], { data: wq } = await db.rpc('track_steps', { p_student: sid, p_track: 'write' }).maybeSingle() as { data: { seq: boolean } | null }
      prog = { week, skills: [{ k: 'mental', done: M.filter((x) => Number(stars[x] ?? 0) > 0).length, total: M.length },
        ...(wq?.seq ? [{ k: 'write', done: (wa.data ?? []).filter((x) => x.status === 'sent' || x.status === 'ok').length, total: (ws.data ?? []).length }] : []),
        ...(tc.data?.active ? [{ k: 'talk', done: (tw.data ?? []).filter((x) => x.done_at).length, total: (ta.data ?? []).length }] : [])] }
    }
    const pilotOut = (ok: (t: PT) => number | null) => pilot ? {
      prog,
      // ما يتسع له سقف اليوم فقط، والباقي ينتظر
      tasks: mineT.filter((t) => !t.done_at && t.shown !== false).map((t) => ({ id: t.id, kind: t.kind, title: t.title, step: t.step ?? null, mins: t.mins ?? null, station: t.station_id, unit: ok(t), level: t.level, exam: t.level === 'review' || (t.kind === 'homework' && !!t.auto), due: t.day, late: t.day < day(new Date()) })).filter((t) => t.kind !== 'path' || t.unit),
      ask: mineT.filter((t) => t.done_at && !t.feel && t.level !== 'learn' && t.kind !== 'homework' && t.day >= day(new Date(Date.now() - 3 * 86400_000))).slice(-1).map((t) => ({ id: t.id, kind: t.kind, step: t.step ?? null, station: t.station_id, unit: ok(t), level: t.level })),
      done: mineT.filter((t) => t.done_at && (t.day === day(new Date()) || day(t.done_at) === day(new Date()))).map((t) => ({ id: t.id, kind: t.kind, step: t.step ?? null, title: t.title, station: t.station_id, unit: ok(t), level: t.level })),
    } : null
    if (!openIds.length) { if (b.action === 'list') return json({ units: [], tasks: [], pilot: pilotOut(() => null) }); throw new UserError('هذا القسم لم يُفتح بعد.') }
    const [{ data: sts }, { data: ready }] = await Promise.all([
      db.from('path_stations').select('id, unit_id, title, sort, learn_ok, aloud').in('id', openIds),
      db.rpc('path_ready', { p_stations: openIds }),
    ])
    const count = (s: number, l: string) => Number((ready ?? []).find((r: { station_id: number; level: string; n: number }) => r.station_id === s && r.level === l)?.n ?? 0)
    // طالب التجربة لا يسبق الصف: يعيد ما نزل له من قبل فقط، ولا يفتح غيره
    const { data: given } = pilot ? await db.from('pilot_tasks').select('station_id, level').eq('student_id', sid).eq('kind', 'path').eq('active', true).lte('day', day(new Date())) : { data: null }
    const allowed = given ? new Set(given.map((t) => `${t.station_id}-${t.level}`)) : null
    const levelsOf = (s: { id: number; learn_ok: boolean; aloud: unknown }) => ((pc ?? []).find((x) => x.station_id === s.id)?.levels ?? [])
      .filter((l: string) => !allowed || allowed.has(`${s.id}-${l}`))
      .filter((l: string) => (l === 'learn' ? s.learn_ok : l === 'aloud' ? !!s.aloud && s.learn_ok : count(s.id, l) >= (l === 'quiz' ? 3 : 5))) as string[]

    if (b.action === 'list') {
      const unitIds = [...new Set((sts ?? []).map((s) => s.unit_id))]
      const { data: mates } = await db.from('students').select('id').eq('class_id', st.class_id).eq('status', 'active')
      const [{ data: us }, { data: all }, { data: pr }, { data: qz }, { data: al }] = await Promise.all([
        db.from('path_units').select('id, title, lang, sort, subjects(name)').in('id', unitIds).order('sort'),
        db.from('path_stations').select('id, unit_id, title, sort, has_aloud:aloud->>secs').in('unit_id', unitIds).order('sort'),
        db.from('path_progress').select('student_id, station_id, stars, learned').in('student_id', (mates ?? []).map((m) => m.id)),
        db.from('path_sessions').select('station_id, status').eq('student_id', sid).eq('level', 'quiz'),
        db.from('path_aloud').select('station_id, status').eq('student_id', sid),
      ])
      const n = Math.max(1, (mates ?? []).length)
      const { data: tk } = await db.from('path_tasks').select('id, station_id, level, student_ids, due_date').eq('class_id', st.class_id).eq('active', true).in('station_id', openIds).order('due_date')
      const mineP = (s: number) => (pr ?? []).find((x) => x.student_id === sid && x.station_id === s)
      const finished = (s: number, l: string) => l === 'learn' ? !!mineP(s)?.learned : l === 'aloud' ? ['sent', 'ok'].includes((al ?? []).find((x) => x.station_id === s)?.status ?? '')
        : l === 'quiz' ? (qz ?? []).some((x) => x.station_id === s && x.status === 'done') : Number(mineP(s)?.stars?.[l] ?? 0) > 0
      const redo = (s: number, l: string) => l === 'aloud' && (al ?? []).some((x) => x.station_id === s && x.status === 'redo')
      const tasks = (tk ?? []).filter((t) => (!t.student_ids || t.student_ids.includes(sid)) && !finished(t.station_id, t.level) && levelsOf((sts ?? []).find((x) => x.id === t.station_id)!).includes(t.level))
        .map((t) => ({ id: t.id, station: t.station_id, unit: (sts ?? []).find((x) => x.id === t.station_id)!.unit_id, level: t.level, due: t.due_date, late: t.due_date < day(new Date()), redo: redo(t.station_id, t.level) }))
      // قراءة أعادتها المعلمة: تظهر في «مهام اليوم» حتى لو لم تكن مهمة
      for (const a of al ?? []) {
        const s = (sts ?? []).find((x) => x.id === a.station_id)
        if (a.status === 'redo' && s && levelsOf(s).includes('aloud') && !tasks.some((t) => t.station === s.id && t.level === 'aloud')) tasks.push({ id: -s.id, station: s.id, unit: s.unit_id, level: 'aloud', due: day(new Date()), late: false, redo: true })
      }
      // deno-lint-ignore no-explicit-any
      const unitOf = (t: PT) => (sts ?? []).find((x) => x.id === t.station_id)?.unit_id ?? null
      return json({ tasks, pilot: pilotOut(unitOf), units: (us ?? []).map((un: any) => {
        const mine = (all ?? []).filter((s) => s.unit_id === un.id)
        const ids = new Set(mine.map((s) => s.id))
        return {
          id: un.id, title: un.title, lang: un.lang, subject: un.subjects?.name ?? '',
          classStars: (pr ?? []).filter((p) => ids.has(p.station_id)).reduce((a, p) => a + sum(p.stars), 0),
          goal: Math.max(20, Math.round((n * mine.length * 9 * 0.6) / 10) * 10),
          stations: mine.map((s) => {
            const o = (sts ?? []).find((x) => x.id === s.id), p = (pr ?? []).find((x) => x.student_id === sid && x.station_id === s.id)
            return { id: s.id, title: s.title, levels: o ? levelsOf(o) : [], stars: p?.stars ?? {}, learned: !!p?.learned, quiz: (qz ?? []).find((q) => q.station_id === s.id)?.status ?? null,
              hasAloud: !!s.has_aloud, free: !!(pc ?? []).find((x) => x.station_id === s.id)?.free, aloud: (al ?? []).find((q) => q.station_id === s.id)?.status ?? null }
          }),
        }
      }) })
    }

    // جولة قائمة: إجابة سؤال أو إنهاء
    if (b.action === 'answer' || b.action === 'finish') {
      const { data: ss } = await db.from('path_sessions').select('*').eq('id', Math.round(Number(b.session))).eq('student_id', sid).eq('status', 'open').maybeSingle()
      if (!ss) throw new UserError('انتهت هذه الجولة. ارجع إلى الخريطة وابدأ من جديد.')
      const answers = { ...(ss.answers ?? {}) } as Record<string, { ok: boolean; v: unknown }>

      if (b.action === 'answer') {
        const iid = Math.round(Number(b.item)), main = ss.item_ids.includes(iid), twin = ss.twin_ids.includes(iid)
        if (!main && !twin) throw new UserError('سؤال غير معروف.')
        const { data: it } = await db.from('path_items').select('id, station_id, level, kind, concept, body').eq('id', iid).single()
        const r = check(it as Item, b.value)
        const first = !answers[iid]
        if (first) answers[iid] = { ok: r.ok, v: b.value ?? null }
        const patch: Record<string, unknown> = { answers }
        let tw = null
        // الغلط له علاج: سؤال شبيه بالفكرة نفسها يعود بعد قليل (اثنان على الأكثر، ولا يؤثر في النجوم)
        if (first && main && !r.ok && ss.level !== 'quiz' && ss.twin_ids.length < 2) {
          const { data: c } = await db.from('path_items').select('id, station_id, level, kind, concept, body').eq('station_id', it!.station_id).eq('level', 'twin').eq('status', 'approved').eq('concept', it!.concept)
          const pick = shuffle((c ?? []).filter((x) => !ss.twin_ids.includes(x.id) && !ss.item_ids.includes(x.id)))[0]
          if (pick) { patch.twin_ids = [...ss.twin_ids, pick.id]; tw = { ...publicItem(pick as Item), twin: true } }
        }
        // ورقة العمل تتكيّف مرة واحدة بعد السؤال الرابع: كلها صحيحة فباقي الأسئلة أصعب درجة، وصحيح واحد أو أقل فباقيها أسهل. بالصواب لا بالسرعة
        let swap = null
        const seenQ = (ss.item_ids as number[]).filter((x) => answers[x]), rest = (ss.item_ids as number[]).filter((x) => !answers[x])
        if (pilot && first && main && ['easy', 'medium'].includes(ss.level) && seenQ.length === 4 && rest.length >= 2) {
          const { data: cl } = await db.from('class_load').select('simple').eq('class_id', st.class_id).maybeSingle()
          const good = seenQ.filter((x) => answers[x].ok).length, to = good === 4 ? (ss.level === 'easy' ? 'medium' : 'hard') : good <= 1 && ss.level === 'medium' ? 'easy' : null
          if (cl?.simple && to) {
            const { data: hp } = await db.from('path_items').select('id, station_id, level, kind, concept, body').eq('station_id', ss.station_id).eq('level', to).eq('status', 'approved').in('kind', ['choice', 'tf'])
            const got = shuffle(hp ?? []).slice(0, rest.length)
            if (got.length === rest.length) { patch.item_ids = [...seenQ, ...got.map((x) => x.id)]; swap = got.map((x) => publicItem(x as Item)) }
          }
        }
        await db.from('path_sessions').update(patch).eq('id', ss.id)
        if (ss.level === 'quiz') return json({ saved: true }) // الكويز: لا نكشف الصواب والخطأ
        return json({ ok: r.ok, why: r.ok ? '' : r.why, explain: it!.body.explain ?? '', solution: solution(it as Item), twin: tw, swap })
      }

      if (ss.item_ids.some((i: number) => !answers[i])) throw new UserError('بقيت أسئلة لم تجب عنها.')
      const total = ss.item_ids.length, correct = ss.item_ids.filter((i: number) => answers[i].ok).length
      const p = correct / total, stars = ss.level === 'quiz' ? 0 : p >= 1 ? 3 : p >= 0.87 ? 2 : p >= 0.75 ? 1 : 0
      const { data: upd } = await db.from('path_sessions').update({ correct, total, stars, status: 'done', done_at: new Date().toISOString() }).eq('id', ss.id).eq('status', 'open').select('id')
      if (!upd?.length || ss.level === 'quiz') return json({ quiz: ss.level === 'quiz', done: true })
      const { data: pr } = await db.from('path_progress').select('stars, learned').eq('student_id', sid).eq('station_id', ss.station_id).maybeSingle()
      const best = { ...(pr?.stars ?? {}) } as Record<string, number>
      best[ss.level] = Math.max(Number(best[ss.level] ?? 0), stars)
      await db.from('path_progress').upsert({ student_id: sid, station_id: ss.station_id, stars: best, learned: pr?.learned ?? false, updated_at: new Date().toISOString() })
      if (!stars) {
        const { data: f } = await db.from('path_sessions').select('done_at, stars').eq('student_id', sid).eq('station_id', ss.station_id).eq('level', ss.level).eq('status', 'done').gte('created_at', new Date(Date.now() - 40 * 3600_000).toISOString())
        if ((f ?? []).filter((x) => !x.stars && day(x.done_at) === day(new Date())).length === MAX_FAILS) {
          const { data: s } = await db.from('path_stations').select('title, path_units(subject_id)').eq('id', ss.station_id).single()
          const { data: me } = await db.from('students').select('full_name').eq('id', sid).single()
          // deno-lint-ignore no-explicit-any
          const { data: ta } = await db.from('teaching_assignments').select('teacher_id').eq('class_id', st.class_id).eq('subject_id', (s as any)?.path_units?.subject_id).is('end_date', null)
          const ids = [...new Set((ta ?? []).map((x) => x.teacher_id))]
          if (ids.length) await db.from('alerts').insert(ids.map((t) => ({ target_user: t, kind: 'warn', title: '🧭 طالب متعثّر في مسارات بنان', body: `لم ينجح ${me?.full_name ?? 'طالب'} ${MAX_FAILS} مرات اليوم في المستوى ${NAMES[ss.level]} من «${s?.title}». قد يحتاج إلى شرح قصير.` })))
        }
      }
      // فكرة تكرر فيها الخطأ رغم الإعادة: تنبيه لمعلم المادة، مرة في الأسبوع لكل فكرة
      try {
        const { data: er } = await db.rpc('path_errors', { p_students: [sid] })
        // deno-lint-ignore no-explicit-any
        const need = ((er ?? []) as any[]).filter((x) => x.state === 'teacher' && x.station_id === ss.station_id)
        if (need.length) {
          const { data: sx } = await db.from('path_stations').select('title, path_units(subject_id)').eq('id', ss.station_id).single()
          const { data: me } = await db.from('students').select('full_name').eq('id', sid).single()
          // deno-lint-ignore no-explicit-any
          const { data: ta } = await db.from('teaching_assignments').select('teacher_id').eq('class_id', st.class_id).eq('subject_id', (sx as any)?.path_units?.subject_id).is('end_date', null)
          const to = [...new Set((ta ?? []).map((x) => x.teacher_id))], title = '🧭 فكرة تحتاج إلى شرح'
          for (const e of to.length ? need : []) {
            const body = `${me?.full_name}: تكرر الخطأ في «${e.concept}» من درس «${sx?.title}». الأسئلة ونقاط الشرح في «الخطة ومسارات بنان».`
            const { count } = await db.from('alerts').select('id', { count: 'exact', head: true }).eq('title', title).eq('body', body).gte('created_at', new Date(Date.now() - 7 * 86400_000).toISOString())
            if (!count) await db.from('alerts').insert(to.map((t) => ({ target_user: t, kind: 'warn', title, body })))
          }
        }
      } catch (e) { console.error('path alert', (e as Error).message) }
      return json({ stars, best, fixed: ss.twin_ids.filter((i: number) => answers[i]?.ok).length })
    }

    const s = (sts ?? []).find((x) => x.id === Math.round(Number(b.station)))
    if (!s) throw new UserError('هذا القسم لم يُفتح بعد.')
    const open = levelsOf(s), free = !!(pc ?? []).find((x) => x.station_id === s.id)?.free // free: بلا شرط إنجاز ما قبله
    const { data: pr } = await db.from('path_progress').select('stars, learned').eq('student_id', sid).eq('station_id', s.id).maybeSingle()

    if (b.action === 'learn') {
      if (!open.includes('learn')) throw new UserError('هذا المستوى لم يُفتح بعد.')
      const { data } = await db.from('path_stations').select('learn, passage').eq('id', s.id).single()
      return json({ cards: data?.learn ?? [], passage: data?.passage ?? null })
    }
    if (b.action === 'learned') {
      await db.from('path_progress').upsert({ student_id: sid, station_id: s.id, stars: pr?.stars ?? {}, learned: true, updated_at: new Date().toISOString() })
      return json({ ok: true })
    }
    // قراءة جهرية بوقت تحدده المعلمة: التسجيل يتوقف وحده عند انتهاء الوقت، ويُعيد الطالب المحاولة حتى ينهي النص ضمن وقته
    if (String(b.action).startsWith('aloud')) {
      if (PREVIEW.test(st.full_name) && ['aloud_url', 'aloud_done', 'aloud_try', 'aloud_words'].includes(b.action)) throw new UserError('هذا حساب افتراضي للمعاينة، فلا يُرسل منه شيء.')
      if (!open.includes('aloud')) throw new UserError('هذا المستوى لم يُفتح بعد.')
      if (!free && open.includes('learn') && !pr?.learned) throw new UserError('اقرأ النص في «فهم الفكرة» أولًا.')
      const a = s.aloud as { title: string; text: string; secs: number }
      const cl = (pc ?? []).find((x) => x.station_id === s.id)!
      const limit = Number(cl.aloud_extra?.[String(sid)] ?? cl.aloud_secs ?? a.secs)
      const { data: row } = await db.from('path_aloud').select('*').eq('student_id', sid).eq('station_id', s.id).maybeSingle()
      if (b.action === 'aloud_words') { // الكلمات التي ضغط عليها: تراها المعلمة لتراجعها في الحصة
        const max = a.text.split(/\s+/).filter(Boolean).length
        const ws = [...new Set((Array.isArray(b.words) ? b.words : []).map(Number).filter((x: number) => Number.isInteger(x) && x >= 0 && x < max))].slice(0, 300)
        if (ws.length) await db.from('path_word_taps').upsert(ws.map((at) => ({ student_id: sid, station_id: s.id, at })), { onConflict: 'student_id,station_id,at', ignoreDuplicates: true })
        return json({ ok: true })
      }
      // الاستماع قبل التسجيل: للإنجليزي، ولطلاب التجربة أولًا. والمعاني بعد اعتمادها فقط
      const { data: gl } = b.action === 'aloud' && pilot && !/[\u0621-\u064A]/.test(a.text) ? await db.from('path_stations').select('gloss, gloss_ok').eq('id', s.id).single() : { data: null }
      if (b.action === 'aloud') return json({ listen: !!gl, gloss: gl?.gloss_ok ? gl.gloss : [], title: a.title, text: a.text, limit, tries: row?.tries ?? 0, status: row?.status ?? null, feedback: row?.feedback ?? null,
        words: ['ok', 'redo'].includes(row?.status) ? row.errs ?? [] : [], many: row?.status === 'redo' && row.max_errs != null && (row.errs ?? []).length > row.max_errs })
      if (row?.status === 'ok') throw new UserError('اعتمدت معلمتك قراءتك لهذا النص.')
      if (b.action === 'aloud_try') {
        await db.from('path_aloud').upsert({ student_id: sid, station_id: s.id, tries: (row?.tries ?? 0) + 1 }, { onConflict: 'student_id,station_id' })
        return json({ ok: true, limit })
      }
      const secs = Math.round(Number(b.secs))
      if (!(secs > 0) || secs > limit + 3) throw new UserError('تجاوز التسجيل الوقت المحدد. حاول مرة أخرى.')
      if (secs < a.text.split(/\s+/).length / 5) throw new UserError('التسجيل أقصر من أن يكون للنص كاملًا. اقرأ النص كله ثم اضغط «أنهيت القراءة».')
      if (b.action === 'aloud_url') {
        const ext = /mp4|m4a|aac/.test(String(b.mime)) ? 'm4a' : /ogg/.test(String(b.mime)) ? 'ogg' : 'webm'
        const path = `path-${s.id}/${sid}-${Date.now()}.${ext}`
        const { data, error } = await db.storage.from('recordings').createSignedUploadUrl(path)
        if (error) throw error
        return json({ path, token: data.token })
      }
      if (b.action === 'aloud_done') {
        const path = String(b.path)
        if (!path.startsWith(`path-${s.id}/${sid}-`)) throw new UserError('تسجيل غير صالح.')
        const { error } = await db.from('path_aloud').upsert({ student_id: sid, station_id: s.id, tries: Math.max(1, row?.tries ?? 1), path, secs, limit_secs: limit, sent_at: new Date().toISOString(), status: 'sent', reviewed_at: null, errs: null, max_errs: null, feedback: null }, { onConflict: 'student_id,station_id' })
        if (error) throw new UserError('تعذّر حفظ التسجيل، أعد المحاولة.')
        if (row?.path && row.path !== path) await db.storage.from('recordings').remove([row.path]) // نحتفظ بآخر تسجيل فقط
        return json({ ok: true })
      }
    }
    if (b.action === 'start') {
      const lv = String(b.level)
      // جولة الدعم وتحدي الأبطال: لمن نزلت له فقط
      const extra = ['support', 'champ', 'review'].includes(lv)
      if (extra ? !mineT.some((t) => t.station_id === s.id && t.level === lv && !t.done_at) : !open.includes(lv) || (!PLAY.includes(lv) && lv !== 'quiz')) throw new UserError(extra ? 'أنهيت هذه الجولة. ارجع إلى الرئيسية لترى مهمتك التالية.' : 'هذا المستوى لم يُفتح بعد.')
      const i = PLAY.indexOf(lv)
      if (!free && i === 0 && open.includes('learn') && !pr?.learned) throw new UserError('ابدأ ببطاقات «فهم الفكرة».')
      if (!free && i > 0 && open.includes(PLAY[i - 1]) && !(Number(pr?.stars?.[PLAY[i - 1]] ?? 0) > 0)) throw new UserError('خذ نجمة في المستوى السابق أولًا.')
      const cols = 'id, station_id, level, kind, concept, body'
      const { data: ps } = await db.from('path_stations').select('passage').eq('id', s.id).single()
      const pack = async (id: number, ids: number[], done: string[]) => {
        const { data: its } = await db.from('path_items').select(cols).in('id', ids)
        return json({ session: id, level: lv, passage: ps?.passage ?? null, done, items: ids.map((x) => its!.find((y) => y.id === x)!).map((x) => publicItem(x as Item)) })
      }
      if (lv === 'quiz') {
        const { data: old } = await db.from('path_sessions').select('id, status, item_ids, answers').eq('student_id', sid).eq('station_id', s.id).eq('level', 'quiz').maybeSingle()
        if (old?.status === 'done') throw new UserError('سلّمت هذا الكويز من قبل.')
        if (old) return await pack(old.id, old.item_ids, Object.keys(old.answers ?? {}))
      }
      await db.from('path_sessions').update({ status: 'abandoned' }).eq('student_id', sid).eq('status', 'open').neq('level', 'quiz')
      const { data: pool } = await db.from('path_items').select(cols).eq('station_id', s.id).eq('level', lv).eq('status', 'approved')
      const { data: last } = await db.from('path_sessions').select('item_ids').eq('student_id', sid).eq('station_id', s.id).eq('level', lv).order('id', { ascending: false }).limit(1).maybeSingle()
      const seen = new Set<number>(last?.item_ids ?? [])
      let chosen = shuffle(pool ?? [])
      if (lv === 'support') {
        // ٥ أسئلة من السهل والعلاج، تبدأ بالأفكار التي أخطأ فيها في آخر جولاته بهذه المحطة
        const { data: ls } = await db.from('path_sessions').select('item_ids, answers').eq('student_id', sid).eq('station_id', s.id).eq('status', 'done').order('id', { ascending: false }).limit(3)
        const bad = [...new Set((ls ?? []).flatMap((x) => x.item_ids.filter((q: number) => x.answers?.[q]?.ok === false)))]
        const { data: bi } = bad.length ? await db.from('path_items').select('concept').in('id', bad) : { data: [] }
        const weak = new Set((bi ?? []).map((x) => x.concept)), recent = new Set((ls ?? []).flatMap((x) => x.item_ids as number[]))
        const { data: sp } = await db.from('path_items').select(cols).eq('station_id', s.id).in('level', ['easy', 'twin']).eq('status', 'approved')
        const rank = (x: { id: number; concept: string | null }) => (weak.has(x.concept) ? 0 : 2) + (recent.has(x.id) ? 1 : 0)
        chosen = shuffle(sp ?? []).sort((x, y) => rank(x) - rank(y)).slice(0, 5)
      } else if (lv === 'champ') {
        // ٥ أسئلة أعمق: الجديد من أسئلة الأبطال في هذه المحطة، ثم تحدٍّ لم يره منها ومما سبقها في الوحدة
        const { data: hs } = await db.from('path_sessions').select('item_ids').eq('student_id', sid).in('level', ['hard', 'champ']).limit(400)
        const old = new Set((hs ?? []).flatMap((x) => x.item_ids as number[]))
        const { data: before } = ps?.passage ? { data: [] } : await db.from('path_stations').select('id').eq('unit_id', s.unit_id).lt('sort', s.sort).is('passage', null)
        const { data: hp } = await db.from('path_items').select(cols).in('station_id', [s.id, ...(before ?? []).map((x) => x.id)]).in('level', ['hard', 'champ']).eq('status', 'approved')
        const rank = (x: { id: number; level: string; station_id: number }) => (old.has(x.id) ? 4 : 0) + (x.level === 'champ' ? 0 : 1) + (x.station_id === s.id ? 0 : 1)
        chosen = shuffle(hp ?? []).sort((x, y) => rank(x) - rank(y)).slice(0, 5)
      } else if (lv === 'review') {
        // مراجعة للامتحان: ٨ أسئلة من دروس الوحدة التي أخذها، تبدأ بالأفكار التي أخطأ فيها ثم ما لم يره
        const { data: us } = ps?.passage ? { data: [{ id: s.id }] } : await db.from('path_stations').select('id').eq('unit_id', s.unit_id).is('passage', null)
        const { data: hs } = await db.from('path_sessions').select('station_id, item_ids').eq('student_id', sid).eq('status', 'done').in('station_id', (us ?? []).map((x) => x.id)).limit(200)
        const { data: ln } = await db.from('path_progress').select('station_id').eq('student_id', sid).eq('learned', true).in('station_id', (us ?? []).map((x) => x.id))
        const from = [...new Set([s.id, ...(hs ?? []).map((x) => x.station_id), ...(ln ?? []).map((x) => x.station_id)])], old = new Set((hs ?? []).flatMap((x) => x.item_ids as number[]))
        const { data: er } = await db.rpc('path_errors', { p_students: [sid] })
        // deno-lint-ignore no-explicit-any
        const weak = new Set(((er ?? []) as any[]).filter((x) => x.state !== 'fixed').map((x) => `${x.station_id}|${x.concept}`))
        const { data: rp } = await db.from('path_items').select(cols).in('station_id', from).in('level', ['easy', 'medium', 'twin']).eq('status', 'approved').in('kind', ['choice', 'tf'])
        const rank = (x: { id: number; station_id: number; concept: string | null }) => (weak.has(`${x.station_id}|${x.concept}`) ? 0 : 2) + (old.has(x.id) ? 1 : 0)
        chosen = shuffle(rp ?? []).sort((x, y) => rank(x) - rank(y)).slice(0, ROUND)
      } else if (lv !== 'quiz') {
        // الأسئلة التي لم تظهر في الجولة السابقة أولًا
        chosen = [...chosen.filter((x) => !seen.has(x.id)), ...chosen.filter((x) => seen.has(x.id))]
        // مراجعة: سؤالان من أقسام سابقة في الوحدة نفسها جمع فيها الطالب نجومًا
        const { data: prev } = await db.from('path_stations').select('id').eq('unit_id', s.unit_id).lt('sort', s.sort).is('passage', null)
        const { data: got } = prev?.length ? await db.from('path_progress').select('station_id, stars').eq('student_id', sid).in('station_id', prev.map((x) => x.id)) : { data: [] }
        const back = (got ?? []).filter((x) => Number(x.stars?.[lv] ?? 0) > 0).map((x) => x.station_id)
        const { data: rev } = back.length && !ps?.passage ? await db.from('path_items').select(cols).in('station_id', back).eq('level', lv).eq('status', 'approved').limit(200) : { data: [] }
        let r = shuffle(rev ?? []).slice(0, 2)
        // طالب التجربة: السؤالان من الأفكار التي أخطأ فيها ولم تثبت بعد، لا عشوائيًّا
        if (pilot) {
          const { data: er } = await db.rpc('path_errors', { p_students: [sid] })
          const { data: sib } = await db.from('path_stations').select('id').eq('unit_id', s.unit_id).is('passage', null)
          const here = new Set(ps?.passage ? [s.id] : (sib ?? []).map((x) => x.id))
          // deno-lint-ignore no-explicit-any
          const due = ((er ?? []) as any[]).filter((x) => ['retry', 'check'].includes(x.state) && here.has(x.station_id))
          if (due.length) {
            const { data: c } = await db.from('path_items').select(cols).in('station_id', [...new Set(due.map((x) => x.station_id))]).in('level', lv === 'easy' ? ['easy', 'twin'] : ['easy', 'twin', 'medium']).eq('status', 'approved')
            const used = new Set(chosen.slice(0, ROUND).map((x) => x.id)), byIdea = new Map<string, NonNullable<typeof c>[number]>()
            for (const x of shuffle(c ?? [])) { const k = `${x.station_id}|${x.concept}`; if (!used.has(x.id) && !seen.has(x.id) && !byIdea.has(k) && due.some((e) => e.station_id === x.station_id && e.concept === x.concept)) byIdea.set(k, x) }
            const back2 = shuffle([...byIdea.values()]).slice(0, 2)
            if (back2.length) r = back2
          }
        }
        // جولة مرتبة: اختيار وصح/خطأ، ونوع تفاعلي واحد فقط
        if (pilot) {
          const plain = (x: { kind: string }) => ['choice', 'tf'].includes(x.kind), one = shuffle(chosen.filter((x) => !plain(x)))[0]?.kind
          const fit = (x: { kind: string }) => plain(x) || x.kind === one
          const ok = chosen.filter(fit)
          chosen = ok.length >= ROUND - r.length ? ok : [...ok, ...chosen.filter((x) => !fit(x)).slice(0, Math.max(0, 6 - r.length - ok.length))]
        }
        chosen = [...chosen.slice(0, ROUND - r.length), ...r]
        // نوزّع التمارين التفاعلية بين أسئلة الاختيار
        const act = shuffle(chosen.filter((x) => !['choice', 'tf'].includes(x.kind))), txt = shuffle(chosen.filter((x) => ['choice', 'tf'].includes(x.kind)))
        const mix: typeof chosen = [], step = act.length ? Math.max(1, Math.floor(txt.length / act.length)) : 99
        while (act.length || txt.length) { mix.push(...txt.splice(0, step)); if (act.length) mix.push(act.shift()!) }
        chosen = mix
      }
      if (!chosen.length) throw new UserError('لا أسئلة كافية لهذه الجولة.')
      const ids = chosen.map((x) => x.id)
      const { data: ns, error } = await db.from('path_sessions').insert({ student_id: sid, station_id: s.id, level: lv, item_ids: ids }).select('id').single()
      if (error) throw error
      return await pack(ns.id, ids, [])
    }
    throw new UserError('طلب غير معروف.')
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'حدث خطأ، أعد المحاولة.'
    if (!(e instanceof UserError)) console.error(e)
    return json({ error: msg }, 400)
  }
})
