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
class UserError extends Error {}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const GRACE = 2 * 60_000 // دقيقتان بعد الإغلاق لتصل التسليمات المتأخرة قليلًا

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
    const { data: st } = await db.from('students').select('id, full_name, class_id, status, classes(name)').eq('id', acc.student_id).single()
    if (!st || st.status !== 'active') throw new UserError('الحساب غير مفعّل.')
    const b = await req.json()
    const sid = st.id as number

    if (b.action === 'me') {
      await db.from('student_accounts').update({ last_login: new Date().toISOString() }).eq('student_id', sid)
      // deno-lint-ignore no-explicit-any
      return json({ id: sid, name: st.full_name, className: (st as any).classes?.name ?? '', username: acc.username })
    }

    if (b.action === 'list') {
      const { data: links } = await db.from('assignment_students').select('assignment_id').eq('student_id', sid)
      const ids = (links ?? []).map((l) => l.assignment_id)
      if (!ids.length) return json([])
      const [{ data: as }, { data: subs }] = await Promise.all([
        db.from('assignments').select('id, title, mode, opens_at, closes_at, status, show_results, time_limit_min, subject_id, subjects(name), material_id, generated_materials(kind)').in('id', ids).order('created_at', { ascending: false }).limit(60),
        db.from('submissions').select('assignment_id, started_at, submitted_at, score, max_score, needs_review').eq('student_id', sid).in('assignment_id', ids),
      ])
      const now = Date.now()
      // deno-lint-ignore no-explicit-any
      return json((as ?? []).map((a: any) => {
        const s = (subs ?? []).find((x) => x.assignment_id === a.id)
        const timeUp = !!(s && !s.submitted_at && a.time_limit_min && Date.parse(s.started_at) + a.time_limit_min * 60_000 + GRACE < now)
        const state = a.status === 'closed' || timeUp || (a.closes_at && Date.parse(a.closes_at) + GRACE < now) ? 'closed' : Date.parse(a.opens_at) > now ? 'upcoming' : 'open'
        return {
          id: a.id, title: a.title, mode: a.mode, opensAt: a.opens_at, closesAt: a.closes_at, timeLimit: a.time_limit_min ?? null, state, subject: a.subjects?.name ?? '', kind: a.generated_materials?.kind,
          submitted: !!s?.submitted_at, started: !!s, ...(s?.submitted_at && a.show_results ? { score: s.score, max: s.max_score, review: s.needs_review } : {}),
        }
      }))
    }

    // الواجبات الورقية: تظهر للطالب فقط إذا الإدارة فعّلتها لصفّه (وإلا للمشرف فقط)
    if (b.action === 'homework') {
      const { data: c } = await db.from('classes').select('hw_to_students').eq('id', st.class_id).maybeSingle()
      if (!c?.hw_to_students) return json({ on: false, list: [] })
      const today = new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 10)
      const { data: hw } = await db.from('homework').select('id, title, details, kind, due_date, assigned_date, attachment_path, attachment_name, attachment_type, subjects(name)')
        .eq('class_id', st.class_id).eq('status', 'active').gte('due_date', today).lte('assigned_date', today).order('due_date').limit(40)
      // deno-lint-ignore no-explicit-any
      const list = await Promise.all((hw ?? []).map(async (h: any) => {
        let file: string | null = null
        if (h.attachment_path) { const { data: u } = await db.storage.from('homework-files').createSignedUrl(h.attachment_path, 3600); file = u?.signedUrl ?? null }
        return { id: h.id, title: h.title, details: h.details, kind: h.kind, due: h.due_date, subject: h.subjects?.name ?? '', file, fileName: h.attachment_name, fileType: h.attachment_type }
      }))
      return json({ on: true, list })
    }

    const aid = Number(b.assignmentId)
    const { data: link } = await db.from('assignment_students').select('assignment_id').eq('assignment_id', aid).eq('student_id', sid).maybeSingle()
    if (!link) throw new UserError('هذه المهمة غير متاحة لك.')
    const { data: a } = await db.from('assignments').select('*, generated_materials(kind, content)').eq('id', aid).single()
    if (!a) throw new UserError('المهمة غير موجودة.')
    const now = Date.now()
    const content = a.generated_materials?.content ?? {}
    const qs = toQuestions(content)
    const paper = a.short_mode === 'paper' // الأسئلة المفتوحة بتنحلّ على ورقة وبتصحّحها المعلمة
    let { data: sub } = await db.from('submissions').select('*').eq('assignment_id', aid).eq('student_id', sid).maybeSingle()
    // الموعد الشخصي: من لحظة فتح الطالب للمهمة + المدة، دون تجاوز موعد إغلاق المهمة
    const personal = sub && a.time_limit_min ? Date.parse(sub.started_at) + a.time_limit_min * 60_000 : null
    const deadline = [a.closes_at ? Date.parse(a.closes_at) : null, personal].filter((x): x is number => x != null)
    const endsAt = deadline.length ? Math.min(...deadline) : null
    const isOpen = a.status === 'open' && Date.parse(a.opens_at) <= now && (endsAt == null || endsAt + GRACE >= now)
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
      ...(a.show_results ? { score: s.score, max: s.max_score, review: s.needs_review, detail: s.detail } : {}),
      // بعد إغلاق المهمة يرى الطالب أسئلته مع ما أجابه وصحّته
      ...(a.show_results && allClosed ? { questions: publicQuestions(qs).map((q) => ({ ...q, items: undefined, right: undefined })), answers: s.answers } : {}),
    })

    if (b.action === 'start') {
      if (sub?.submitted_at) return json(result(sub))
      if (!isOpen) throw new UserError(Date.parse(a.opens_at) > now ? 'لم تبدأ هذه المهمة بعد.' : 'انتهى وقت هذه المهمة.')
      if (!qs.length) throw new UserError('هذه المادة لا تحتوي أسئلة تُحل على الجهاز.')
      let startedAt = sub?.started_at
      if (!sub) {
        const { data: ins } = await db.from('submissions').insert({ assignment_id: aid, student_id: sid }).select('started_at').single()
        startedAt = ins?.started_at ?? new Date().toISOString()
      }
      const ends = [a.closes_at ? Date.parse(a.closes_at) : null, a.time_limit_min ? Date.parse(startedAt) + a.time_limit_min * 60_000 : null].filter((x): x is number => x != null)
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
