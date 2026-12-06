import { Check, ChevronLeft } from 'lucide-react'
import type { ReactNode, SelectHTMLAttributes } from 'react'
import { Dialog } from './Dialog'

/** تبويبات بسيطة داخل الصفحة */
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={value === t.id} className="tab" onClick={() => onChange(t.id)}>
          {t.label}
          {t.count !== undefined && <span className="tab-count">{t.count.toLocaleString('ar-EG')}</span>}
        </button>
      ))}
    </div>
  )
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  id: string
  label: string
  hint?: string
  options: { value: string | number; label: string }[]
  placeholder?: string
}
export function SelectField({ id, label, hint, options, placeholder, ...rest }: SelectProps) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="input" {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  )
}

export function Checkbox({ checked, onChange, label, sub }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; sub?: ReactNode }) {
  return (
    <label className={`check${checked ? ' on' : ''}`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="check-box" aria-hidden="true">{checked && <Check size={14} strokeWidth={3} />}</span>
      <span className="check-text">{label}{sub && <small>{sub}</small>}</span>
    </label>
  )
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'تأكيد', danger, busy, onConfirm, onClose }: {
  open: boolean; title: string; message: ReactNode; confirmLabel?: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onClose: () => void
}) {
  return (
    <Dialog open={open} title={title} onClose={onClose}
      footer={<>
        <button type="button" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={onConfirm}>{busy ? 'لحظة…' : confirmLabel}</button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>إلغاء</button>
      </>}>
      <div style={{ color: 'var(--ink-2)' }}>{message}</div>
    </Dialog>
  )
}

/** صف قائمة قابل للنقر */
export function Row({ title, sub, leading, trailing, onClick }: { title: ReactNode; sub?: ReactNode; leading?: ReactNode; trailing?: ReactNode; onClick?: () => void }) {
  const body = (
    <>
      {leading}
      <div className="row-main"><div className="row-title">{title}</div>{sub && <div className="row-sub">{sub}</div>}</div>
      {trailing}
      {onClick && <ChevronLeft size={18} className="row-go" />}
    </>
  )
  return onClick ? <button type="button" className="row" onClick={onClick}>{body}</button> : <div className="row">{body}</div>
}

/** قسم بعنوان داخل الصفحة */
export function Panel({ title, action, children, icon }: { title: ReactNode; action?: ReactNode; children: ReactNode; icon?: ReactNode }) {
  return (
    <section className="card panel">
      <div className="panel-head">
        <h3>{icon}{title}</h3>
        {action}
      </div>
      <div className="panel-body">{children}</div>
    </section>
  )
}

export function Toast({ message, tone = 'ok', onClose }: { message: string; tone?: 'ok' | 'danger'; onClose: () => void }) {
  return (
    <div className={`toast ${tone}`} role="status" onClick={onClose}>{message}</div>
  )
}
