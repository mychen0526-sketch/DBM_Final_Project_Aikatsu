import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { AccountBar } from '../components/common/AccountBar'
import { useAuth } from '../app/AuthContext'
import icon1 from '../assets/nav-icons/1.png'
import icon2 from '../assets/nav-icons/2.png'
import icon3 from '../assets/nav-icons/3.png'
import icon4 from '../assets/nav-icons/4.png'
import icon5 from '../assets/nav-icons/5.png'
import icon6 from '../assets/nav-icons/6.png'
import icon7 from '../assets/nav-icons/7.png'
import icon9 from '../assets/nav-icons/9.png'
import icon10 from '../assets/nav-icons/10.png'

const ADMIN_NAV = [
  { to: '/admin', label: '營運總覽', icon: icon1, end: true },
  { to: '/admin/approvals', label: '待辦審核', icon: icon2 },
  { to: '/admin/members', label: '會員資料', icon: icon3 },
  { to: '/admin/batches', label: '批次管理', icon: icon4 },
  { to: '/admin/catalog-editor', label: '卡面校正', icon: icon9 },
  { to: '/admin/orders', label: '訂單管理', icon: icon5 },
  { to: '/admin/draw-results', label: '抽卡結果', icon: icon6 },
  { to: '/admin/shipping', label: '出貨管理', icon: icon7 },
  { to: '/admin/settings', label: '系統設定', icon: icon10 },
] as const

export function AdminLayout() {
  const { member, loading, error, retry } = useAuth()
  const location = useLocation()

  useEffect(() => {
    if (location.hash) return
    window.scrollTo(0, 0)
  }, [location.pathname])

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
            <AccountBar />
            <Link to="/" className="admin-switch-btn admin-switch-btn--back">
              ← 回到會員前台
            </Link>
          </div>
        </header>

        <div className="admin-shell">
          <nav className="admin-menu">
            {ADMIN_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={'end' in item ? item.end : false}
                className={({ isActive }) => (isActive ? 'active' : undefined)}
              >
                <span className="ico"><img src={item.icon} alt="" /></span>
                {item.label}
              </NavLink>
            ))}
          </nav>
          <div className="admin-content">
            {loading ? <p role="status">正在載入會員資料…</p> : error ? (
              <div role="alert">{error} <button type="button" className="adm-button alt" onClick={retry}>重試</button></div>
            ) : member?.role === 'Admin' ? <Outlet /> : <p role="alert">需要管理員權限</p>}
          </div>
        </div>
      </main>
    </div>
  )
}
