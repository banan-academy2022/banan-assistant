// نسخة احتياطية لبيانات أكاديمية بنان الإبداعية على Google Drive (يستدعيها سكربت Google على حساب الأكاديمية)
// تُرجع كل جداول public كملف JSON مضغوط (gzip). محمية بمفتاح سري backup_key في app_secrets.
import postgres from 'npm:postgres@3.4.5'
import { createClient } from 'npm:@supabase/supabase-js@2'

const SKIP = new Set(['app_secrets', 'bank_state', 'wa_devices'])

Deno.serve(async (req) => {
  const key = req.headers.get('x-backup-key') ?? ''
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data: s } = await db.from('app_secrets').select('value').eq('key', 'backup_key').maybeSingle()
  if (!s?.value || key.length < 32 || key !== s.value) return new Response('unauthorized', { status: 401 })
  const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 1 })
  try {
    const tables = await sql`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name`
    const out: Record<string, unknown> = { created_at: new Date().toISOString(), academy: 'أكاديمية بنان الإبداعية', tables: {} }
    const t = out.tables as Record<string, unknown>
    for (const r of tables) {
      const name = r.table_name as string
      if (SKIP.has(name)) continue
      const [row] = await sql.unsafe(`select coalesce(json_agg(x), '[]'::json) as d from public."${name.replace(/"/g, '')}" x`)
      t[name] = row.d
    }
    const body = new Blob([JSON.stringify(out)]).stream().pipeThrough(new CompressionStream('gzip'))
    return new Response(body, { headers: { 'Content-Type': 'application/gzip' } })
  } catch (e) {
    console.error(e)
    return new Response('error', { status: 500 })
  } finally { await sql.end() }
})

