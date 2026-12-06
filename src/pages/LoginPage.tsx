import { Eye, EyeOff, FlaskConical, KeyRound, Lock, LogIn, ShieldCheck, User } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useAuth } from '../auth/AuthContext'
import { authService } from '../auth/authService'
import { FormField, Notice } from '../components/ui'
import { SITE_NAME as ACADEMY_NAME } from '../app/brand'
import { DEMO_PASSWORD, demoUsers } from '../data/demo'
import { ROLES } from '../config/roles'
import logoMarkWhite from '../assets/logo-mark-white.webp'
import logoFull from '../assets/logo-full.webp'

function Pattern() {
  return (
    <svg className="lg-pattern" aria-hidden="true">
      <defs>
        <pattern id="bp" width="88" height="88" patternUnits="userSpaceOnUse">
          <path d="M44 6 L82 44 L44 82 L6 44 Z" fill="none" stroke="#fff" strokeWidth="0.8" />
          <rect x="27" y="27" width="34" height="34" fill="none" stroke="#fff" strokeWidth="0.8" transform="rotate(45 44 44)" />
          <circle cx="44" cy="44" r="2" fill="#fff" />
          <circle cx="0" cy="0" r="1.6" fill="#fff" /><circle cx="88" cy="0" r="1.6" fill="#fff" />
          <circle cx="0" cy="88" r="1.6" fill="#fff" /><circle cx="88" cy="88" r="1.6" fill="#fff" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#bp)" />
    </svg>
  )
}

const DEMO_ACCOUNTS = demoUsers.filter((u) => u.email.split('@')[0] === u.role)

export function PasswordToggle({ show, onToggle }: { show: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="icon-btn" style={{ border: 0, background: 'transparent' }}
      aria-label={show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} onClick={onToggle}>
      {show ? <EyeOff size={18} /> : <Eye size={18} />}
    </button>
  )
}

function SignInForm() {
  const { signIn, isPrototype } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!username.trim() || !password) return setError('يُرجى إدخال اسم المستخدم وكلمة المرور.')
    setBusy(true)
    try {
      await signIn(username, password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر تسجيل الدخول.')
      setBusy(false)
    }
  }

  return (
    <form className="login-form" onSubmit={submit} noValidate>
      <div className="lg-head">
        <h2>تسجيل الدخول</h2>
      </div>
      {isPrototype && (
        <Notice tone="warn" icon={FlaskConical} title="نسخة تجريبية للمعاينة">
          هذه النسخة غير متصلة بقاعدة البيانات ولا تُعدّ آمنة. تعمل الحسابات التجريبية أدناه فقط.
        </Notice>
      )}
      <label className="lg-field">
        <span className="lg-label">اسم المستخدم</span>
        <span className="lg-input">
          <User size={19} aria-hidden="true" />
          <input id="username" autoComplete="username" dir="ltr" autoCapitalize="none" spellCheck={false}
            value={username} onChange={(e) => setUsername(e.target.value)} />
        </span>
      </label>
      <label className="lg-field">
        <span className="lg-label">كلمة المرور</span>
        <span className="lg-input">
          <Lock size={19} aria-hidden="true" />
          <input id="password" type={show ? 'text' : 'password'} autoComplete="current-password" dir="ltr"
            value={password} onChange={(e) => setPassword(e.target.value)} />
          <PasswordToggle show={show} onToggle={() => setShow((s) => !s)} />
        </span>
      </label>
      {error && <p className="field-error" role="alert" style={{ fontSize: 14 }}>{error}</p>}
      <button type="submit" className="lg-submit" disabled={busy}>
        <LogIn size={19} /> {busy ? 'جارٍ الدخول…' : 'تسجيل الدخول'}
      </button>
      <p className="lg-hint">نسيت كلمة المرور؟ تواصل مع الإدارة لإعادة تعيينها.</p>
      {isPrototype && (
        <div className="demo-accounts">
          <div className="demo-accounts-head">
            <span>حسابات تجريبية (تعبئة تلقائية)</span>
            <span className="demo-chip">كلمة المرور: {DEMO_PASSWORD}</span>
          </div>
          {DEMO_ACCOUNTS.map((u) => (
            <button key={u.id} type="button" className="demo-acc" onClick={() => { setUsername(u.role); setPassword(DEMO_PASSWORD); setError('') }}>
              <b>{ROLES[u.role].label}</b>
              <code>{u.role}</code>
            </button>
          ))}
        </div>
      )}
    </form>
  )
}

/** الإعداد الأول: إنشاء حساب الإدارة الرئيسي برمز إعداد يُستخدم مرة واحدة */
function BootstrapForm() {
  const { bootstrap } = useAuth()
  const [f, setF] = useState({ code: '', fullName: '', username: '', password: '', confirm: '' })
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value })

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (!f.code.trim() || f.fullName.trim().length < 3) return setError('أدخل رمز الإعداد والاسم الكامل.')
    if (!/^[a-z0-9._-]{3,30}$/.test(f.username.trim().toLowerCase())) return setError('اسم المستخدم: ٣–٣٠ حرفًا إنجليزيًا صغيرًا أو أرقامًا (يُسمح بـ . _ -).')
    if (f.password.length < 8) return setError('كلمة المرور يجب ألا تقل عن ٨ أحرف.')
    if (f.password !== f.confirm) return setError('كلمتا المرور غير متطابقتين.')
    setBusy(true)
    try {
      await bootstrap(f.code, f.username.trim().toLowerCase(), f.fullName, f.password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر الإعداد.')
      setBusy(false)
    }
  }

  return (
    <form className="login-form" onSubmit={submit} noValidate>
      <div>
        <h2>إعداد حساب الإدارة الرئيسي</h2>
        <p className="muted">خطوة تتم مرة واحدة فقط. بعدها تنشئ الإدارة حسابات الطاقم.</p>
      </div>
      <Notice tone="info" icon={ShieldCheck}>استخدم رمز الإعداد الذي وصلك. يتوقف الرمز عن العمل بعد إنشاء الحساب.</Notice>
      <FormField id="code" label="رمز الإعداد" dir="ltr" autoCapitalize="characters" value={f.code} onChange={set('code')} />
      <FormField id="fullName" label="الاسم الكامل" autoComplete="name" value={f.fullName} onChange={set('fullName')} />
      <FormField id="newUsername" label="اسم المستخدم" dir="ltr" autoCapitalize="none" spellCheck={false} hint="أحرف إنجليزية صغيرة أو أرقام، مثل: majed"
        value={f.username} onChange={set('username')} />
      <FormField id="newPassword" label="كلمة المرور" type={show ? 'text' : 'password'} autoComplete="new-password" dir="ltr" hint="٨ أحرف على الأقل"
        value={f.password} onChange={set('password')} trailing={<PasswordToggle show={show} onToggle={() => setShow((s) => !s)} />} />
      <FormField id="confirm" label="تأكيد كلمة المرور" type={show ? 'text' : 'password'} autoComplete="new-password" dir="ltr"
        value={f.confirm} onChange={set('confirm')} />
      {error && <p className="field-error" role="alert" style={{ fontSize: 14 }}>{error}</p>}
      <button type="submit" className="btn btn-primary btn-block" disabled={busy} style={{ minHeight: 50 }}>
        <KeyRound size={18} /> {busy ? 'جارٍ الإنشاء…' : 'إنشاء حساب الإدارة'}
      </button>
    </form>
  )
}

export function LoginPage() {
  const [mode, setMode] = useState<'loading' | 'signin' | 'bootstrap'>('loading')
  useEffect(() => {
    authService.needsBootstrap().then((b) => setMode(b ? 'bootstrap' : 'signin'))
  }, [])
  return (
    <div className="lg">
      <div className="lg-bg" aria-hidden="true">
        <Pattern />
        <span className="lg-glow g1" /><span className="lg-glow g2" />
        <img className="lg-watermark" src={logoMarkWhite} alt="" />
      </div>
      <section className="lg-brand">
        <div className="lg-emblem"><img src={logoMarkWhite} alt="" /></div>
        <h1>{ACADEMY_NAME}</h1>
        <span className="lg-rule" aria-hidden="true"><i /></span>
      </section>
      <section className="lg-side">
        <div className="lg-card">
          <img className="lg-logo" src={logoFull} alt="شعار أكاديمية بنان الإبداعية" />
          {mode === 'loading' ? <div className="skeleton" style={{ height: 300 }} /> : mode === 'bootstrap' ? <BootstrapForm /> : <SignInForm />}
        </div>
        <p className="lg-foot">© {new Date().getFullYear()} {ACADEMY_NAME}</p>
      </section>
    </div>
  )
}
