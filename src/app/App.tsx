import { LogOut, Wand2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AccountsPage, AssignmentsPage } from '../features/students/StaffStudents'
import { SkillsPage } from '../features/students/SkillsReport'
import { CorePage } from '../features/core/CorePage'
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

type Page = 'materials' | 'core' | 'tasks' | 'skills' | 'accounts'
const readPage = (): Page => (/^#tasks/.test(location.hash) ? 'tasks' : /^#skills/.test(location.hash) ? 'skills' : /^#core/.test(location.hash) ? 'core' : /^#accounts/.test(location.hash) ? 'accounts' : 'materials')

function Shell() {
  const { user, signOut } = useAuth()
  const [page, setPage] = useState<Page>(readPage)
  useEffect(() => { const f = () => setPage(readPage()); window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  const go = (p: Page) => { location.hash = p === 'materials' ? '' : p; setPage(p) }
  const manager = user?.role === 'admin' || user?.role === 'assistant'
  const allowed = !!user && ALLOWED.has(user.role)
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
      {allowed && (
        <nav className="st-nav" role="tablist">
          <button type="button" className="mg-cat" aria-selected={page === 'materials'} onClick={() => go('materials')}>مولّد المواد</button>
          <button type="button" className="mg-cat" aria-selected={page === 'tasks'} onClick={() => go('tasks')}>مهام الطلاب ونتائجهم</button>
          {manager && <button type="button" className="mg-cat" aria-selected={page === 'core'} onClick={() => go('core')}>المهارات الأساسية</button>}
          <button type="button" className="mg-cat" aria-selected={page === 'skills'} onClick={() => go('skills')}>مهارات الطلاب</button>
          {manager && <button type="button" className="mg-cat" aria-selected={page === 'accounts'} onClick={() => go('accounts')}>حسابات الطلاب</button>}
        </nav>
      )}
      <main className="st-main">
        {allowed ? (page === 'tasks' ? <AssignmentsPage /> : page === 'skills' ? <SkillsPage /> : page === 'core' && manager ? <CorePage /> : page === 'accounts' && manager ? <AccountsPage /> : <MaterialsPage />) : (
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
