import { ChevronRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

interface Props {
  title: string
  subtitle?: string
  icon?: LucideIcon
  onBack?: () => void
  backLabel?: string
  actions?: ReactNode
}

export function PageHeader({ title, subtitle, icon: Icon, onBack, backLabel = 'الرئيسية', actions }: Props) {
  return (
    <div>
      {onBack && (
        <button type="button" className="crumb" onClick={onBack}>
          <ChevronRight size={16} /> {backLabel}
        </button>
      )}
      <header className="phead">
        <div className="phead-main">
          {Icon && <span className="phead-icon"><Icon size={26} strokeWidth={1.7} /></span>}
          <div>
            <h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}
          </div>
        </div>
        {actions && <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>{actions}</div>}
      </header>
    </div>
  )
}
