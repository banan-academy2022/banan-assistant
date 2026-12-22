import { LogOut, Wand2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { AccountsPage, AssignmentsPage } from '../features/students/StaffStudents'
import { SkillsPage } from '../features/students/SkillsReport'
import { CorePage } from '../features/core/CorePage'
import { MentalReport } from '../features/mental/MentalReport'
import { SpellingReport } from '../features/spelling/SpellingReport'
import { LitReport } from '../features/lit/LitReport'
import { PathsStaff } from '../features/paths/PathsStaff'
import { TRACKS, TrackAccessPage, useTracks } from '../features/core/tracks'
import { RecordingsPage } from '../features/students/Recordings'
import { AuthProvider, useAuth } from '../auth/AuthContext'
import { LoginPage } from '../pages/LoginPage'
import { ForcedPasswordPage } from '../pages/ChangePasswordPage'
import { LibraryPage, MaterialsPage, PastePage } from '../features/materials/MaterialsPage'
import { EmptyState, LoadingState, Tabs } from '../components/ui'
import { ROLES } from '../config/roles'
import { ACADEMY_NAME, SITE_NAME } from './brand'
import logoMark from '../assets/logo-mark.webp'

/** الأدوار المسموح لها باستخدام موقع الطاقم */
const ALLOWED = new Set(['admin', 'assistant', 'teacher'])

type Page = 'materials' | 'paste' | 'tasks' | 'recs' | 'skills' | 'admin'
type AdminTab = 'core' | 'library' | 'accounts' | 'tracks'
// أقسام المعلمة: أنشئ، المهام والنتائج، تقدّم الطلاب — والإدارة تضيف «الإدارة» (العلاج والإثراء، حسابات الطلاب)
const readPage = (): Page => (/^#paste/.test(location.hash) ? 'paste' : /^#tasks/.test(location.hash) ? 'tasks' : /^#recs/.test(location.hash) ? 'recs' : /^#skills/.test(location.hash) ? 'skills' : /^#(admin|core|accounts)/.test(location.hash) ? 'admin' : 'materials')
const readAdmin = (): AdminTab => (/^#(admin-accounts|accounts)/.test(location.hash) ? 'accounts' : /^#admin-library/.test(location.hash) ? 'library' : /^#admin-tracks/.test(location.hash) ? 'tracks' : 'core')

function Shell() {
  const { user, signOut } = useAuth()
  const [page, setPage] = useState<Page>(readPage)
  const [adm, setAdm] = useState<AdminTab>(readAdmin)
  useEffect(() => { const f = () => { setPage(readPage()); setAdm(readAdmin()) }; window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }, [])
  const go = (p: Page) => { location.hash = p === 'materials' ? '' : p === 'admin' ? `admin-${adm}` : p; setPage(p) }
  const goAdm = (t: AdminTab) => { location.hash = `admin-${t}`; setAdm(t) }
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
          <a className="btn btn-ghost btn-sm" href="https://banan-academy.com/">🏠 نظام بنان</a>
          <span><b>{user?.fullName}</b><small>{user && ROLES[user.role].label}</small></span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => signOut()}><LogOut size={16} /> خروج</button>
        </div>
      </header>
      {allowed && (
        <nav className="st-nav" role="tablist">
          <button type="button" className="mg-cat" aria-selected={page === 'materials'} onClick={() => go('materials')}>أنشئ</button>
          <button type="button" className="mg-cat" aria-selected={page === 'paste'} onClick={() => go('paste')}>📋 الصق امتحانًا</button>
          <button type="button" className="mg-cat" aria-selected={page === 'tasks'} onClick={() => go('tasks')}>المهام والنتائج</button>
          <button type="button" className="mg-cat" aria-selected={page === 'recs'} onClick={() => go('recs')}>🎙️ التسجيلات</button>
          <button type="button" className="mg-cat" aria-selected={page === 'skills'} onClick={() => go('skills')}>تقدّم الطلاب</button>
          {manager && <button type="button" className="mg-cat" aria-selected={page === 'admin'} onClick={() => go('admin')}>الإدارة</button>}
        </nav>
      )}
      <div className="st-moved">📢 مبتكر بنان صار جزءًا من نظام بنان: «مولّد بنان» و«المهام الإلكترونية» و«التسجيلات» و«تقدّم المهارات» موجودة هناك الآن. <a href="https://banan-academy.com/#generator">انتقل إليه ←</a></div>
      <main className="st-main">
        {allowed ? (page === 'paste' ? <PastePage /> : page === 'tasks' ? <AssignmentsPage /> : page === 'recs' ? <RecordingsPage /> : page === 'skills' ? <Progress /> : page === 'admin' && manager ? (
          <>
            <Tabs tabs={[{ id: 'core' as const, label: 'العلاج والإثراء' }, { id: 'library' as const, label: 'الكتب والمصادر' }, { id: 'accounts' as const, label: 'حسابات الطلاب' }, { id: 'tracks' as const, label: 'صلاحيات المسارات' }]} value={adm} onChange={goAdm} />
            <div style={{ marginTop: 14 }}>{adm === 'core' ? <CorePage /> : adm === 'library' ? <LibraryPage /> : adm === 'tracks' ? <TrackAccessPage /> : <AccountsPage />}</div>
          </>
        ) : <MaterialsPage />) : (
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

/** تقدّم الطلاب: المهارات من المهام، وسلّم الحساب الذهني، وسلّم القراءة والإملاء */
function Progress() {
  const allowed = useTracks()
  const [t0, setT] = useState<'skills' | 'paths' | 'mental' | 'spelling' | 'lit'>(/paths/.test(location.hash) ? 'paths' : /mental/.test(location.hash) ? 'mental' : /spelling/.test(location.hash) ? 'spelling' : /lit/.test(location.hash) ? 'lit' : 'skills')
  // المسارات للإدارة وشروق، وللمعلمة اللي إلها صلاحية بس
  const tabs = [{ id: 'skills' as const, label: 'المهارات' }, { id: 'paths' as const, label: '🧭 مسارات بنان' }, ...TRACKS.filter((x) => allowed?.has(x.id))]
  const t = t0 !== 'skills' && t0 !== 'paths' && !allowed?.has(t0) ? 'skills' : t0
  return (
    <>
      {tabs.length > 1 && <Tabs tabs={tabs} value={t}
        onChange={(v) => { setT(v); location.hash = v === 'skills' ? 'skills' : 'skills-' + v }} />}
      <div style={{ marginTop: 14 }}>{t === 'skills' ? <SkillsPage /> : t === 'paths' ? <PathsStaff /> : t === 'mental' ? <MentalReport /> : t === 'spelling' ? <SpellingReport /> : <LitReport />}</div>
    </>
  )
}
