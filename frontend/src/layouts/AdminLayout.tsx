import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { AccountBar } from '../components/common/AccountBar'
import { menuForPath, useNotices } from '../components/common/NoticeCenter'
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
  const notices = useNotices(member?.role === 'Admin' ? member.id : undefined)
  const [menuOpen, setMenuOpen] = useState(false)
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 760px)').matches)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const menuWasOpen = useRef(false)

  useEffect(() => {
    if (location.hash) return
    window.scrollTo(0, 0)
  }, [location.pathname])

  useEffect(() => {
    const menu = menuForPath(location.pathname)
    if (menu && (notices.dots[menu] ?? 0) > 0) void notices.markMenu(menu)
  }, [location.pathname, notices.dots, notices.markMenu])

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    const query = window.matchMedia('(max-width: 760px)')
    const update = () => {
      setNarrow(query.matches)
      if (!query.matches) setMenuOpen(false)
    }
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setMenuOpen(false)
    }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    sidebarRef.current?.querySelector('a')?.focus()
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [menuOpen])

  useEffect(() => {
    if (menuWasOpen.current && !menuOpen) menuButtonRef.current?.focus()
    menuWasOpen.current = menuOpen
  }, [menuOpen])

  function closeMenu() {
    setMenuOpen(false)
  }

  return (
    <div className="app-shell">
      {menuOpen && (
        <button type="button" className="sidebar-backdrop" aria-label="關閉選單" onClick={closeMenu} />
      )}
      <aside
        id="admin-sidebar"
        ref={sidebarRef}
        className={menuOpen ? 'sidebar open' : 'sidebar'}
        inert={narrow && !menuOpen ? true : undefined}
      >
        <div className="brand">
          <div className="logo">✦</div>
          <div className="brand-copy">
            <span>ゆうとアイカツ</span>
            <small>管理員後台</small>
          </div>
          <button type="button" className="sidebar-close" aria-label="關閉" onClick={closeMenu}>×</button>
        </div>
        <nav className="nav" aria-label="管理員選單">
          {ADMIN_NAV.map((item) => {
            const menu = menuForPath(item.to)
            return (
            <NavLink
              key={item.to}
              to={item.to}
              end={'end' in item ? item.end : false}
              className={({ isActive }) => (isActive ? 'active' : undefined)}
            >
              <span className="ico"><img src={item.icon} alt="" /></span>
              {item.label}
              {menu && (notices.dots[menu] ?? 0) > 0 ? <span className="nav-dot" /> : null}
            </NavLink>
            )
          })}
        </nav>
      </aside>

      <main className="main" inert={menuOpen ? true : undefined}>
        <header className="top admin-top">
          <button
            ref={menuButtonRef}
            type="button"
            className="menu-toggle"
            aria-expanded={menuOpen}
            aria-controls="admin-sidebar"
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className="menu-toggle-bars" aria-hidden="true" />
            選單
          </button>
          <div className="top-copy">
            <h1>管理員後台</h1>
            <div className="eyebrow">ADMIN</div>
          </div>
          <div className="account-bar">
            <AccountBar notices={notices} />
            <Link to="/" className="admin-switch-btn admin-switch-btn--back">
              ← 回到會員前台
            </Link>
          </div>
        </header>
        {loading ? <p role="status">正在載入會員資料…</p> : error ? (
          <div role="alert">{error} <button type="button" className="adm-button alt" onClick={retry}>重試</button></div>
        ) : member?.role === 'Admin' ? <Outlet /> : <p role="alert">需要管理員權限</p>}
      </main>
    </div>
  )
}
