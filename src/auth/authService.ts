/**
 * خدمة المصادقة.
 * - SupabaseAuthService: الوضع الحقيقي. الدخول باسم المستخدم وكلمة المرور، والحسابات تنشئها الإدارة فقط.
 *   الدور يُقرأ من قاعدة البيانات، وكلمات المرور مشفّرة (bcrypt) ولا تُعرض أبدًا.
 * - DemoAuthService: نموذج للمعاينة فقط، غير آمن.
 */
import type { RoleId, User } from '../data/types'
import { DEMO_PASSWORD, demoUsers } from '../data/demo'
import { isLive, supabase } from '../lib/supabase'
import { DB_TO_ROLE } from '../data/api'

export type Session = { kind: 'active'; user: User }

export interface AuthService {
  readonly isPrototype: boolean
  signIn(username: string, password: string): Promise<Session>
  signOut(): Promise<void>
  restore(): Promise<Session | null>
  onChange(cb: (s: Session | null) => void): () => void
  needsBootstrap(): Promise<boolean>
  bootstrap(code: string, username: string, fullName: string, password: string): Promise<Session>
  changePassword(newPassword: string): Promise<void>
}

export const usernameEmail = (u: string) => `${u.trim().toLowerCase()}@users.banan.academy`

const ERRORS: [RegExp, string][] = [
  [/invalid login credentials/i, 'اسم المستخدم أو كلمة المرور غير صحيحة.'],
  [/banned/i, 'هذا الحساب غير نشط. يُرجى مراجعة الإدارة.'],
  [/rate limit|too many/i, 'محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة.'],
  [/should be different/i, 'كلمة المرور الجديدة يجب أن تختلف عن السابقة.'],
  [/at least|weak/i, 'كلمة المرور ضعيفة: ٨ أحرف على الأقل.'],
  [/fetch|network/i, 'تعذّر الاتصال بالخادم. تحقق من الإنترنت.'],
]
const tr = (m: string) => ERRORS.find(([r]) => r.test(m))?.[1] ?? m

class SupabaseAuthService implements AuthService {
  readonly isPrototype = false
  private sb = supabase!

  private async load(userId: string): Promise<Session> {
    const { data, error } = await this.sb.from('profiles')
      .select('id, full_name, username, role, active, must_change_password, created_at').eq('id', userId).single()
    if (error || !data) throw new Error('تعذّر تحميل بيانات الحساب.')
    if (!data.active || !DB_TO_ROLE[data.role]) {
      await this.sb.auth.signOut()
      throw new Error('هذا الحساب غير نشط. يُرجى مراجعة الإدارة.')
    }
    const role: RoleId = DB_TO_ROLE[data.role]
    return {
      kind: 'active',
      user: {
        id: data.id, fullName: data.full_name, email: '', username: data.username ?? '', role, active: true,
        createdAt: data.created_at, mustChange: data.must_change_password,
      },
    }
  }

  async signIn(username: string, password: string) {
    const { data, error } = await this.sb.auth.signInWithPassword({ email: usernameEmail(username), password })
    if (error) throw new Error(tr(error.message))
    return this.load(data.user.id)
  }

  async signOut() {
    await this.sb.auth.signOut()
  }

  async restore() {
    const { data } = await this.sb.auth.getSession()
    const u = data.session?.user
    if (!u) return null
    try {
      return await this.load(u.id)
    } catch {
      return null
    }
  }

  onChange(cb: (s: Session | null) => void) {
    const { data } = this.sb.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') cb(null)
    })
    return () => data.subscription.unsubscribe()
  }

  async needsBootstrap() {
    const { data, error } = await this.sb.rpc('needs_bootstrap')
    if (error) return false
    return Boolean(data)
  }

  async bootstrap(code: string, username: string, fullName: string, password: string) {
    const { error } = await this.sb.rpc('bootstrap_admin', { p_code: code, p_username: username, p_full_name: fullName, p_password: password })
    if (error) throw new Error(tr(error.message))
    return this.signIn(username, password)
  }

  async changePassword(newPassword: string) {
    if (newPassword.length < 8) throw new Error('كلمة المرور يجب ألا تقل عن ٨ أحرف.')
    const { error } = await this.sb.auth.updateUser({ password: newPassword })
    if (error) throw new Error(tr(error.message))
    const r = await this.sb.rpc('complete_password_change')
    if (r.error) throw new Error(tr(r.error.message))
  }
}

const KEY = 'banan.demo.session'
const store = () => {
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

class DemoAuthService implements AuthService {
  readonly isPrototype = true
  async signIn(username: string, password: string): Promise<Session> {
    await new Promise((r) => setTimeout(r, 400))
    const user = demoUsers.find((u) => u.email.split('@')[0] === username.trim().toLowerCase())
    if (!user || password !== DEMO_PASSWORD) throw new Error('اسم المستخدم أو كلمة المرور غير صحيحة.')
    try {
      store()?.setItem(KEY, user.id)
    } catch {
      /* التخزين غير متاح */
    }
    return { kind: 'active', user }
  }
  async signOut() {
    try {
      store()?.removeItem(KEY)
    } catch {
      /* تجاهل */
    }
  }
  async restore(): Promise<Session | null> {
    try {
      const u = demoUsers.find((x) => x.id === store()?.getItem(KEY))
      return u ? { kind: 'active', user: u } : null
    } catch {
      return null
    }
  }
  onChange() {
    return () => {}
  }
  async needsBootstrap() {
    return false
  }
  async bootstrap(): Promise<Session> {
    throw new Error('غير متاح في النسخة التجريبية.')
  }
  async changePassword() {
    throw new Error('غير متاح في النسخة التجريبية.')
  }
}

export const authService: AuthService = isLive ? new SupabaseAuthService() : new DemoAuthService()
