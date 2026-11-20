import { useRef, useState, type FormEvent } from 'react'
import { ORDER_APPLICATION_STATUS_LABEL, type OrderApplication, type PaymentCorrectionRequest } from '@yuto-aikatsu/shared'
import { ApiError } from '../../services/api/client'
import { correctOrderApplicationPayment } from '../../services/api/order-applications'
import { Modal } from '../common/Modal'

export function PaymentCorrection({ application, onUpdated, onReload }: {
  application: OrderApplication
  onUpdated: (application: OrderApplication) => void
  onReload: () => void
}) {
  const [open, setOpen] = useState(false)
  const [lastFive, setLastFive] = useState('')
  const [amount, setAmount] = useState('')
  const [transferAt, setTransferAt] = useState('')
  const [pending, setPending] = useState<PaymentCorrectionRequest | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const frozen = busy || !!pending

  function show() {
    if (!pending) {
      setLastFive('')
      setAmount('')
      setTransferAt('')
      setError('')
    }
    setMessage(''); setOpen(true)
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busyRef.current) return
    const date = new Date(transferAt), value = Number(amount)
    if (!pending && (!/^\d{5}$/.test(lastFive) || !amount.trim() || !Number.isSafeInteger(value) || value < 0 || value > 2147483647 || !Number.isFinite(date.getTime()))) {
      setError('請填寫後五碼、實際匯款金額與有效時間'); return
    }
    const input = pending ?? { submission_key: crypto.randomUUID(), payment_id: application.payment_id,
      transfer_last_five: lastFive, transfer_amount: value, transfer_at: date.toISOString() }
    busyRef.current = true; setBusy(true); setPending(input); setError('')
    try {
      const response = await correctOrderApplicationPayment(application.id, input)
      setPending(null); setOpen(false)
      setMessage(`已送出新的一筆匯款，目前狀態：${ORDER_APPLICATION_STATUS_LABEL[response.application.status]}`)
      onUpdated(response.application)
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.code !== 'SUBMISSION_CONFLICT') setPending(null)
      setError(err instanceof ApiError ? err.message : '無法確認補正結果，請重試相同資料，或重新整理申請確認。')
    } finally { busyRef.current = false; setBusy(false) }
  }

  return <>
    {(application.status === 'Revision_Required' || pending) && <div className="orders-actions">
      <button type="button" className="btn primary" onClick={show}>{pending ? '繼續送出這筆匯款' : '回報另一筆匯款'}</button>
    </div>}
    {message && <p role="status">{message}</p>}
    <Modal open={open} onClose={() => { if (!busyRef.current) setOpen(false) }}>
      <form onSubmit={submit} className="payment-correction">
        <div className="modalhead"><h2>回報新的一筆匯款</h2>
          <button type="button" className="close" aria-label="關閉" disabled={busy} onClick={() => setOpen(false)}>×</button></div>
        <p>{application.id} · {application.batch_name}</p>
        <p>{application.draw_count} 抽 · 應付 NT$ {application.amount.toLocaleString('zh-TW')}</p>
        {application.rejection_reason && <div className="order-reason"><b>管理員說明：</b>{application.rejection_reason}</div>}
        <p className="note">先前的匯款會原樣保留。請填這次另外匯出的後五碼、金額和時間。</p>
        <ul className="order-payments">
          {application.payments.map((payment, index) => <li key={payment.payment_id}>
            第 {index + 1} 筆 · NT$ {payment.transfer_amount.toLocaleString('zh-TW')} · 後五碼 {payment.transfer_last_five} · {new Date(payment.transfer_at).toLocaleString('zh-TW')}
          </li>)}
        </ul>
        <fieldset disabled={frozen}>
          <label htmlFor="correction-last-five">匯款帳號後五碼
            <input id="correction-last-five" className="field" inputMode="numeric" pattern="[0-9]{5}" maxLength={5} required value={lastFive} onChange={e => setLastFive(e.target.value)} />
          </label>
          <label htmlFor="correction-amount">這次匯款金額（NT$）
            <input id="correction-amount" className="field" type="number" min={0} max={2147483647} step={1} required value={amount} onChange={e => setAmount(e.target.value)} />
          </label>
          <label htmlFor="correction-transfer-at">匯款時間
            <input id="correction-transfer-at" className="field" type="datetime-local" required value={transferAt} onChange={e => setTransferAt(e.target.value)} />
          </label>
        </fieldset>
        {error && <div className="info" role="alert"><p>{error}</p>
          <button type="button" className="btn soft" disabled={busy} onClick={() => { setOpen(false); onReload() }}>重新整理申請</button></div>}
        <div className="orders-actions">
          <button type="button" className="btn soft" disabled={busy} onClick={() => setOpen(false)}>取消</button>
          <button type="submit" className="btn primary" disabled={busy}>{busy ? '送出中…' : pending ? '重試這筆匯款' : '送出這筆匯款，重新審核'}</button>
        </div>
      </form>
    </Modal>
  </>
}
