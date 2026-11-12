import type { CSSProperties } from 'react'

interface StatusBadgeProps {
  status: string
  label?: string
  tone?: 'ok' | 'wait' | 'fail' | 'default'
}

const TONE_STYLE: Record<NonNullable<StatusBadgeProps['tone']>, CSSProperties> = {
  ok: { background: '#e5f8ef', color: '#278460' },
  wait: { background: '#fff2db', color: '#996a1c' },
  fail: { background: '#ffe6ec', color: '#c33c65' },
  default: { background: 'var(--pale)', color: 'var(--pink)' },
}

export function StatusBadge({ status, label, tone = 'default' }: StatusBadgeProps) {
  return (
    <span className="tag" style={TONE_STYLE[tone]}>
      {label ?? status}
    </span>
  )
}
