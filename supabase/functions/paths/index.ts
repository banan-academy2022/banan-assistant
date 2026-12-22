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
class UserError extends Error {}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const ROUND = 8, MAX_FAILS = 3
const PLAY = ['easy', 'medium', 'hard']
const NAMES: Record<string, string> = { easy: 'السهل', medium: 'المتوسط', hard: 'التحدي' }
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
    const { data: st } = await db.from('students').select('id, status, class_id').eq('id', acc.student_id).single()
    if (!st || st.status !== 'active') throw new UserError('الحساب غير مفعّل.')
    const sid = st.id as number
    const b = await req.json()

    // ما فُتح لصف الطالب، وفيه محتوى معتمد يكفي
    const { data: pc } = st.class_id ? await db.from('path_class').select('station_id, levels, aloud_secs, aloud_extra, free').eq('class_id', st.class_id) : { data: [] }
    const openIds = (pc ?? []).filter((x) => x.levels.length).map((x) => x.station_id as number)
    if (!openIds.length) { if (b.action === 'list') return json({ units: [], tasks: [] }); throw new UserError('هذا القسم لم يُفتح بعد.') }
    const [{ data: sts }, { data: ready }] = await Promise.all([
      db.from('path_stations').select('id, unit_id, title, sort, learn_ok, aloud').in('id', openIds),
      db.rpc('path_ready', { p_stations: openIds }),
    ])
    const count = (s: number, l: string) => Number((ready ?? []).find((r: { station_id: number; level: string; n: number }) => r.station_id === s && r.level === l)?.n ?? 0)
    const levelsOf = (s: { id: number; learn_ok: boolean; aloud: unknown }) => ((pc ?? []).find((x) => x.station_id === s.id)?.levels ?? [])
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
      return json({ tasks, units: (us ?? []).map((un: any) => {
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
          const pick = shuffle((c ?? []).filter((x) => !ss.twin_ids.includes(x.id)))[0]
          if (pick) { patch.twin_ids = [...ss.twin_ids, pick.id]; tw = { ...publicItem(pick as Item), twin: true } }
        }
        await db.from('path_sessions').update(patch).eq('id', ss.id)
        if (ss.level === 'quiz') return json({ saved: true }) // الكويز: لا نكشف الصواب والخطأ
        return json({ ok: r.ok, why: r.ok ? '' : r.why, explain: it!.body.explain ?? '', solution: solution(it as Item), twin: tw })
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
      if (!open.includes('aloud')) throw new UserError('هذا المستوى لم يُفتح بعد.')
      if (!free && open.includes('learn') && !pr?.learned) throw new UserError('اقرأ النص في «فهم الفكرة» أولًا.')
      const a = s.aloud as { title: string; text: string; secs: number }
      const cl = (pc ?? []).find((x) => x.station_id === s.id)!
      const limit = Number(cl.aloud_extra?.[String(sid)] ?? cl.aloud_secs ?? a.secs)
      const { data: row } = await db.from('path_aloud').select('*').eq('student_id', sid).eq('station_id', s.id).maybeSingle()
      if (b.action === 'aloud') return json({ title: a.title, text: a.text, limit, tries: row?.tries ?? 0, status: row?.status ?? null, feedback: row?.feedback ?? null,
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
      if (!open.includes(lv) || (!PLAY.includes(lv) && lv !== 'quiz')) throw new UserError('هذا المستوى لم يُفتح بعد.')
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
      if (lv !== 'quiz') {
        // الأسئلة التي لم تظهر في الجولة السابقة أولًا
        chosen = [...chosen.filter((x) => !seen.has(x.id)), ...chosen.filter((x) => seen.has(x.id))]
        // مراجعة: سؤالان من أقسام سابقة في الوحدة نفسها جمع فيها الطالب نجومًا
        const { data: prev } = await db.from('path_stations').select('id').eq('unit_id', s.unit_id).lt('sort', s.sort).is('passage', null)
        const { data: got } = prev?.length ? await db.from('path_progress').select('station_id, stars').eq('student_id', sid).in('station_id', prev.map((x) => x.id)) : { data: [] }
        const back = (got ?? []).filter((x) => Number(x.stars?.[lv] ?? 0) > 0).map((x) => x.station_id)
        const { data: rev } = back.length && !ps?.passage ? await db.from('path_items').select(cols).in('station_id', back).eq('level', lv).eq('status', 'approved').limit(200) : { data: [] }
        const r = shuffle(rev ?? []).slice(0, 2)
        chosen = [...chosen.slice(0, ROUND - r.length), ...r]
        // نوزّع التمارين التفاعلية بين أسئلة الاختيار
        const act = shuffle(chosen.filter((x) => !['choice', 'tf'].includes(x.kind))), txt = shuffle(chosen.filter((x) => ['choice', 'tf'].includes(x.kind)))
        const mix: typeof chosen = [], step = act.length ? Math.max(1, Math.floor(txt.length / act.length)) : 99
        while (act.length || txt.length) { mix.push(...txt.splice(0, step)); if (act.length) mix.push(act.shift()!) }
        chosen = mix
      }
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
