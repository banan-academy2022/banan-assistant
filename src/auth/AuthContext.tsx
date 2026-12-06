import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import type { User } from '../data/types'
import { authService } from './authService'
import type { Session } from './authService'
import { ALL_PERMISSIONS, can as canFn, demoPermissions } from '../permissions/permissions'
import type { Permission } from '../permissions/permissions'
import { permissionsApi } from '../data/api'
import { isLive } from '../lib/supabase'

interface AuthState {
  user: User | null
  ready: boolean
  isPrototype: boolean
  permissions: Set<Permission>
  can: (p?: Permission | Permission[]) => boolean
  signIn: (username: string, password: string) => Promise<void>
  signOut: () => Promise<void>
  bootstrap: (code: string, username: string, fullName: string, password: string) => Promise<void>
  changePassword: (pw: string) => Promise<void>
  reloadPermissions: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [ready, setReady] = useState(false)
  const [serverPerms, setServerPerms] = useState<string[]>([])
  const user = session?.user ?? null

  useEffect(() => {
    authService.restore().then((s) => {
      setSession(s)
      setReady(true)
    })
    return authService.onChange((s) => s === null && setSession(null))
  }, [])

  const reloadPermissions = useCallback(async () => {
    if (!isLive || !user) return
    try {
      setServerPerms(await permissionsApi.mine())
    } catch {
      setServerPerms([])
    }
  }, [user])

  useEffect(() => {
    reloadPermissions()
  }, [reloadPermissions])

  const signIn = useCallback(async (username: string, password: string) => {
    setSession(await authService.signIn(username, password))
  }, [])
  const signOut = useCallback(async () => {
    await authService.signOut()
    setSession(null)
  }, [])
  const bootstrap = useCallback(async (code: string, username: string, fullName: string, password: string) => {
    setSession(await authService.bootstrap(code, username, fullName, password))
  }, [])
  const changePassword = useCallback(async (pw: string) => {
    await authService.changePassword(pw)
    setSession((s) => (s ? { ...s, user: { ...s.user, mustChange: false } } : s))
  }, [])

  // الإدارة تملك كل الصلاحيات؛ غيرها من قاعدة البيانات (أو القيم التجريبية)
  const permissions = useMemo<Set<Permission>>(() => {
    if (!user) return new Set()
    if (user.role === 'admin') return new Set([...ALL_PERMISSIONS, 'confidential.view'])
    return isLive ? new Set(serverPerms) : demoPermissions(user.role)
  }, [user, serverPerms])

  const value: AuthState = {
    user, ready, isPrototype: authService.isPrototype, permissions,
    can: (p) => (user?.role === 'admin' ? true : canFn(permissions, p)),
    signIn, signOut, bootstrap, changePassword, reloadPermissions,
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth must be used inside AuthProvider')
  return v
}
