import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Modal } from '../../components/common/Modal'
import { Toast } from '../../components/common/Toast'
import {
  ORDER_LABEL,
  cloneAdminBatches,
  cloneAdminMembers,
  cloneAdminOrders,
  type AdminOrderMock,
  type AdminOrderStatus,
} from '../../mocks/admin'
import './admin.css'

function money(value: number) {
  return `NT$ ${value.toLocaleString('zh-TW')}`
}

function orderTone(status: AdminOrderStatus): 'ok' | 'wait' | 'fail' {
  if (status === 'Completed') return 'ok'
  return 'wait'
}

export function AdminOrdersPage() {
  const [orders, setOrders] = useState(cloneAdminOrders)
  const [batches] = useState(cloneAdminBatches)
  const [members] = useState(cloneAdminMembers)
  const [toast, setToast] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const approvedMembers = useMemo(
    () => members.filter((m) => m.approval === 'Approved'),
    [members],
  )

  const [memberId, setMemberId] = useState(
    () => approvedMembers[0]?.id ?? '',
  )
  const [batchId, setBatchId] = useState(() => batches[0]?.id ?? '')
  const [drawCount, setDrawCount] = useState(10)
  const [total, setTotal] = useState(() => {
    const b = batches[0]
    return b ? b.unit_price : 0
  })

  function batchName(id: string) {
    return batches.find((b) => b.id === id)?.name ?? id
  }

  function openCreate() {
    const b = batches.find((x) => x.id === batchId) ?? batches[0]
    const m = approvedMembers[0]
    setMemberId(m?.id ?? '')
    setBatchId(b?.id ?? '')
    setDrawCount(b?.unit_draw_count ?? 10)
    setTotal(b ? b.unit_price : 0)
    setCreating(true)
  }

  function syncTotal(nextBatchId: string, nextCount: number) {
    const b = batches.find((x) => x.id === nextBatchId)
    if (!b || !(nextCount > 0)) {
      setTotal(0)
      return
    }
    setTotal(Math.round((b.unit_price * nextCount) / b.unit_draw_count))
  }

  function saveManualOrder() {
    if (!(drawCount > 0 && total >= 0) || !memberId || !batchId) {
      setToast('抽數與金額不正確')
      return
    }
    const member = members.find((m) => m.id === memberId)
    const id = `O${String(100 + orders.length)}`
    const next: AdminOrderMock = {
      id,
      member_id: memberId,
      member_nickname: member?.nickname ?? memberId,
      batch_id: batchId,
      draw_count: drawCount,
      drawn_count: 0,
      total_price: total,
      status: 'Pending_Draw',
      source: '管理員手動建立',
    }
    setOrders((prev) => [next, ...prev])
    setCreating(false)
    setToast(`已建立示範訂單 ${id}`)
  }

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>正式訂單與代抽進度</h2>
          <p>依會員、批次查詢已成立訂單；可由管理員直接建立歷史訂單。</p>
        </div>
        <button type="button" className="adm-button" onClick={openCreate}>
          ＋ 管理員新增訂單
        </button>
      </div>

      <div className="admin-panel">
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>訂單</th>
                <th>會員／批次</th>
                <th>抽卡進度</th>
                <th>金額</th>
                <th>狀態</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={6}>目前沒有正式訂單</td>
                </tr>
              ) : (
                orders.map((o) => {
                  const pct =
                    o.draw_count > 0
                      ? Math.round((100 * o.drawn_count) / o.draw_count)
                      : 0
                  return (
                    <tr key={o.id}>
                      <td>
                        <b>{o.id}</b>
                        <small className="small">{o.source}</small>
                      </td>
                      <td>
                        {o.member_nickname}
                        <small className="small">
                          {batchName(o.batch_id)}
                        </small>
                      </td>
                      <td>
                        <div
                          className="admin-progress"
                          style={{ margin: '0 0 6px' }}
                        >
                          <span style={{ width: `${pct}%` }} />
                        </div>
                        {o.drawn_count} / {o.draw_count} 抽
                      </td>
                      <td>{money(o.total_price)}</td>
                      <td>
                        <span className={`adm-badge ${orderTone(o.status)}`}>
                          {ORDER_LABEL[o.status]}
                        </span>
                      </td>
                      <td>
                        <div className="adm-actions">
                          <Link
                            className="adm-link-btn"
                            to={`/admin/draw-results?order=${o.id}`}
                          >
                            登錄抽卡
                          </Link>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={creating} onClose={() => setCreating(false)}>
        <div className="modalhead">
          <h2>＋ 手動建立正式訂單</h2>
          <button
            type="button"
            className="close"
            onClick={() => setCreating(false)}
            aria-label="關閉"
          >
            ×
          </button>
        </div>
        <p className="admin-subtitle">
          管理員可手動建立歷史訂單，不需先有 ORDER_APPLICATIONS。
        </p>
        <div className="adm-form">
          <label>
            會員
            <select
              className="adm-input"
              style={{ maxWidth: 'none' }}
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
            >
              {approvedMembers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nickname} ({m.id})
                </option>
              ))}
            </select>
          </label>
          <label>
            代抽批次
            <select
              className="adm-input"
              style={{ maxWidth: 'none' }}
              value={batchId}
              onChange={(e) => {
                const next = e.target.value
                setBatchId(next)
                syncTotal(next, drawCount)
              }}
            >
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            抽數
            <input
              className="adm-input"
              style={{ maxWidth: 'none' }}
              type="number"
              min={1}
              value={drawCount}
              onChange={(e) => {
                const n = Number(e.target.value)
                setDrawCount(n)
                syncTotal(batchId, n)
              }}
            />
          </label>
          <label>
            總金額（NT$）
            <input
              className="adm-input"
              style={{ maxWidth: 'none' }}
              type="number"
              min={0}
              value={total}
              onChange={(e) => setTotal(Number(e.target.value))}
            />
          </label>
          <div className="wide">
            <button
              type="button"
              className="adm-button"
              onClick={saveManualOrder}
            >
              建立示範訂單
            </button>
          </div>
        </div>
      </Modal>

      <Toast message={toast} onClear={() => setToast(null)} />
    </section>
  )
}
