import { useEffect, useState } from 'react'
import type { AdminDashboardResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from '../../services/api/client'
import { Link } from 'react-router-dom'
import { Mark } from '../../components/common/Mark'
import './admin.css'

export function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminDashboardResponse | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    apiRequest<AdminDashboardResponse>('/api/admin/dashboard', { signal: controller.signal })
      .then((dashboard) => {
        if (!controller.signal.aborted) setStats(dashboard)
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setStats(null)
          setError(err instanceof Error ? err.message : '營運統計讀取失敗')
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    const refresh = () => setAttempt((n) => n + 1)
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [])

  const pendingTotal = stats ? stats.pending_registrations + stats.pending_payment_review + stats.pending_exchange_review : null

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>營運總覽</h2>
          <p>快速查看會員、訂單、待辦審核、抽卡進度與出貨概況。</p>
        </div>
      </div>

      {error && <p role="alert">{error}</p>}
      <button type="button" className="adm-button alt" onClick={() => setAttempt((n) => n + 1)} disabled={loading}>更新統計</button>
      <div className="admin-kpis">
        <div className="admin-kpi">
          <small>已註冊會員</small>
          <strong>{stats?.total_members ?? '—'}</strong>
          <span>包含管理員與待審核</span>
        </div>
        <div className="admin-kpi">
          <small>正式訂單</small>
          <strong>{stats?.total_orders ?? '—'}</strong>
          <span>已成立的訂單</span>
        </div>
        <div className="admin-kpi">
          <small>待辦審核</small>
          <strong>{pendingTotal ?? '—'}</strong>
          <span>會員／代抽付款／交換審核</span>
        </div>
        <div className="admin-kpi">
          <small>待出貨單</small>
          <strong>{stats?.pending_shipments ?? '—'}</strong>
          <span>待核對及寄送</span>
        </div>
      </div>

      <div className="admin-grid">
        <div className="admin-panel">
          <h3><Mark name="a" /> 優先處理待辦</h3>
          <div className="admin-task">
            <div>
              <b>新會員審核</b>
              <small>{loading ? '載入中…' : stats ? `有 ${stats.pending_registrations} 位等待核准` : '暫時無法取得人數'}</small>
            </div>
            <Link className="admin-top-link" to="/admin/approvals">
              處理 →
            </Link>
          </div>
          <div className="admin-task">
            <div>
              <b>代抽付款申請</b>
              <small>{stats ? `有 ${stats.pending_payment_review} 筆待確認` : '—'}</small>
            </div>
            <Link className="admin-top-link" to="/admin/approvals">
              處理 →
            </Link>
          </div>
          <div className="admin-task">
            <div>
              <b>交換審核</b>
              <small>{stats ? `有 ${stats.pending_exchange_review} 筆等待審核` : '—'}</small>
            </div>
            <Link className="admin-top-link" to="/admin/approvals">處理 →</Link>
          </div>
          <div className="admin-task">
            <div>
              <b>抽卡進度</b>
              <small>{stats ? `${stats.incomplete_orders} 筆訂單尚未全部完成` : '—'}</small>
            </div>
            <Link className="admin-top-link" to="/admin/draw-results">
              登錄 →
            </Link>
          </div>
        </div>

        <div className="admin-panel dashboard-order-panel">
          <h3 id="dashboard-order-progress-title"><Mark name="b" /> 最近訂單的抽卡進度</h3>
          {loading && !stats && <p role="status">載入中…</p>}
          {stats?.recent_orders.length === 0 && <p>目前沒有正式訂單。</p>}
          {stats && stats.recent_orders.length > 0 && (
            <div
              className="dashboard-order-list"
              role="region"
              aria-labelledby="dashboard-order-progress-title"
              tabIndex={0}
            >
              {stats.recent_orders.map((order) => {
                const percent = Math.round((100 * order.drawn_count) / order.draw_count)
                return (
                  <div key={order.id} className="dashboard-order-row">
                    <div className="dashboard-order-summary">
                      <b>{order.id} · {order.member_nickname}</b>
                      <small>{order.drawn_count}/{order.draw_count} 抽</small>
                    </div>
                    <div className="admin-progress">
                      <span style={{ width: `${percent}%` }} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      <div className="admin-panel">
        <h3><Mark name="c" /> 快速操作</h3>
        <div className="admin-quick">
          <Link to="/admin/orders">＋ 手動新增訂單</Link>
          <Link to="/admin/batches"><Mark name="d" /> 管理開放時間</Link>
          <Link to="/admin/draw-results"><Mark name="a" /> 匯入抽卡結果</Link>
          <Link to="/admin/members"><Mark name="b" /> 查看會員</Link>
          <Link to="/admin/shipping"><Mark name="c" /> 建立出貨單</Link>
        </div>
      </div>
    </section>
  )
}
