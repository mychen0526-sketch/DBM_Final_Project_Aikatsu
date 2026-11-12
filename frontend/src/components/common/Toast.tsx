import { useEffect } from 'react'

interface ToastProps {
  message: string | null
  onClear: () => void
  durationMs?: number
}

export function Toast({ message, onClear, durationMs = 3200 }: ToastProps) {
  useEffect(() => {
    if (!message) return
    const t = window.setTimeout(onClear, durationMs)
    return () => window.clearTimeout(t)
  }, [message, onClear, durationMs])

  return (
    <div className={`toast ${message ? 'show' : ''}`} role="status">
      {message}
    </div>
  )
}
