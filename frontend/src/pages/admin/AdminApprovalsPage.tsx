import { useMemo, useState } from 'react'
import { MemberRegistrationReview } from '../../components/admin/MemberRegistrationReview'
import { OrderApplicationReview } from '../../components/admin/OrderApplicationReview'
import { Toast } from '../../components/common/Toast'
import {
  ACCOUNT_LABEL,
  cloneAdminExchanges,
} from '../../mocks/admin'
import './admin.css'

export function AdminApprovalsPage() {
  const [exchanges, setExchanges] = useState(cloneAdminExchanges)
  const [toast, setToast] = useState<string | null>(null)

  const pendingExchanges = useMemo(
    () => exchanges.filter((r) => r.status === 'Pending_Admin'),
    [exchanges],
  )


  function approveExchange(id: string) {
    if (!window.confirm('模擬核准此交換？將更新申請狀態。')) return
    setExchanges((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: 'Approved' } : r)),
    )
    setToast('已核准交換（示範）')
  }

  function rejectExchange(id: string) {
    if (!window.confirm('拒絕此交換並解鎖示範卡片？')) return
    setExchanges((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: 'Rejected' } : r)),
    )
    setToast('已拒絕交換並解除模擬鎖定')
  }

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>審核中心</h2>
          <p>統一處理會員加入、匯款申報和雙方確認的交換提案。</p>
        </div>
      </div>

      <MemberRegistrationReview />

      <OrderApplicationReview />

      <div className="admin-panel">
        <h3>💌 交換審核</h3>
        {pendingExchanges.length === 0 ? (
          <div className="admin-empty">暫無等待管理員審核的交換申請</div>
        ) : (
          pendingExchanges.map((r) => (
            <div key={r.id} className="admin-task">
              <div>
                <b>
                  {r.id} · {r.parties}
                </b>
                <small>{r.description}</small>
              </div>
              <div className="adm-actions">
                <button type="button" onClick={() => approveExchange(r.id)}>
                  核准交換
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() => rejectExchange(r.id)}
                >
                  拒絕
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="adm-note">
        帳號狀態語意：{ACCOUNT_LABEL.Active}／{ACCOUNT_LABEL.Suspended}／
        {ACCOUNT_LABEL.Blacklisted}
        。會員加入與代抽／付款審核已連接資料庫；交換審核目前仍為示範操作。
      </div>

      <Toast message={toast} onClear={() => setToast(null)} />
    </section>
  )
}
