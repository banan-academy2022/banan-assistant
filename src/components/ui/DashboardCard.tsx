import { ChevronLeft, Lock } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

interface Props {
  title: string
  description?: string
  icon: LucideIcon
  count?: number
  confidential?: boolean
  compact?: boolean
  onClick: () => void
}

/** بطاقة تنقّل رئيسية في لوحات الأدوار */
export function DashboardCard({ title, description, icon: Icon, count, confidential, compact, onClick }: Props) {
  return (
    <button type="button" className={`dcard${compact ? ' compact' : ''}`} onClick={onClick}>
      <div className="dcard-top">
        <span className="dcard-icon"><Icon size={24} strokeWidth={1.7} /></span>
        {confidential ? (
          <span className="badge neutral plain dcard-lock"><Lock size={13} /> سرّي</span>
        ) : count ? (
          <span className="count" aria-label={`${count} عناصر جديدة`}>{count}</span>
        ) : null}
      </div>
      <div>
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
      <span className="dcard-go">فتح <ChevronLeft size={16} /></span>
    </button>
  )
}
