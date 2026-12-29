// إدارة حسابات الطلاب (للإدارة والمساعد الأكاديمي فقط): إنشاء الحسابات وإعادة تعيين كلمات السر.
// اسم المستخدم = b + رقم الطالب، وكلمة السر ٦ أرقام تُعرض مرة واحدة للطباعة.
import { createClient } from 'npm:@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
class UserError extends Error {}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })
const pin = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 900000 + 100000)
export const studentEmail = (u: string) => `${u.toLowerCase()}@students.banan.academy`

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const auth = req.headers.get('Authorization')
    if (!auth) throw new UserError('يلزم تسجيل الدخول.')
    const me = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } })
    const { data: isMgr } = await me.rpc('is_manager')
    if (!isMgr) throw new UserError('هذه العملية للإدارة والمساعد الأكاديمي فقط.')
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const b = await req.json()
    const ids: number[] = Array.isArray(b.studentIds) ? b.studentIds.map(Number).filter(Boolean).slice(0, 200) : []

    // كلمة سر موحّدة تكتبها الإدارة: للحسابات التجريبية فقط (صف مؤرشف واسم «تجريبي»)، وغيرها يبقى عشوائيًّا
    const fixed = b.fixed == null ? null : String(b.fixed)
    if (fixed != null) {
      if (!/^\d{6,12}$/.test(fixed)) throw new UserError('كلمة السر الموحّدة من ٦ إلى ١٢ رقمًا.')
      const { data: t } = await db.from('students').select('id, full_name, classes(status)').in('id', ids)
      // deno-lint-ignore no-explicit-any
      if (!t?.length || t.length !== ids.length || t.some((x) => !x.full_name.includes('تجريبي') || (x as any).classes?.status !== 'archived')) throw new UserError('كلمة السر الموحّدة للحسابات التجريبية فقط.')
    }

    if (b.action === 'create') {
      const { data: studs } = await db.from('students').select('id, full_name, student_code, class_id, status').in('id', ids)
      const { data: existing } = await db.from('student_accounts').select('student_id').in('student_id', ids)
      const have = new Set((existing ?? []).map((x) => x.student_id))
      const out: unknown[] = []
      for (const s of studs ?? []) {
        if (have.has(s.id) || s.status !== 'active') continue
        // حسابات التدريب رمزها T01، فاسم دخولها t01
        const username = /^t\d{2}$/i.test(s.student_code ?? '') ? s.student_code.toLowerCase() : 'b' + (String(s.student_code ?? '').replace(/\D/g, '') || String(1000 + s.id))
        const password = fixed ?? pin()
        await db.from('pending_provisions').upsert({ email: studentEmail(username), created_at: new Date().toISOString() })
        const { data: cu, error } = await db.auth.admin.createUser({
          email: studentEmail(username), password, email_confirm: true,
          app_metadata: { provisioned: 'true', kind: 'student', student_id: s.id },
        })
        if (error || !cu.user) { out.push({ studentId: s.id, name: s.full_name, error: error?.message ?? 'تعذّر الإنشاء' }); continue }
        const { error: e2 } = await db.from('student_accounts').insert({ student_id: s.id, user_id: cu.user.id, username })
        if (e2) { await db.auth.admin.deleteUser(cu.user.id); out.push({ studentId: s.id, name: s.full_name, error: 'اسم المستخدم مستخدم مسبقًا' }); continue }
        out.push({ studentId: s.id, name: s.full_name, username, password: fixed ? 'التي كتبتها' : password })
      }
      return json(out)
    }

    if (b.action === 'reset') {
      const { data: accs } = await db.from('student_accounts').select('student_id, user_id, username, students(full_name)').in('student_id', ids)
      const out: unknown[] = []
      for (const a of accs ?? []) {
        const password = fixed ?? pin()
        const { error } = await db.auth.admin.updateUserById(a.user_id, { password })
        // deno-lint-ignore no-explicit-any
        out.push({ studentId: a.student_id, name: (a as any).students?.full_name, username: a.username, ...(error ? { error: error.message } : { password: fixed ? 'التي كتبتها' : password }) })
      }
      return json(out)
    }

    if (b.action === 'remove') {
      const { data: accs } = await db.from('student_accounts').select('user_id').in('student_id', ids)
      for (const a of accs ?? []) await db.auth.admin.deleteUser(a.user_id)
      return json({ ok: true })
    }
    // الحساب الافتراضي: تختار الإدارة صفًّا، فترى صفحة طلابه دون كلمة سر.
    // الصف الحقيقي له طالب افتراضي غير مفعّل (لا يظهر في القوائم ولا الحضور ولا العلامات)، والصف التجريبي نفتح أول حساباته
    if (b.action === 'view') {
      const { data: c } = await db.from('classes').select('id, name, status').eq('id', Number(b.classId)).maybeSingle()
      if (!c) throw new UserError('اختر الصف.')
      let user = ''
      if (c.status === 'archived') {
        if (!c.name.includes('(تجريبي)')) throw new UserError('هذا الصف مؤرشف.')
        const { data: l } = await db.from('students').select('id, full_name, student_accounts(username)').eq('class_id', c.id).eq('status', 'active').like('full_name', '%تجريبي%').order('full_name')
        // deno-lint-ignore no-explicit-any
        user = (l ?? []).map((x: any) => [x.student_accounts].flat()[0]?.username).find(Boolean) ?? ''
        if (!user) throw new UserError('لا يوجد حساب تجريبي في هذا الصف.')
      } else {
        user = `view${c.id}`
        const code = `V${c.id}`
        let { data: s } = await db.from('students').select('id, student_accounts(username)').eq('student_code', code).maybeSingle()
        if (!s) { const { data, error } = await db.from('students').insert({ full_name: `طالب افتراضي (${c.name})`, class_id: c.id, status: 'inactive', student_code: code }).select('id, student_accounts(username)').single(); if (error) throw error; s = data }
        // deno-lint-ignore no-explicit-any
        if (![(s as any).student_accounts].flat()[0]) {
          await db.from('pending_provisions').upsert({ email: studentEmail(user), created_at: new Date().toISOString() })
          const { data: cu, error } = await db.auth.admin.createUser({ email: studentEmail(user), password: crypto.randomUUID() + crypto.randomUUID(), email_confirm: true, app_metadata: { provisioned: 'true', kind: 'student', student_id: s!.id } })
          if (error || !cu.user) throw error ?? new Error('user')
          const { error: e2 } = await db.from('student_accounts').insert({ student_id: s!.id, user_id: cu.user.id, username: user })
          if (e2) { await db.auth.admin.deleteUser(cu.user.id); throw e2 }
        }
      }
      // رمز دخول لمرة واحدة، لا يُرسل إلى أحد
      const { data: k, error } = await db.auth.admin.generateLink({ type: 'magiclink', email: studentEmail(user) })
      if (error || !k.properties?.hashed_token) throw error ?? new Error('link')
      return json({ token: k.properties.hashed_token, demo: c.status === 'archived' })
    }
    throw new UserError('طلب غير معروف.')
  } catch (e) {
    const msg = e instanceof UserError ? e.message : 'حدث خطأ، أعد المحاولة.'
    if (!(e instanceof UserError)) console.error(e)
    return json({ error: msg }, 400)
  }
})
