import type { Student } from '../../data/types'
import { Avatar } from './Avatar'
import { StatusBadge } from './StatusBadge'

export function StudentCard({ student, className }: { student: Student; className: string }) {
  return (
    <div className="card scard">
      <Avatar name={student.fullName} />
      <div style={{ flex: 1 }}>
        <h4>{student.fullName}</h4>
        <small>{className}</small>
      </div>
      <StatusBadge tone={student.active ? 'ok' : 'neutral'}>{student.active ? 'نشط' : 'غير نشط'}</StatusBadge>
    </div>
  )
}
