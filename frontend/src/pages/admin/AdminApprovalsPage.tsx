import { useMemo, useState } from 'react'
import { Toast } from '../../components/common/Toast'
import {
  ACCOUNT_LABEL,
  APPLICATION_LABEL,
  APPROVAL_LABEL,
  cloneAdminApplications,
  cloneAdminExchanges,
  cloneAdminMembers,
  cloneAdminOrders,
  type AdminApplicationStatus,
  type AdminApprovalStatus,
  type AdminMemberMock,
} from '../../mocks/admin'
import './admin.css'

function money(value: number) {
  return `NT$ ${value.toLocaleString('zh-TW')}`
}

function approvalTone(status: string): 'ok' | 'wait' | 'fail' {
  if (['Approved', 'Completed', 'Active'].includes(status)) return 'ok'
  if (
    ['Rejected', 'Cancelled', 'Suspended', 'Blacklisted'].includes(status)
  ) {
    return 'fail'
  }
  return 'wait'
}

export function AdminApprovalsPage() {
  const [members, setMembers] = useState(cloneAdminMembers)
  const [applications, setApplications] = useState(cloneAdminApplications)
  const [orders, setOrders] = useState(cloneAdminOrders)
  const [exchanges, setExchanges] = useState(cloneAdminExchanges)
  const [toast, setToast] = useState<string | null>(null)

  const pendingMembers = useMemo(
    () => members.filter((m) => m.approval === 'Pending'),
    [members],
  )
  const pendingApps = useMemo(
    () =>
      applications.filter((a) =>
        ['Pending', 'Revision_Required'].includes(a.status),
      ),
    [applications],
  )
  const pendingExchanges = useMemo(
    () => exchanges.filter((r) => r.status === 'Pending_Admin'),
    [exchanges],
  )

  function reviewMember(id: string, status: AdminApprovalStatus) {
    setMembers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, approval: status } : m)),
    )
    const m = members.find((x) => x.id === id)
    setToast(`已更新 ${m?.nickname ?? id} 的註冊審核狀態`)
  }

  function reviewApplication(id: string, status: AdminApplicationStatus) {
    const app = applications.find((x) => x.id === id)
    if (!app) return

    let reason: string | undefined
    if (status === 'Rejected' || status === 'Revision_Required') {
      const input = window.prompt(
        status === 'Rejected' ? '請輸入拒絕原因' : '請輸入補正原因',
        '請確認匯款資料',
      )
      if (input === null) return
      reason = input.trim() || undefined
    }

    if (status === 'Approved') {
      const newId = `O${String(100 + orders.length)}`
      setOrders((prev) => [
        {
          id: newId,
          member_id: app.member_id,
          member_nickname: app.member_nickname,
          batch_id: app.batch_id,
          draw_count: app.draw_count,
          drawn_count: 0,
          total_price: app.amount,
          status: 'Pending_Draw',
          source: app.id,
        },
        ...prev,
      ])
    }

    setApplications((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              status,
              reason: reason ?? a.reason,
            }
          : a,
      ),
    )
    setToast(
      status === 'Approved'
        ? '已核准申請並建立正式訂單'
        : '已更新申請狀態',
    )
  }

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

  function memberLabel(m: AdminMemberMock) {
    return (
      <>
        <b>{m.nickname}</b>
        <small className="small">
          {m.name} · {m.id}
        </small>
      </>
    )
  }

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>審核中心</h2>
          <p>統一處理會員加入、匯款申報和雙方確認的交換提案。</p>
        </div>
      </div>

      <div className="admin-panel">
        <h3>👥 會員加入審核</h3>
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>會員</th>
                <th>聯絡資訊</th>
                <th>目前狀態</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {pendingMembers.length === 0 ? (
                <tr>
                  <td colSpan={4}>目前無待審核會員</td>
                </tr>
              ) : (
                pendingMembers.map((m) => (
                  <tr key={m.id}>
                    <td>{memberLabel(m)}</td>
                    <td>{m.phone}</td>
                    <td>
                      <span className={`adm-badge ${approvalTone(m.approval)}`}>
                        {APPROVAL_LABEL[m.approval]}
                      </span>
                    </td>
                    <td>
                      <div className="adm-actions">
                        <button
                          type="button"
                          onClick={() => reviewMember(m.id, 'Approved')}
                        >
                          核准
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => reviewMember(m.id, 'Rejected')}
                        >
                          拒絕
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="admin-panel">
        <h3>💳 代抽／付款審核</h3>
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>申請／批次</th>
                <th>會員</th>
                <th>抽數</th>
                <th>應付／已報</th>
                <th>匯款後五碼</th>
                <th>狀態</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {pendingApps.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    暫無待審核代抽申請。可先到前台「代抽下單」提交一筆。
                  </td>
                </tr>
              ) : (
                pendingApps.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <b>{a.id}</b>
                      <small className="small">{a.batch_name}</small>
                    </td>
                    <td>{a.member_nickname}</td>
                    <td>{a.draw_count} 抽</td>
                    <td>
                      {money(a.amount)}
                      <small className="small">
                        已回報 {money(a.actual_amount)}
                      </small>
                    </td>
                    <td>{a.transfer_last_five}</td>
                    <td>
                      <span className={`adm-badge ${approvalTone(a.status)}`}>
                        {APPLICATION_LABEL[a.status]}
                      </span>
                    </td>
                    <td>
                      <div className="adm-actions">
                        <button
                          type="button"
                          onClick={() => reviewApplication(a.id, 'Approved')}
                        >
                          付款確認、成立訂單
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() =>
                            reviewApplication(a.id, 'Revision_Required')
                          }
                        >
                          要求補正
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => reviewApplication(a.id, 'Rejected')}
                        >
                          拒絕
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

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
        。正式審核須後端 Transaction；此頁為前端示範操作。
      </div>

      <Toast message={toast} onClear={() => setToast(null)} />
    </section>
  )
}
