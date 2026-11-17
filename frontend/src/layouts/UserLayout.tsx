import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useDemoAuth } from '../app/DemoAuthContext'
import { AccountBar } from '../components/common/AccountBar'
import { PageHeader } from '../components/common/PageHeader'

const USER_NAV = [
  { to: '/', label: '首頁', icon: '🏠', end: true },
  { to: '/order', label: '代抽下單', icon: '🛍️' },
  { to: '/orders', label: '我的訂單', icon: '📋' },
  { to: '/cards', label: '我的卡片', icon: '🃏' },
  { to: '/catalog', label: '卡面圖鑑', icon: '📚' },
  { to: '/exchange', label: '交換廣場', icon: '💌' },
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
    subtitle: '實體卡片收藏、交換狀態與同款數量',
  },
  '/catalog': {
    title: '卡面圖鑑',
    subtitle: '按系列瀏覽卡面款式（非實體卡）',
  },
  '/exchange': {
    title: '交換廣場',
    subtitle: '刊登交換意願、搜尋貼文並發起正式交換',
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
  const { member, loading, error, retry, account } = useDemoAuth()
  const location = useLocation()
  const meta = TITLE_MAP[location.pathname] ?? {
    title: 'ゆうとアイカツ',
    subtitle: '',
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="logo">✦</div>
          <span>ゆうとアイカツ</span>
        </div>
        <nav className="nav">
          {USER_NAV.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={'end' in item ? item.end : false}
              className={({ isActive }) => (isActive ? 'active' : undefined)}
            >
              <span className="ico">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          ✨ <b>Phase 1 架構版</b>
          <br />
          風格可在「設定」切換 Cute／Cool／Sexy／Pop。
        </div>
      </aside>

      <main className="main">
        <PageHeader
          eyebrow="AIKATSU CARD EXCHANGE"
          title={meta.title}
          subtitle={meta.subtitle}
          account={<AccountBar />}
        />
        {loading ? <p role="status">正在載入會員資料…</p> : error ? (
          <div role="alert">{error} <button type="button" onClick={retry}>重試</button></div>
        ) : member ? <Outlet key={account} /> : null}
      </main>

      <nav className="mobile-nav">
        {USER_NAV.slice(0, 5).map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={'end' in item ? item.end : false}
            className={({ isActive }) => (isActive ? 'active' : undefined)}
          >
            <span>{item.icon}</span>
            {item.label.replace('代抽', '').replace('我的', '')}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
