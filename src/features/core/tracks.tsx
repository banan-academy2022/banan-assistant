/**
 * صلاحيات مسارات المهارات: الحساب الذهني، القراءة والإملاء، لغتي المتقدّمة.
 * الإدارة وشروق عندهم كل المسارات، والمعلمة بتشوف المسار بس إذا أعطوها صلاحية.
 * (القفل مطبّق كمان بقاعدة البيانات: has_track)
 */
import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthContext'
import { LoadingState } from '../../components/ui'

export type Track = 'mental' | 'spelling' | 'lit'
export const TRACKS: { id: Track; label: string }[] = [
  { id: 'mental', label: '🧠 الحساب الذهني' },
  { id: 'spelling', label: '✍️ القراءة والإملاء' },
  { id: 'lit', label: '🏆 لغتي المتقدّمة' },
]

/** المسارات المسموحة للمستخدم الحالي */
export function useTracks(): Set<Track> | null {
  const { user } = useAuth()
  const [t, setT] = useState<Set<Track> | null>(null)
  useEffect(() => {
    if (!user) return
    if (user.role === 'admin' || user.role === 'assistant') { setT(new Set(TRACKS.map((x) => x.id))); return }
    supabase!.from('track_access').select('track').eq('user_id', user.id)
      .then(({ data }) => setT(new Set((data ?? []).map((r: { track: Track }) => r.track))))
  }, [user])
  return t
}

/** الإدارة وشروق: مين من المعلمات إلها صلاحية على كل مسار */
export function TrackAccessPage() {
  const [staff, setStaff] = useState<{ id: string; full_name: string }[] | null>(null)
  const [rows, setRows] = useState<{ user_id: string; track: Track }[]>([])
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const load = async () => {
    const [p, a] = await Promise.all([
      supabase!.from('profiles').select('id, full_name').eq('role', 'teacher').eq('active', true).order('full_name'),
      supabase!.from('track_access').select('user_id, track'),
    ])
    if (p.error || a.error) { setErr((p.error ?? a.error)!.message); return }
    setStaff(p.data ?? []); setRows((a.data ?? []) as { user_id: string; track: Track }[])
  }
  useEffect(() => { load() }, [])
  const toggle = async (uid: string, t: Track) => {
    const has = rows.some((r) => r.user_id === uid && r.track === t)
    setBusy(uid + t); setErr('')
    const q = has ? supabase!.from('track_access').delete().eq('user_id', uid).eq('track', t) : supabase!.from('track_access').insert({ user_id: uid, track: t })
    const { error } = await q
    if (error) setErr(error.message)
    else setRows(has ? rows.filter((r) => !(r.user_id === uid && r.track === t)) : [...rows, { user_id: uid, track: t }])
    setBusy('')
  }
  if (!staff) return err ? <p className="field-error">{err}</p> : <LoadingState rows={3} />
  if (!staff.length) return <p className="muted">لا توجد معلمات.</p>
  return (
    <section className="card" style={{ padding: 16 }}>
      <h3 style={{ marginTop: 0 }}>صلاحيات المسارات</h3>
      <p className="muted" style={{ marginTop: 0 }}>الحساب الذهني ومسارات العربي متاحة للإدارة والمساعدة الأكاديمية. فعّل المسار للمعلمة التي تتابعه، فيظهر لها في «تقدّم الطلاب» لصفوفها فقط.</p>
      {err && <p className="field-error">{err}</p>}
      <div className="ta-list">
        {staff.map((s) => (
          <div key={s.id} className="ta-row">
            <b>{s.full_name}</b>
            <div className="ta-chips">
              {TRACKS.map((t) => {
                const on = rows.some((r) => r.user_id === s.id && r.track === t.id)
                return <button key={t.id} type="button" className={`ta-chip${on ? ' on' : ''}`} disabled={busy === s.id + t.id} onClick={() => toggle(s.id, t.id)}>{on ? '✓ ' : ''}{t.label}</button>
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
