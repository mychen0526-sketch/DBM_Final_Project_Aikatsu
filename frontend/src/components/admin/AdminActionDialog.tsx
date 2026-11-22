import { useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Modal } from '../common/Modal'

interface AdminActionDialogProps {
  title: string
  description: string
  confirmLabel: string
  busy: boolean
  defaultReason?: string
  reasonLabel?: string
  onClose: () => void
  onConfirm: (reason: string) => Promise<void>
}

export function AdminActionDialog({
  title, description, confirmLabel, busy, defaultReason, reasonLabel = '取消原因', onClose, onConfirm,
}: AdminActionDialogProps) {
  const titleId = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const submitting = useRef(false)
  const [reason, setReason] = useState(defaultReason ?? '')
  const [error, setError] = useState('')

  useLayoutEffect(() => {
    const trigger = document.activeElement
    formRef.current?.querySelector<HTMLElement>('[data-dialog-initial-focus]')?.focus()
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [])

  useLayoutEffect(() => {
    if (busy) formRef.current?.focus()
  }, [busy])

  function close() {
    if (!busy && !submitting.current) onClose()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
    if (event.key !== 'Tab') return
    const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:enabled, textarea:enabled')
    const first = controls[0]
    const last = controls[controls.length - 1]
    const active = document.activeElement
    if (!first || !last) {
      event.preventDefault()
    } else if (event.shiftKey && (active === first || active === event.currentTarget)) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first.focus()
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || submitting.current) return
    const value = reason.trim()
    if (defaultReason !== undefined && (!value || value.length > 500)) {
      setError(`請填寫 1 至 500 字的${reasonLabel}。`)
      return
    }
    submitting.current = true
    setError('')
    try {
      await onConfirm(value)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失敗，請重試。')
    } finally {
      submitting.current = false
    }
  }

  return (
    <Modal open onClose={close} labelledBy={titleId}>
      <form ref={formRef} tabIndex={-1} onSubmit={submit} onKeyDown={handleKeyDown}>
        <div className="modalhead">
          <h2 id={titleId}>{title}</h2>
          <button className="close" type="button" aria-label="關閉" disabled={busy} onClick={close}>×</button>
        </div>
        <p>{description}</p>
        {defaultReason !== undefined && (
          <label className="adm-action-reason">
            {reasonLabel}
            <textarea
              className="adm-input"
              rows={3}
              required
              maxLength={500}
              data-dialog-initial-focus
              disabled={busy}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="adm-actions adm-dialog-actions">
          <button className="adm-button alt" type="button" data-dialog-initial-focus={defaultReason === undefined ? '' : undefined} disabled={busy} onClick={close}>
            返回
          </button>
          <button className="adm-button" type="submit" disabled={busy}>
            {busy ? '處理中…' : confirmLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}
