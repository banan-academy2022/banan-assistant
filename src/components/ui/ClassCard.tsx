import { BookOpen, Users } from 'lucide-react'
import type { SchoolClass } from '../../data/types'
import { num } from '../../lib/dates'

export function ClassCard({ cls, students, subjects }: { cls: SchoolClass; students: number; subjects?: string }) {
  return (
    <div className="card ccard">
      <div className="ccard-head">
        <h4>{cls.name}</h4>
        {cls.section && <span className="badge info plain">شعبة {cls.section}</span>}
      </div>
      <div className="ccard-meta">
        <span><Users size={15} /> {num(students)} طلاب</span>
        {subjects && <span><BookOpen size={15} /> {subjects}</span>}
      </div>
    </div>
  )
}
