import { CircleAlert, Inbox, RefreshCw } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

export function EmptyState({ icon: Icon = Inbox, title, text, action }: { icon?: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="card empty">
      <span className="empty-icon"><Icon size={30} strokeWidth={1.6} /></span>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {action}
    </div>
  )
}

export function LoadingState({ rows = 3, height = 76 }: { rows?: number; height?: number }) {
  return (
    <div className="grid-cards" role="status" aria-label="جارٍ التحميل">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="skeleton" style={{ height }} />)}
    </div>
  )
}

export function ErrorMessage({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="alert danger" role="alert">
      <CircleAlert size={20} />
      <div className="alert-body">
        <strong>تعذّر تحميل البيانات</strong>
        {message}
      </div>
      {onRetry && (
        <button type="button" className="btn btn-ghost" onClick={onRetry}><RefreshCw size={16} /> إعادة المحاولة</button>
      )}
    </div>
  )
}

export function Notice({ tone = 'info', icon: Icon = CircleAlert, title, children }: { tone?: 'info' | 'warn' | 'ok' | 'danger'; icon?: LucideIcon; title?: string; children: ReactNode }) {
  return (
    <div className={`alert ${tone}`}>
      <Icon size={20} />
      <div className="alert-body">{title && <strong>{title}</strong>}{children}</div>
    </div>
  )
}
