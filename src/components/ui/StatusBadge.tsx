export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'neutral'

export function StatusBadge({ tone = 'neutral', children, plain }: { tone?: Tone; children: React.ReactNode; plain?: boolean }) {
  return <span className={`badge ${tone}${plain ? ' plain' : ''}`}>{children}</span>
}
