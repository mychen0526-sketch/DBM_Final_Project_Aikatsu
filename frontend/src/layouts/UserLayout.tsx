import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../app/AuthContext'
import { AccountBar } from '../components/common/AccountBar'
import { PageHeader } from '../components/common/PageHeader'

const USER_NAV = [
  { to: '/', label: '首頁', icon: '🏠', end: true },
  { to: '/order', label: '代抽下單', icon: '🛍️' },
  { to: '/orders', label: '我的訂單', icon: '📋' },
  { to: '/cards', label: '我的卡片', icon: '🃏' },
  { to: '/catalog', label: '卡面圖鑑', icon: '📚' },
  { to: '/exchange', label: '交換廣場', icon: '💌', end: true },
  { to: '/exchange/requests', label: '交換申請', icon: '📨' },
  { to: '/shipments', label: '出貨紀錄', icon: '📦' },
  { to: '/help', label: '功能說明', icon: '🪄' },
  { to: '/settings', label: '設定', icon: '⚙️' },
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
    subtitle: '想換卡就先發一則貼文。選卡片只是告訴大家你有什麼、想要什麼，不是只能換這些卡。其他要求直接寫在內文就好，也可以私訊其他會員慢慢討論。',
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
  const meta = location.pathname.startsWith('/exchange/') && !location.pathname.startsWith('/exchange/requests')
    ? { title: '貼文詳情', subtitle: '看看想出、想求的卡片和聯絡方式，也可以直接留言。' }
    : TITLE_MAP[location.pathname] ?? { title: 'ゆうとアイカツ', subtitle: '' }
  function itemActive(to: string, isActive: boolean) {
    const viewingPost = to === '/exchange' && location.pathname.startsWith('/exchange/') && !location.pathname.startsWith('/exchange/requests')
    return isActive || viewingPost ? 'active' : undefined
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="logo">✦</div>
          <span>ゆうとアイカツ</span>
        </div>
        <nav className="nav" aria-label="會員選單">
          {USER_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={'end' in item ? item.end : false}
              className={({ isActive }) => itemActive(item.to, isActive)}
            >
              <span className="ico">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <main className="main">
        <PageHeader
          eyebrow="AIKATSU CARD EXCHANGE"
          title={meta.title}
          subtitle={meta.subtitle}
          account={<AccountBar />}
        />
        {loading ? <p role="status">正在載入會員資料…</p> : error ? (
          <div role="alert">{error} <button type="button" className="btn soft" onClick={retry}>重試</button></div>
        ) : member ? <Outlet key={member.id} /> : null}
      </main>

      <nav className="mobile-nav">
        {USER_NAV.slice(0, 5).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={'end' in item ? item.end : false}
            className={({ isActive }) => itemActive(item.to, isActive)}
          >
            <span>{item.icon}</span>
            {item.label.replace('代抽', '').replace('我的', '')}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
