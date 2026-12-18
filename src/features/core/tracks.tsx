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

/** الإدارة وشروق: أيّ الصفوف يظهر لطلابها كل مسار (مخفية افتراضيًا) */
export function ClassTracks() {
  const [cls, setCls] = useState<{ id: number; name: string; student_tracks: string[] }[] | null>(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => {
    supabase!.from('classes').select('id, name, student_tracks').eq('status', 'active').order('sort_order').order('name')
      .then(({ data, error }) => { if (error) setErr(error.message); else setCls(((data ?? []) as { id: number; name: string; student_tracks: string[] | null }[]).map((c) => ({ ...c, student_tracks: c.student_tracks ?? [] }))) })
  }, [])
  const toggle = async (c: { id: number; student_tracks: string[] }, t: Track) => {
    const next = c.student_tracks.includes(t) ? c.student_tracks.filter((x) => x !== t) : [...c.student_tracks, t]
    setBusy(c.id + t); setErr('')
    const { error } = await supabase!.rpc('set_class_tracks', { p_class: c.id, p_tracks: next })
    if (error) setErr(error.message); else setCls((cls ?? []).map((x) => (x.id === c.id ? { ...x, student_tracks: next } : x)))
    setBusy('')
  }
  if (!cls) return err ? <p className="field-error">{err}</p> : <LoadingState rows={2} />
  return (
    <section className="card" style={{ padding: 16, marginBottom: 14 }}>
      <h3 style={{ marginTop: 0 }}>ظهور المسارات للطلاب</h3>
      <p className="muted" style={{ marginTop: 0 }}>المسارات مخفية عن الطلاب. فعّل المسار للصف الذي تريده، فيظهر لطلابه في حساباتهم.</p>
      {err && <p className="field-error">{err}</p>}
      <div className="ta-list">
        {cls.map((c) => (
          <div key={c.id} className="ta-row">
            <b>{c.name}</b>
            <div className="ta-chips">
              {TRACKS.map((t) => {
                const on = c.student_tracks.includes(t.id)
                return <button key={t.id} type="button" className={`ta-chip${on ? ' on' : ''}`} disabled={busy === c.id + t.id} onClick={() => toggle(c, t.id)}>{on ? '✓ ' : ''}{t.label}</button>
              })}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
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
    <>
    <ClassTracks />
    <section className="card" style={{ padding: 16 }}>
      <h3 style={{ marginTop: 0 }}>صلاحيات المسارات للمعلمات</h3>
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
    </>
  )
}
