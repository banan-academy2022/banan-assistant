import type { InputHTMLAttributes, ReactNode } from 'react'

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  id: string
  label: string
  hint?: string
  error?: string
  trailing?: ReactNode
}

export function FormField({ id, label, hint, error, trailing, ...rest }: Props) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div style={{ position: 'relative' }}>
        <input id={id} className="input" aria-invalid={!!error} {...rest} />
        {trailing && <div style={{ position: 'absolute', insetInlineEnd: 4, top: 2 }}>{trailing}</div>}
      </div>
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </div>
  )
}
