import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ORDER_APPLICATION_STATUS_LABEL, type AdminOrderApplication, type OrderApplicationStatus, type OrderApplicationReviewAction } from '@yuto-aikatsu/shared'
import { fetchAdminOrderApplications, reviewOrderApplication } from '../../services/api/order-applications'
import { Modal } from '../common/Modal'
import { Mark } from '../common/Mark'

const money = (value: number) => `NT$ ${value.toLocaleString('zh-TW')}`
type Dialog = { application: AdminOrderApplication; action: OrderApplicationReviewAction }

export function OrderApplicationReview() {
  const [applications, setApplications] = useState<AdminOrderApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [message, setMessage] = useState('')
  const [filter, setFilter] = useState<OrderApplicationStatus | ''>('Pending')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const load = useCallback(async () => {
    setLoading(true)
    setLoadError('')
    try { setApplications((await fetchAdminOrderApplications()).applications) }
    catch (err) { setLoadError(err instanceof Error ? err.message : '無法讀取申請列表') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  const visible = applications.filter(app => !filter || app.status === filter)

  function open(application: AdminOrderApplication, action: Dialog['action']) {
    setReviewError(''); setReason(''); setMessage(''); setDialog({ application, action })
  }
  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dialog || busyRef.current) return
    busyRef.current = true; setBusy(true); setReviewError('')
    try {
      const result = await reviewOrderApplication(dialog.application.id, dialog.action, {
        payment_id: dialog.application.payment_id, ...(dialog.action !== 'approve' ? { reason: reason.trim() } : {}),
      })
      setDialog(null)
      setMessage(result.status === 'Approved' ? `已核准 ${result.application_id}，正式訂單為 ${result.order_id}`
        : result.status === 'Revision_Required' ? `已請 ${result.application_id} 會員補正，重新回報後再審核` : `已拒絕 ${result.application_id}，會員可查看原因`)
      await load()
    } catch (err) { setReviewError(err instanceof Error ? err.message : '無法確認審核結果，請重新整理列表確認') }
    finally { busyRef.current = false; setBusy(false) }
  }

  return <section className="admin-panel" aria-labelledby="order-review-title">
    <h3 id="order-review-title"><Mark name="b" /> 代抽／付款審核</h3>
    <p>核對實際收款後才核准；資料有誤可請會員補正，補正與拒絕皆須填寫原因。</p>
    <div className="adm-actions">
      <label htmlFor="application-review-filter">申請狀態 </label>
      <select id="application-review-filter" className="adm-input" value={filter} disabled={loading || busy}
        onChange={e => setFilter(e.target.value as OrderApplicationStatus | '')}>
        <option value="">全部狀態</option>
        {Object.entries(ORDER_APPLICATION_STATUS_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      <button type="button" className="adm-button alt" onClick={() => { setReviewError(''); void load() }} disabled={loading || busy}>重新整理申請</button>
      <Link className="adm-link-btn" to="/admin/orders">查看正式訂單 →</Link>
    </div>
    {message && <p role="status">{message}</p>}
    {loadError && <p role="alert">{loadError}</p>}
    {reviewError && !dialog && <p role="alert">{reviewError}</p>}
    {loading ? <p role="status">載入申請中…</p> : !loadError && <div className="admin-table-scroll">
      <table className="admin-table"><thead><tr>
        <th>申請／批次</th><th>會員</th><th>抽數</th><th>應付／已報</th><th>匯款資訊</th><th>狀態</th><th>操作</th>
      </tr></thead><tbody>
        {!visible.length ? <tr><td colSpan={7}>目前沒有符合狀態的代抽申請</td></tr> : visible.map(app => {
          const memberAvailable = app.member_approval_status === 'Approved' && app.member_account_status === 'Active'
          return <tr key={app.id} data-application-id={app.id}>
            <td><b>{app.id}</b><small className="small">{app.batch_name}</small></td>
            <td>{app.member_nickname}<small className="small">會員 {app.member_id}{!memberAvailable && '（尚未核准或已停用）'}</small></td>
            <td>{app.draw_count} 抽</td>
            <td>{money(app.amount)}<small className="small">已匯合計 {money(app.actual_amount)}</small></td>
            <td>{app.payments.map((payment, index) => <small key={payment.payment_id} className="small">第 {index + 1} 筆 {money(payment.transfer_amount)} · 後五碼 {payment.transfer_last_five} · {new Date(payment.transfer_at).toLocaleString('zh-TW')}</small>)}</td>
            <td><span className={`adm-badge ${app.status === 'Approved' ? 'ok' : app.status === 'Rejected' ? 'fail' : 'wait'}`}>{ORDER_APPLICATION_STATUS_LABEL[app.status]}</span>
              {app.rejection_reason && <small className="small">原因：{app.rejection_reason}</small>}</td>
            <td>{app.status === 'Pending' ? <div className="adm-actions">
              <button type="button" className="adm-button alt" disabled={busy || !memberAvailable} onClick={() => open(app, 'approve')}>付款確認、成立訂單</button>
              <button type="button" className="adm-button alt" disabled={busy} onClick={() => open(app, 'request-revision')}>請會員補正</button>
              <button type="button" className="adm-button alt" disabled={busy} onClick={() => open(app, 'reject')}>拒絕</button>
            </div> : <span>{app.status === 'Revision_Required' ? '等待會員補正' : '已審核'}</span>}</td>
          </tr>
        })}
      </tbody></table>
    </div>}

    <Modal open={dialog !== null} onClose={() => { if (!busyRef.current) setDialog(null) }}>
      {dialog && <form onSubmit={review}>
        <div className="modalhead"><h2>{dialog.action === 'approve' ? '確認核准申請' : dialog.action === 'request-revision' ? '請會員補正匯款資料' : '拒絕代抽申請'}</h2>
          <button type="button" className="close" aria-label="關閉" disabled={busy} onClick={() => setDialog(null)}>×</button></div>
        <p>{dialog.application.id} · {dialog.application.member_nickname} · {dialog.application.batch_name}</p>
        <p>{dialog.application.draw_count} 抽 · 應付 {money(dialog.application.amount)} · 已匯合計 {money(dialog.application.actual_amount)}（{dialog.application.payments.length} 筆）</p>
        {dialog.action === 'approve' ? <p>確認已核對每一筆收款後送出，系統會建立待抽的正式訂單。</p> :
          dialog.action === 'request-revision' ? <p>會員會再回報一筆新的匯款，不會修改已經回報的那一筆。回報合計只供參考，是否成立訂單請依實際對帳決定。</p> : null}
        {dialog.action !== 'approve' && <label htmlFor="order-rejection-reason">{dialog.action === 'request-revision' ? '補正說明' : '拒絕原因'}（會員會看到）
            <textarea id="order-rejection-reason" className="adm-input" required maxLength={500} rows={4}
              style={{ maxWidth: 'none', width: '100%', boxSizing: 'border-box' }} disabled={busy}
              value={reason} onChange={e => setReason(e.target.value)} /></label>}
        {reviewError && <p role="alert">{reviewError}</p>}
        <div className="adm-actions" style={{ marginTop: 18 }}>
          <button type="button" className="adm-button alt" disabled={busy} onClick={() => setDialog(null)}>取消</button>
          <button type="submit" className="adm-button" disabled={busy || (dialog.action !== 'approve' && !reason.trim())}>
            {busy ? '處理中…' : dialog.action === 'approve' ? '確認核准並建立訂單' : dialog.action === 'request-revision' ? '確認請會員補正' : '確認拒絕申請'}
          </button>
        </div>
      </form>}
    </Modal>
  </section>
}
