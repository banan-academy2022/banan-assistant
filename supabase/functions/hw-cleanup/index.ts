// حذف فيديوهات الواجبات بعد انتهاء موعد التسليم (يوميًا بعد منتصف الليل) حتى لا تستهلك مساحة التخزين.
// يُستدعى من pg_cron بمفتاح سري (app_secrets: hw_cleanup_key). الحذف نهائي ولا أرشفة.
import { createClient } from 'npm:@supabase/supabase-js@2'

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: k } = await db.from('app_secrets').select('value').eq('key', 'hw_cleanup_key').maybeSingle()
  if (!k?.value || req.headers.get('x-cleanup-key') !== k.value) return new Response('forbidden', { status: 403 })
  const today = new Date(Date.now() + 2 * 3600_000).toISOString().slice(0, 10)
  const { data: hw, error } = await db.from('homework').select('id, attachments').lt('due_date', today).neq('attachments', '[]').order('due_date', { ascending: false }).limit(1000)
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 })
  let files = 0
  for (const h of hw ?? []) {
    // deno-lint-ignore no-explicit-any
    const atts: any[] = Array.isArray(h.attachments) ? h.attachments : []
    const vids = atts.filter((a) => a?.type === 'file' && String(a.mime ?? '').startsWith('video/'))
    if (!vids.length) continue
    const { error: e } = await db.storage.from('homework-files').remove(vids.map((a) => String(a.path)))
    if (e) { console.error('remove', h.id, e.message); continue }
    files += vids.length
    await db.from('homework').update({ attachments: atts.filter((a) => !vids.includes(a)) }).eq('id', h.id)
  }
  return new Response(JSON.stringify({ ok: true, homework: hw?.length ?? 0, files }), { headers: { 'Content-Type': 'application/json' } })
})
