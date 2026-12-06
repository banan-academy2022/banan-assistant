import { LogOut, Wand2 } from 'lucide-react'
import { AuthProvider, useAuth } from '../auth/AuthContext'
import { LoginPage } from '../pages/LoginPage'
import { ForcedPasswordPage } from '../pages/ChangePasswordPage'
import { MaterialsPage } from '../features/materials/MaterialsPage'
import { EmptyState, LoadingState } from '../components/ui'
import { ROLES } from '../config/roles'
import { ACADEMY_NAME, SITE_NAME } from './brand'
import logoMark from '../assets/logo-mark.webp'

/** الأدوار المسموح لها باستخدام موقع الطاقم */
const ALLOWED = new Set(['admin', 'assistant', 'teacher'])

function Shell() {
  const { user, signOut } = useAuth()
  return (
    <div className="st-app">
      <header className="st-top">
        <div className="st-brand">
          <img src={logoMark} alt="" width={38} height={38} />
          <div><b>{SITE_NAME}</b><small>{ACADEMY_NAME}</small></div>
        </div>
        <div className="st-user">
          <span><b>{user?.fullName}</b><small>{user && ROLES[user.role].label}</small></span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => signOut()}><LogOut size={16} /> خروج</button>
        </div>
      </header>
      <main className="st-main">
        {user && ALLOWED.has(user.role) ? <MaterialsPage /> : (
          <EmptyState icon={Wand2} title="هذا الموقع للمعلمات والإدارة" text="حسابك لا يملك صلاحية استخدام مولّد المواد. تواصل مع الإدارة إن احتجت إليه." />
        )}
      </main>
    </div>
  )
}

function Routes() {
  const { user, ready } = useAuth()
  if (!ready) return <div style={{ padding: 40 }}><LoadingState rows={3} /></div>
  if (!user) return <LoginPage />
  if (user.mustChange) return <ForcedPasswordPage />
  return <Shell />
}

export default function App() {
  return (
    <AuthProvider>
      <Routes />
    </AuthProvider>
  )
}
