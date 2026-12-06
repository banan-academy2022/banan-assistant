import { KeyRound, LogOut } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useAuth } from '../auth/AuthContext'
import { FormField, Notice } from '../components/ui'
import { PasswordToggle } from './LoginPage'

/** تغيير كلمة المرور — إجباري بعد كلمة مؤقتة، واختياري من الملف الشخصي */
export function ChangePasswordForm({ onDone }: { onDone?: () => void }) {
  const { changePassword } = useAuth()
  const [pw, setPw] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return setError('٨ أحرف على الأقل، وتحتوي حروفًا وأرقامًا.')
    if (pw !== confirm) return setError('كلمتا المرور غير متطابقتين.')
    setBusy(true)
    try {
      await changePassword(pw)
      setOk(true)
      setPw('')
      setConfirm('')
      onDone?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر التغيير.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} noValidate style={{ display: 'grid', gap: 14 }}>
      <FormField id="np" label="كلمة المرور الجديدة" type={show ? 'text' : 'password'} autoComplete="new-password" dir="ltr" hint="٨ أحرف على الأقل، حروف وأرقام"
        value={pw} onChange={(e) => setPw(e.target.value)} trailing={<PasswordToggle show={show} onToggle={() => setShow((s) => !s)} />} />
      <FormField id="npc" label="تأكيد كلمة المرور" type={show ? 'text' : 'password'} autoComplete="new-password" dir="ltr"
        value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      {error && <p className="field-error" role="alert">{error}</p>}
      {ok && <Notice tone="ok">تم تغيير كلمة المرور.</Notice>}
      <button type="submit" className="btn btn-primary" disabled={busy} style={{ justifySelf: 'start' }}>
        <KeyRound size={18} /> {busy ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور'}
      </button>
    </form>
  )
}

export function ForcedPasswordPage() {
  const { user, signOut } = useAuth()
  return (
    <div style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 20 }}>
      <div className="card fade-in" style={{ width: 'min(460px, 100%)', padding: 28, display: 'grid', gap: 16 }}>
        <span className="empty-icon"><KeyRound size={30} /></span>
        <h1 style={{ fontSize: 24 }}>اختر كلمة مرور جديدة</h1>
        <p className="muted">أهلًا {user?.fullName}. حسابك يستخدم كلمة مرور مؤقتة من الإدارة، فاختر كلمة مرور خاصة بك قبل المتابعة.</p>
        <ChangePasswordForm />
        <button type="button" className="btn btn-ghost" style={{ justifySelf: 'start' }} onClick={() => signOut()}><LogOut size={18} /> خروج</button>
      </div>
    </div>
  )
}
