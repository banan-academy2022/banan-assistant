import type { LucideIcon } from 'lucide-react'
import { num } from '../../lib/dates'

export function StatTile({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value?: number }) {
  return (
    <div className="card stat">
      <span className="stat-icon"><Icon size={22} strokeWidth={1.7} /></span>
      <div>
        <div className="stat-val">{value === undefined ? '—' : num(value)}</div>
        <div className="stat-label">{label}</div>
      </div>
    </div>
  )
}
