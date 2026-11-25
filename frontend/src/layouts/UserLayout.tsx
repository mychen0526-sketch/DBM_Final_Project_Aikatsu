import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../app/AuthContext'
import { AccountBar } from '../components/common/AccountBar'
import { menuForPath, useNotices } from '../components/common/NoticeCenter'
import { PageHeader } from '../components/common/PageHeader'
import icon1 from '../assets/nav-icons/1.png'
import icon2 from '../assets/nav-icons/2.png'
import icon3 from '../assets/nav-icons/3.png'
import icon4 from '../assets/nav-icons/4.png'
import icon5 from '../assets/nav-icons/5.png'
import icon6 from '../assets/nav-icons/6.png'
import icon7 from '../assets/nav-icons/7.png'
import icon8 from '../assets/nav-icons/8.png'
import icon9 from '../assets/nav-icons/9.png'
import icon10 from '../assets/nav-icons/10.png'

const USER_NAV = [
  { to: '/', label: '首頁', icon: icon1, end: true },
  { to: '/order', label: '代抽下單', icon: icon2 },
  { to: '/orders', label: '我的訂單', icon: icon3 },
  { to: '/cards', label: '我的卡片', icon: icon4 },
  { to: '/catalog', label: '卡面圖鑑', icon: icon5 },
  { to: '/exchange', label: '交換廣場', icon: icon6, end: true },
  { to: '/exchange/requests', label: '交換申請', icon: icon7 },
  { to: '/shipments', label: '出貨紀錄', icon: icon8 },
  { to: '/help', label: '功能說明', icon: icon9 },
  { to: '/settings', label: '設定', icon: icon10 },
] as const

const TITLE_MAP: Record<string, { title: string; subtitle: string }> = {
  '/': {
    title: '首頁',
    subtitle: '查看代抽批次、訂單摘要與常用功能入口',
  },
  '/order': {
    title: '代抽下單',
    subtitle: '先選抽數，再查看付款說明並提交匯款資訊',
  },
  '/orders': {
    title: '我的訂單',
    subtitle: '代抽申請、正式訂單、抽卡進度與結果',
  },
  '/cards': {
    title: '我的卡片',
    subtitle: '持有卡片、交換狀態與同款數量',
  },
  '/catalog': {
    title: '卡面圖鑑',
    subtitle: '按系列瀏覽卡面款式（非實體卡）',
  },
  '/exchange': {
    title: '交換廣場',
    subtitle: '發文尋找願意交換的會員，祝大家都換到喜歡的卡',
  },
  '/exchange/requests': {
    title: '交換申請',
    subtitle: '直接發起、雙方確認與申請進度追蹤',
  },
  '/shipments': {
    title: '出貨紀錄',
    subtitle: '查看出貨單、國際運費與卡片明細',
  },
  '/help': {
    title: '功能說明',
    subtitle: '各頁用途與交換流程一次看懂',
  },
  '/settings': {
    title: '設定',
    subtitle: '網站風格、語言等個人偏好',
  },
}

export function UserLayout() {
  const { member, loading, error, retry } = useAuth()
  const location = useLocation()
  const notices = useNotices(member?.id)
  const [menuOpen, setMenuOpen] = useState(false)
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 760px)').matches)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const sidebarRef = useRef<HTMLElement>(null)
  const menuWasOpen = useRef(false)
  const meta = location.pathname.startsWith('/exchange/') && !location.pathname.startsWith('/exchange/requests')
    ? { title: '貼文詳情', subtitle: '看看想出、想求的卡片和聯絡方式，也可以直接留言。' }
    : TITLE_MAP[location.pathname] ?? { title: 'ゆうとアイカツ', subtitle: '' }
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

  function itemActive(to: string, isActive: boolean) {
    const viewingPost = to === '/exchange' && location.pathname.startsWith('/exchange/') && !location.pathname.startsWith('/exchange/requests')
    return isActive || viewingPost ? 'active' : undefined
  }

  return (
    <div className="app-shell">
      {menuOpen && (
        <button type="button" className="sidebar-backdrop" aria-label="關閉選單" onClick={closeMenu} />
      )}
      <aside
        id="member-sidebar"
        ref={sidebarRef}
        className={menuOpen ? 'sidebar open' : 'sidebar'}
        inert={narrow && !menuOpen ? true : undefined}
      >
        <div className="brand">
          <div className="logo">✦</div>
          <span>ゆうとアイカツ</span>
          <button type="button" className="sidebar-close" aria-label="關閉" onClick={closeMenu}>×</button>
        </div>
        <nav className="nav" aria-label="會員選單">
          {USER_NAV.map((item) => {
            const menu = menuForPath(item.to)
            return (
            <NavLink
              key={item.to}
              to={item.to}
              end={'end' in item ? item.end : false}
              className={({ isActive }) => itemActive(item.to, isActive)}
            >
              <span className="ico">{'icon' in item ? <img src={item.icon} alt="" /> : null}</span>
              {item.label}
              {menu && (notices.dots[menu] ?? 0) > 0 ? <span className="nav-dot" /> : null}
            </NavLink>
            )
          })}
        </nav>
      </aside>

      <main className="main" inert={menuOpen ? true : undefined}>
        <PageHeader
          eyebrow="AIKATSU CARD EXCHANGE"
          title={meta.title}
          subtitle={meta.subtitle}
          account={<AccountBar notices={notices} />}
          menu={(
            <button
              ref={menuButtonRef}
              type="button"
              className="menu-toggle"
              aria-expanded={menuOpen}
              aria-controls="member-sidebar"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="menu-toggle-bars" aria-hidden="true" />
              選單
            </button>
          )}
        />
        {loading ? <p role="status">正在載入會員資料…</p> : error ? (
          <div role="alert">{error} <button type="button" className="btn soft" onClick={retry}>重試</button></div>
        ) : member ? <Outlet key={member.id} /> : null}
      </main>
    </div>
  )
}
