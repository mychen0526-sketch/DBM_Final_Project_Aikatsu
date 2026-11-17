import { Link, NavLink, Outlet } from 'react-router-dom'
import { useDemoAuth } from '../app/DemoAuthContext'

const ADMIN_NAV = [
  { to: '/admin', label: '📊 營運總覽', end: true },
  { to: '/admin/approvals', label: '✅ 待辦審核' },
  { to: '/admin/members', label: '👥 會員資料' },
  { to: '/admin/batches', label: '🗓️ 批次管理' },
  { to: '/admin/orders', label: '🛍️ 訂單管理' },
  { to: '/admin/draw-results', label: '🃏 抽卡結果' },
  { to: '/admin/shipping', label: '📦 出貨管理' },
  { to: '/admin/settings', label: '⚙️ 系統設定' },
] as const

export function AdminLayout() {
  const { member, loading, error, retry } = useDemoAuth()

  return (
    <div className="app-shell">
      <main className="main" style={{ width: '100%' }}>
        <header className="admin-topbar">
          <div className="admin-topbar-brand">
            <div className="logo">✦</div>
            <div>
              <strong>ゆうとアイカツ</strong>
              <div className="admin-topbar-sub">管理員後台</div>
            </div>
          </div>
          <div className="account-bar">
            <div className="account">
              <div className="avatar">{member?.avatar_emoji ?? '👤'}</div>
              <span className="text">{member?.nickname ?? '正在取得會員資料'}</span>
            </div>
            <Link to="/" className="admin-switch-btn admin-switch-btn--back">
              ← 回到會員前台
            </Link>
          </div>
        </header>

        <div className="demo-banner">
          🔐 管理員展示模式：後台頁面已導入 Mock
          操作。正式環境須後端驗證 Admin；一般會員看不到進入後台的按鈕。
        </div>

        <div className="admin-shell">
          <nav className="admin-menu">
            {ADMIN_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={'end' in item ? item.end : false}
                className={({ isActive }) => (isActive ? 'active' : undefined)}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="admin-content">
            {loading ? <p role="status">正在載入會員資料…</p> : error ? (
              <div role="alert">{error} <button type="button" onClick={retry}>重試</button></div>
            ) : member?.role === 'Admin' ? <Outlet /> : <p role="alert">需要管理員權限</p>}
          </div>
        </div>
      </main>
    </div>
  )
}
