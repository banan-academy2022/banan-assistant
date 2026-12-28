// بنان للطلاب — كل ما يحتاجه الطالب يمر من هنا: مهامه، فتح المهمة، التسليم والتصحيح التلقائي.
// الطالب لا يرى مفاتيح الإجابات أبدًا: الأسئلة تُرسل دونها، والتصحيح يتم هنا.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { grade, publicQuestions, settle, shortItems, toQuestions } from './grade.ts'
import { aiGrade } from './ai.ts'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
// حساب المعاينة: تفتحه الإدارة لترى صفحة الصف كما يراها طلابه. غير مفعّل، فلا يدخل القوائم ولا العلامات
const PREVIEW = /^طالب افتراضي/
class UserError extends Error {}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const GRACE = 2 * 60_000 // دقيقتان بعد الإغلاق لتصل التسليمات المتأخرة قليلًا
// قرار الإدارة: العلامات الرقمية لا تصل للطالب (تبقى عند الطاقم). الطالب يرى ✓/✗ وملاحظة معلمته فقط.
const HIDE_MARKS = true
const todayPS = () => new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 10)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    if (!jwt) throw new UserError('سجّل الدخول أولًا.')
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { data: u } = await db.auth.getUser(jwt)
    if (!u?.user) throw new UserError('انتهت الجلسة، سجّل الدخول من جديد.')
    const { data: acc } = await db.from('student_accounts').select('student_id, username').eq('user_id', u.user.id).maybeSingle()
    if (!acc) throw new UserError('هذا الحساب ليس حساب طالب.')
    const { data: st } = await db.from('students').select('id, full_name, class_id, status, extra_tracks, classes(name, student_tracks)').eq('id', acc.student_id).single()
    if (!st || (st.status !== 'active' && !PREVIEW.test(st.full_name))) throw new UserError('الحساب غير مفعّل.')
    const b = await req.json()
    const sid = st.id as number, view = PREVIEW.test(st.full_name), NOSAVE = 'هذا حساب افتراضي للمعاينة، فلا يُرسل منه شيء.'
    // المسارات: المفعّلة لصف الطالب + المفتوحة له شخصيًا
    // deno-lint-ignore no-explicit-any
    const TRACKS: string[] = [...new Set([...(((st as any).classes?.student_tracks ?? []) as string[]), ...(((st as any).extra_tracks ?? []) as string[])])]
    // وضع التسلسل: ما فتحته الإدارة من المسار يُظهره للطالب
    if (b.action === 'me') for (const t of ['mental', 'lit', 'write']) if (!TRACKS.includes(t)) {
      const { data: q } = await db.rpc('track_steps', { p_student: sid, p_track: t }).maybeSingle() as { data: { seq: boolean; steps: string[] } | null }
      if (q?.seq && q.steps.length) TRACKS.push(t)
    }

    if (b.action === 'me') {
      await db.from('student_accounts').update({ last_login: new Date().toISOString() }).eq('student_id', sid)
      // deno-lint-ignore no-explicit-any
      return json({ id: sid, name: st.full_name, className: (st as any).classes?.name ?? '', username: acc.username, tracks: TRACKS })
    }

    if (b.action === 'list') {
      const { data: links } = await db.from('assignment_students').select('assignment_id').eq('student_id', sid)
      const ids = view ? ((await db.from('assignments').select('id').eq('class_id', st.class_id).order('created_at', { ascending: false }).limit(60)).data ?? []).map((x) => x.id) : (links ?? []).map((l) => l.assignment_id)
      if (!ids.length) return json([])
      const [{ data: as }, { data: subs }] = await Promise.all([
        db.from('assignments').select('id, title, mode, opens_at, closes_at, status, show_results, time_limit_min, subject_id, subjects(name), material_id, generated_materials(kind, format:content->>format)').in('id', ids).order('created_at', { ascending: false }).limit(60),
        db.from('submissions').select('assignment_id, started_at, submitted_at, score, max_score, needs_review').eq('student_id', sid).in('assignment_id', ids),
      ])
      const now = Date.now()
      // deno-lint-ignore no-explicit-any
      return json((as ?? []).map((a: any) => {
        const s = (subs ?? []).find((x) => x.assignment_id === a.id)
        const timeUp = !!(s && !s.submitted_at && a.time_limit_min && Date.parse(s.started_at) + a.time_limit_min * 60_000 + GRACE < now)
        const state = a.status === 'closed' || timeUp || (a.closes_at && Date.parse(a.closes_at) + GRACE < now) ? 'closed' : Date.parse(a.opens_at) > now ? 'upcoming' : 'open'
        return {
          id: a.id, title: a.title, mode: a.mode, opensAt: a.opens_at, closesAt: a.closes_at, timeLimit: a.time_limit_min ?? null, state, subject: a.subjects?.name ?? '', kind: a.generated_materials?.format === 'html' ? 'html' : a.generated_materials?.kind,
          submitted: !!s?.submitted_at, started: !!s, ...(s?.submitted_at && a.show_results && !HIDE_MARKS ? { score: s.score, max: s.max_score, review: s.needs_review } : {}),
        }
      }))
    }

    // الواجبات الورقية: تظهر للطالب فقط إذا الإدارة فعّلتها لصفّه (وإلا للمشرف فقط)
    if (b.action === 'homework') {
      const { data: c } = await db.from('classes').select('hw_to_students, status, grade_level').eq('id', st.class_id).maybeSingle()
      // طلاب التجربة يرون واجبات صفّهم دائمًا، والحساب التجريبي يرى واجبات معلمته التجريبية
      const { data: pilot } = await db.from('pilot_students').select('student_id').eq('student_id', sid).eq('active', true).maybeSingle()
      if (!c?.hw_to_students && !pilot && !view) return json({ on: false, list: [] })
      const classIds = [st.class_id]
      const today = new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 10)
      const { data: hw } = await db.from('homework').select('id, title, details, kind, minutes, due_date, assigned_date, attachment_path, attachment_name, attachment_type, attachments, subjects(name)')
        .in('class_id', classIds).eq('status', 'active').gte('due_date', today).lte('assigned_date', today).order('due_date').limit(40)
      // واجب دفتر قالت المعلمة إنه لم يكتمل: يعود إلى قائمته حتى يكمله (آخر أسبوع)
      const { data: ck } = pilot ? await db.from('homework_checks').select('homework_id, checked_at').eq('student_id', sid).in('status', ['not_done', 'redo']).gte('checked_at', new Date(Date.now() - 7 * 86400_000).toISOString()) : { data: [] }
      const miss = (ck ?? []).map((x) => x.homework_id).filter((i) => !hw?.some((h) => h.id === i))
      const { data: back0 } = miss.length ? await db.from('homework').select('id, title, details, kind, minutes, due_date, assigned_date, attachment_path, attachment_name, attachment_type, attachments, subjects(name)').in('id', miss).eq('status', 'active') : { data: [] }
      const every = [...(hw ?? []), ...(back0 ?? [])]
      const { data: dn } = pilot && every.length ? await db.from('homework_done').select('homework_id, done_at').eq('student_id', sid).in('homework_id', every.map((h) => h.id)) : { data: [] }
      const doneAt = (i: number) => (dn ?? []).find((x) => x.homework_id === i)?.done_at as string | undefined
      const redo = (i: number) => { const c = (ck ?? []).find((x) => x.homework_id === i); return !!c && !(doneAt(i) && Date.parse(doneAt(i)!) > Date.parse(c.checked_at)) }
      // deno-lint-ignore no-explicit-any
      const list = await Promise.all(every.map(async (h: any) => {
        // كل المرفقات: الملفات بروابط مؤقتة (ساعتان)، والروابط كما هي
        // deno-lint-ignore no-explicit-any
        const raw: any[] = [...(h.attachment_path ? [{ type: 'file', path: h.attachment_path, name: h.attachment_name ?? 'مرفق', mime: h.attachment_type ?? '' }] : []), ...(Array.isArray(h.attachments) ? h.attachments : [])]
        const atts = await Promise.all(raw.slice(0, 10).map(async (a) => {
          if (a.type === 'link') return { type: 'link', name: String(a.name ?? 'رابط'), url: String(a.url ?? '') }
          const { data: u } = await db.storage.from('homework-files').createSignedUrl(String(a.path), 7200)
          return { type: 'file', name: String(a.name ?? 'مرفق'), mime: String(a.mime ?? ''), url: u?.signedUrl ?? '' }
        }))
        const f0 = atts.find((a) => a.type === 'file')
        // يوم إنجازه: قبل التسليم بيوم (والطويل قبله بيومين)، حتى لا يظهر في قائمة اليوم ما موعده بعيد
        const back = new Date(Date.parse(h.due_date + 'T12:00:00Z') - ((h.minutes ?? 10) > 20 ? 2 : 1) * 86400_000).toISOString().slice(0, 10)
        return { id: h.id, title: h.title, details: h.details, kind: h.kind, due: h.due_date, on: back > h.assigned_date ? back : h.assigned_date, subject: h.subjects?.name ?? '', ...(pilot ? { done: !!doneAt(h.id) && !redo(h.id), redo: redo(h.id), doneOn: doneAt(h.id) ? new Date(Date.parse(doneAt(h.id)!) + 2 * 3600_000).toISOString().slice(0, 10) : null } : {}), atts: atts.filter((a) => a.url), file: f0?.url ?? null, fileName: f0?.name ?? null, fileType: f0 && 'mime' in f0 ? f0.mime : null }
      }))
      return json({ on: true, list, ...(view && !c?.hw_to_students ? { hidden: true } : {}) })
    }

    // ===== مهام التسجيل الصوتي =====
    if (b.action === 'rec_list') {
      const { data: ts } = await db.from('rec_tasks').select('id, title, prompt, kind, max_secs, due_date, subjects(name)').eq('class_id', st.class_id).eq('status', 'open').order('created_at', { ascending: false }).limit(30)
      const ids = (ts ?? []).map((t) => t.id)
      const { data: rs } = ids.length ? await db.from('recordings').select('task_id, created_at, reviewed_at').eq('student_id', sid).in('task_id', ids) : { data: [] }
      const t0 = todayPS()
      // deno-lint-ignore no-explicit-any
      return json((ts ?? []).filter((t: any) => !t.due_date || t.due_date >= t0 || (rs ?? []).some((r) => r.task_id === t.id)).map((t: any) => {
        const r = (rs ?? []).find((x) => x.task_id === t.id)
        return { id: t.id, title: t.title, prompt: t.prompt, kind: t.kind, maxSecs: t.max_secs, due: t.due_date, subject: t.subjects?.name ?? '', sent: !!r, reviewed: !!r?.reviewed_at }
      }))
    }
    if (b.action === 'rec_url' || b.action === 'rec_done') {
      if (view) throw new UserError(NOSAVE)
      const tid = Number(b.task)
      const { data: t } = await db.from('rec_tasks').select('id, class_id, status, max_secs').eq('id', tid).maybeSingle()
      if (!t || t.class_id !== st.class_id) throw new UserError('هذه المهمة غير متاحة لك.')
      if (t.status !== 'open') throw new UserError('أُغلقت هذه المهمة.')
      const { data: old } = await db.from('recordings').select('id, path, reviewed_at').eq('task_id', tid).eq('student_id', sid).maybeSingle()
      if (old?.reviewed_at) throw new UserError('استمعت معلمتك لتسجيلك، ولا يمكن تغييره الآن.')
      if (b.action === 'rec_url') {
        const ext = /mp4|m4a|aac/.test(String(b.mime)) ? 'm4a' : /ogg/.test(String(b.mime)) ? 'ogg' : 'webm'
        const path = `${tid}/${sid}-${Date.now()}.${ext}`
        const { data, error } = await db.storage.from('recordings').createSignedUploadUrl(path)
        if (error) throw error
        return json({ path, token: data.token })
      }
      const path = String(b.path), secs = Math.round(Number(b.secs))
      if (!path.startsWith(`${tid}/${sid}-`)) throw new UserError('تسجيل غير صالح.')
      if (!(secs >= 1 && secs <= t.max_secs + 15)) throw new UserError('مدّة التسجيل غير مناسبة.')
      const { error } = await db.from('recordings').upsert({ task_id: tid, student_id: sid, path, secs, created_at: new Date().toISOString() }, { onConflict: 'task_id,student_id' })
      if (error) throw new UserError('تعذّر حفظ التسجيل، أعد المحاولة.')
      if (old?.path && old.path !== path) await db.storage.from('recordings').remove([old.path])
      return json({ ok: true })
    }

    // ===== ملاحظات المعلمات (بدون علامات) =====
    if (b.action === 'notes') {
      const since = new Date(Date.now() - 30 * 864e5).toISOString()
      const [{ data: rs }, { data: ss }] = await Promise.all([
        db.from('recordings').select('feedback, praise, reviewed_at, rec_tasks(title, subjects(name))').eq('student_id', sid).not('reviewed_at', 'is', null).gte('reviewed_at', since).order('reviewed_at', { ascending: false }).limit(20),
        db.from('submissions').select('feedback, submitted_at, assignments(title, subjects(name))').eq('student_id', sid).not('feedback', 'is', null).gte('submitted_at', since).order('submitted_at', { ascending: false }).limit(20),
      ])
      // deno-lint-ignore no-explicit-any
      const out = [...(rs ?? []).filter((r: any) => r.feedback || r.praise).map((r: any) => ({ kind: 'rec', title: r.rec_tasks?.title ?? '', subject: r.rec_tasks?.subjects?.name ?? '', text: r.feedback, praise: r.praise, at: r.reviewed_at })),
        // deno-lint-ignore no-explicit-any
        ...(ss ?? []).map((x: any) => ({ kind: 'task', title: x.assignments?.title ?? '', subject: x.assignments?.subjects?.name ?? '', text: x.feedback, praise: false, at: x.submitted_at }))]
        .sort((a, b) => String(b.at).localeCompare(String(a.at)))
      return json(out)
    }

    // ===== الإنجازات (شارات بدون علامات) =====
    if (b.action === 'badges') {
      const [{ count: tasks }, { count: recs }, { count: praised }, { data: mm }, { data: sp }] = await Promise.all([
        db.from('submissions').select('id', { count: 'exact', head: true }).eq('student_id', sid).not('submitted_at', 'is', null),
        db.from('recordings').select('id', { count: 'exact', head: true }).eq('student_id', sid),
        db.from('recordings').select('id', { count: 'exact', head: true }).eq('student_id', sid).eq('praise', true),
        db.from('mm_progress').select('stars').eq('student_id', sid).maybeSingle(),
        db.from('sp_progress').select('stars').eq('student_id', sid).maybeSingle(),
      ])
      const full = (o: unknown) => Object.values((o ?? {}) as Record<string, number>).filter((v) => Number(v) >= 3).length
      const mmFull = full(mm?.stars), spFull = full(sp?.stars)
      const L: { icon: string; title: string; on: boolean; hint: string }[] = [
        { icon: '🚀', title: 'البداية', on: (tasks ?? 0) >= 1, hint: 'سلّم أول مهمة' },
        { icon: '📚', title: 'مثابر', on: (tasks ?? 0) >= 10, hint: 'سلّم ١٠ مهام' },
        { icon: '🏅', title: 'بطل المهام', on: (tasks ?? 0) >= 30, hint: 'سلّم ٣٠ مهمة' },
        { icon: '🎙️', title: 'صوتي واضح', on: (recs ?? 0) >= 1, hint: 'أرسل أول تسجيل' },
        { icon: '🌟', title: 'نجمة المعلمة', on: (praised ?? 0) >= 1, hint: 'احصل على إشادة من معلمتك' },
        { icon: '💫', title: 'نجم متكرّر', on: (praised ?? 0) >= 5, hint: 'احصل على ٥ إشادات' },
        { icon: '🧠', title: 'عقل سريع', on: mmFull >= 1, hint: 'أتقن مرحلة في الحساب الذهني (٣ نجوم)' },
        { icon: '⚡', title: 'حاسب ماهر', on: mmFull >= 5, hint: 'أتقن ٥ مراحل في الحساب الذهني' },
        { icon: '✍️', title: 'قلم مرتّب', on: spFull >= 1, hint: 'أتقن مرحلة في الإملاء' },
        { icon: '📖', title: 'قارئ متمكّن', on: spFull >= 5, hint: 'أتقن ٥ مراحل في الإملاء' },
      ]
      // شارات المسارات تظهر فقط إذا المسار مفعّل لصفّ الطالب
      // deno-lint-ignore no-explicit-any
      const tr: string[] = TRACKS
      return json(L.filter((x) => (x.icon === '🧠' || x.icon === '⚡' ? tr.includes('mental') : x.icon === '✍️' || x.icon === '📖' ? tr.includes('spelling') : true)))
    }

    const aid = Number(b.assignmentId)
    const { data: link } = await db.from('assignment_students').select('assignment_id').eq('assignment_id', aid).eq('student_id', sid).maybeSingle()
    if (!link && !view) throw new UserError('هذه المهمة غير متاحة لك.')
    const { data: a } = await db.from('assignments').select('*, generated_materials(kind, content)').eq('id', aid).single()
    if (!a || (view && a.class_id !== st.class_id)) throw new UserError('المهمة غير موجودة.')
    // المعاينة: تفتح أسئلة المهمة ولو انتهت، ولا يُحفظ منها شيء
    if (view && b.action === 'submit') return json({ done: true, title: a.title, showResults: false })
    if (view && b.action === 'save') return json({ ok: true })
    const now = Date.now()
    const content = a.generated_materials?.content ?? {}
    const qs = toQuestions(content)
    const paper = a.short_mode === 'paper' // الأسئلة المفتوحة بتنحلّ على ورقة وبتصحّحها المعلمة
    let { data: sub } = await db.from('submissions').select('*').eq('assignment_id', aid).eq('student_id', sid).maybeSingle()
    // الموعد الشخصي: من لحظة فتح الطالب للمهمة + المدة، دون تجاوز موعد إغلاق المهمة
    const personal = sub && a.time_limit_min ? Date.parse(sub.started_at) + a.time_limit_min * 60_000 : null
    const deadline = [a.closes_at ? Date.parse(a.closes_at) : null, personal].filter((x): x is number => x != null)
    const endsAt = deadline.length ? Math.min(...deadline) : null
    const isOpen = view || (a.status === 'open' && Date.parse(a.opens_at) <= now && (endsAt == null || endsAt + GRACE >= now))
    // كشف الأسئلة وإجابات الطالب بعد إغلاق المهمة للجميع فقط (لا بعد انتهاء وقته الشخصي، حتى لا يطّلع عليها زملاؤه)
    const allClosed = a.status === 'closed' || (!!a.closes_at && Date.parse(a.closes_at) + GRACE < now)
    const finalize = async (answers: Record<string, unknown>) => {
      const g0 = grade(qs, answers)
      // الأسئلة المفتوحة: تصحيح آلي فوري حسب الإجابة النموذجية (تبقى «تحتاج تصحيحًا» إن تعذّر)
      const items = g0.review && !paper ? shortItems(qs, answers) : []
      const g = settle(qs, answers, g0.detail, items.length ? await aiGrade(items, 20_000) : null)
      if (paper) for (const q of qs) if (q.type === 'short') { g.detail[q.id] = { ok: null, got: 0, of: q.points }; g.review = true }
      const row = { answers, score: g.score, max_score: g.max, needs_review: g.review, detail: g.detail, submitted_at: new Date().toISOString() }
      const { data: saved, error } = sub
        ? await db.from('submissions').update(row).eq('id', sub.id).is('submitted_at', null).select('*').maybeSingle()
        : await db.from('submissions').insert({ assignment_id: aid, student_id: sid, ...row }).select('*').single()
      if (error) throw new UserError('تعذّر حفظ التسليم، أعد المحاولة.')
      if (!saved) { // سُلّمت للتو من جهاز آخر
        const { data: again } = await db.from('submissions').select('*').eq('id', sub!.id).single()
        return again
      }
      return saved
    }
    // انتهى وقته الشخصي ولم يسلّم: نصحّح ما حفظه تلقائيًا
    if (sub && !sub.submitted_at && personal && personal + GRACE < now) sub = await finalize(sub.answers ?? {})

    const result = (s: Record<string, unknown>) => ({
      done: true, title: a.title, showResults: a.show_results,
      ...(a.show_results && !HIDE_MARKS ? { score: s.score, max: s.max_score, review: s.needs_review, detail: s.detail } : {}),
      // بدون علامات: صح/خطأ لكل سؤال فقط
      ...(a.show_results && HIDE_MARKS && s.detail ? { detail: Object.fromEntries(Object.entries(s.detail as Record<string, { ok: boolean | null }>).map(([k, v]) => [k, { ok: v?.ok ?? null }])) } : {}),
      // بعد إغلاق المهمة يرى الطالب أسئلته مع ما أجابه وصحّته
      ...(a.show_results && allClosed ? { questions: publicQuestions(qs).map((q) => ({ ...q, items: undefined, right: undefined })), answers: s.answers } : {}),
    })

    // نشاط تفاعلي (HTML رفعته المعلمة): يُعرض للطالب في إطار معزول، و«انتهيت» تسجّل أنه أنجزه (بلا علامة)
    if (content.format === 'html') {
      const html = { done: false, title: a.title, kind: 'html', html: String(content.html ?? ''), closesAt: endsAt != null ? new Date(endsAt).toISOString() : null, finished: !!sub?.submitted_at, questions: [], saved: {}, passage: null, fresh: !sub }
      if (b.action === 'start' || b.action === 'result') {
        if (!sub?.submitted_at && !isOpen) throw new UserError(Date.parse(a.opens_at) > now ? 'لم يبدأ هذا النشاط بعد.' : 'انتهى وقت هذا النشاط.')
        if (!sub && !view) await db.from('submissions').insert({ assignment_id: aid, student_id: sid })
        return json(html)
      }
      if (b.action === 'ping') return json({ done: false, closesAt: html.closesAt })
      if (b.action === 'save') return json({ ok: true })
      if (b.action === 'submit') {
        if (!sub?.submitted_at) {
          const row = { answers: {}, score: null, max_score: null, needs_review: false, detail: {}, submitted_at: new Date().toISOString() }
          if (sub) await db.from('submissions').update(row).eq('id', sub.id)
          else await db.from('submissions').insert({ assignment_id: aid, student_id: sid, ...row })
        }
        return json({ done: true, title: a.title, showResults: false })
      }
    }

    if (b.action === 'start') {
      if (sub?.submitted_at) return json(result(sub))
      if (!isOpen) throw new UserError(Date.parse(a.opens_at) > now ? 'لم تبدأ هذه المهمة بعد.' : 'انتهى وقت هذه المهمة.')
      if (!qs.length) throw new UserError('هذه المادة لا تحتوي أسئلة تُحل على الجهاز.')
      let startedAt = sub?.started_at
      if (view) startedAt = new Date().toISOString()
      else if (!sub) {
        const { data: ins } = await db.from('submissions').insert({ assignment_id: aid, student_id: sid }).select('started_at').single()
        startedAt = ins?.started_at ?? new Date().toISOString()
      }
      const ends = [a.closes_at && !view ? Date.parse(a.closes_at) : null, a.time_limit_min ? Date.parse(startedAt) + a.time_limit_min * 60_000 : null].filter((x): x is number => x != null)
      const ps = content.passage && typeof content.passage === 'object' ? content.passage : null
      return json({
        done: false, title: a.title, mode: a.mode, closesAt: ends.length ? new Date(Math.min(...ends)).toISOString() : null, kind: a.generated_materials?.kind,
        theme: content.theme ?? null, questions: publicQuestions(qs).map((q) => (paper && q.type === 'short' ? { ...q, paper: true } : q)), saved: sub?.answers ?? {},
        passage: ps ? { title: String(ps.title ?? ''), text: String(ps.text ?? '') } : null, fresh: !sub,
      })
    }

    if (b.action === 'ping') { // أثناء الحل: آخر موعد (قد تغيّره المعلمة)، وإن أُغلقت المهمة نصحّح ما وصل
      if (sub?.submitted_at) return json(result(sub))
      if (!isOpen) {
        if (!sub) throw new UserError('انتهى وقت هذه المهمة.')
        const recent = endsAt != null && now - endsAt < 3 * 60_000 || a.status === 'closed' && now - Date.parse(a.closes_at ?? a.opens_at) < 3 * 60_000
        const answers = recent && typeof b.answers === 'object' && b.answers ? b.answers : sub.answers ?? {}
        return json(result(await finalize(answers)))
      }
      return json({ done: false, closesAt: endsAt != null ? new Date(endsAt).toISOString() : null })
    }

    if (b.action === 'save') { // حفظ مؤقت أثناء الحل حتى لا تضيع الإجابات
      if (!isOpen || sub?.submitted_at) return json({ ok: false })
      const answers = typeof b.answers === 'object' && b.answers ? b.answers : {}
      await db.from('submissions').update({ answers }).eq('assignment_id', aid).eq('student_id', sid).is('submitted_at', null)
      return json({ ok: true })
    }

    if (b.action === 'submit') {
      if (sub?.submitted_at) return json(result(sub))
      if (!isOpen) throw new UserError('انتهى وقت هذه المهمة.')
      const answers = typeof b.answers === 'object' && b.answers ? b.answers : {}
      return json(result(await finalize(answers)))
    }

    if (b.action === 'result') {
      if (!sub?.submitted_at) throw new UserError('لم تسلّم هذه المهمة بعد.')
      return json(result(sub))
    }
    throw new UserError('طلب غير معروف.')
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'حدث خطأ، أعد المحاولة.'
    if (!(e instanceof UserError)) console.error(e)
    return json({ error: msg }, 400)
  }
})

