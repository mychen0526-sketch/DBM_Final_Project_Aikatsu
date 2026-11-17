import { useCallback, useEffect, useState } from 'react'
import type { MemberStatsResponse } from '@yuto-aikatsu/shared'
import { getMemberStats } from '../../services/api/admin-members'
import { Link } from 'react-router-dom'
import {
  mockAdminApplications,
  mockAdminExchanges,
  mockAdminOrders,
  mockAdminShipments,
} from '../../mocks/admin'
import './admin.css'

export function AdminDashboardPage() {
  const [stats, setStats] = useState<MemberStatsResponse | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const loadStats = useCallback(async () => {
    setLoading(true)
    setError('')
    try { setStats(await getMemberStats()) }
    catch (err) { setStats(null); setError(err instanceof Error ? err.message : '會員統計讀取失敗') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => {
    void loadStats()
    const refresh = () => { void loadStats() }
    window.addEventListener('focus', refresh)
    return () => window.removeEventListener('focus', refresh)
  }, [loadStats])
  const pendingMembers = stats?.pending_registrations
  const pendingApps = mockAdminApplications.filter((a) =>
    ['Pending', 'Revision_Required'].includes(a.status),
  ).length
  const pendingExchanges = mockAdminExchanges.filter(
    (r) => r.status === 'Pending_Admin',
  ).length
  const pendingTotal = pendingMembers == null ? null : pendingMembers + pendingApps + pendingExchanges
  const pendingShipments = mockAdminShipments.filter(
    (s) => s.status === 'Pending',
  ).length
  const incompleteOrders = mockAdminOrders.filter(
    (o) => o.drawn_count < o.draw_count,
  ).length

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>營運總覽</h2>
          <p>快速查看會員、訂單、待辦審核、抽卡進度與出貨概況。</p>
        </div>
      </div>

      {error && <p role="alert">{error}</p>}
      <button type="button" onClick={loadStats} disabled={loading}>更新會員統計</button>
      <div className="admin-kpis">
        <div className="admin-kpi">
          <small>已註冊會員</small>
          <strong>{stats?.total_members ?? '—'}</strong>
          <span>包含管理員與待審核</span>
        </div>
        <div className="admin-kpi">
          <small>正式訂單</small>
          <strong>{mockAdminOrders.length}</strong>
          <span>已成立的訂單</span>
        </div>
        <div className="admin-kpi">
          <small>待辦審核</small>
          <strong>{pendingTotal ?? '—'}</strong>
          <span>會員實際人數＋代抽／交換示範數</span>
        </div>
        <div className="admin-kpi">
          <small>待出貨單</small>
          <strong>{pendingShipments}</strong>
          <span>待核對及寄送</span>
        </div>
      </div>

      <div className="admin-grid">
        <div className="admin-panel">
          <h3>🔔 優先處理待辦</h3>
          <div className="admin-task">
            <div>
              <b>新會員審核</b>
              <small>{loading ? '載入中…' : pendingMembers == null ? '暫時無法取得人數' : `有 ${pendingMembers} 位等待核准`}</small>
            </div>
            <Link className="admin-top-link" to="/admin/approvals">
              處理 →
            </Link>
          </div>
          <div className="admin-task">
            <div>
              <b>代抽付款申請</b>
              <small>有 {pendingApps} 筆待確認</small>
            </div>
            <Link className="admin-top-link" to="/admin/approvals">
              處理 →
            </Link>
          </div>
          <div className="admin-task">
            <div>
              <b>交換審核</b>
              <small>有 {pendingExchanges} 筆待審核</small>
            </div>
            <Link className="admin-top-link" to="/admin/approvals">
              處理 →
            </Link>
          </div>
          <div className="admin-task">
            <div>
              <b>抽卡進度</b>
              <small>{incompleteOrders} 筆訂單尚未全部完成</small>
            </div>
            <Link className="admin-top-link" to="/admin/draw-results">
              登錄 →
            </Link>
          </div>
        </div>

        <div className="admin-panel">
          <h3>📈 代抽完成進度</h3>
          {mockAdminOrders.map((o) => {
            const pct =
              o.draw_count > 0
                ? Math.round((100 * o.drawn_count) / o.draw_count)
                : 0
            return (
              <div key={o.id} style={{ margin: '16px 0' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 6,
                    fontSize: 13,
                    marginBottom: 7,
                  }}
                >
                  <b>
                    {o.id} · {o.member_nickname}
                  </b>
                  <small>
                    {o.drawn_count}/{o.draw_count} 抽
                  </small>
                </div>
                <div className="admin-progress">
                  <span style={{ width: `${pct}%` }} />
                </div>
              </div>
            )
          })}
          <div className="adm-note">
            會員總數及新會員審核來自資料庫；訂單、出貨與交換數據仍為模擬（
            <code>mocks/admin.ts</code>
            ）。正式環境改接儀表板 API。
          </div>
        </div>
      </div>

      <div className="admin-panel">
        <h3>✨ 快速操作</h3>
        <div className="admin-quick">
          <Link to="/admin/orders">＋ 手動新增訂單</Link>
          <Link to="/admin/batches">🗓️ 管理開放時間</Link>
          <Link to="/admin/draw-results">🃏 匯入抽卡結果</Link>
          <Link to="/admin/members">👥 查看會員</Link>
          <Link to="/admin/shipping">📦 建立出貨單</Link>
        </div>
      </div>
    </section>
  )
}
