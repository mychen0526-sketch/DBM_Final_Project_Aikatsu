import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ORDER_STATUS_LABEL, type DrawBatch, type FormalOrder } from '@yuto-aikatsu/shared'
import { useAuth } from '../../app/AuthContext'
import { ApiError } from '../../services/api/client'
import { fetchDrawBatches } from '../../services/api/draw-batches'
import { fetchMyOrderApplications } from '../../services/api/order-applications'
import { fetchMyOrders } from '../../services/api/orders'
import { fetchMyCards } from '../../services/api/draw-results'
import { StatusBadge } from '../../components/common/StatusBadge'
import { Mark } from '../../components/common/Mark'
import { BannerArt } from '../../components/common/BannerArt'
import './home.css'

type PersonalSummary = {
  pendingApplications: number
  activeOrders: number
  completedOrders: number
  cards: number
  cardTypes: number
  remainingDraws: number
  recentOrders: FormalOrder[]
}

type PersonalState =
  | { memberId: string; status: 'ready'; summary: PersonalSummary }
  | { memberId: string; status: 'error'; message: string }
  | { memberId: string; status: 'loading' }

export function HomePage() {
  const { member } = useAuth()
  const [personal, setPersonal] = useState<PersonalState | null>(null)
  const [batches, setBatches] = useState<DrawBatch[]>([])
  const [batchError, setBatchError] = useState('')
  const [batchesLoading, setBatchesLoading] = useState(true)
  const [personalAttempt, setPersonalAttempt] = useState(0)
  const [batchAttempt, setBatchAttempt] = useState(0)

  useEffect(() => {
    if (!member) return
    const memberId = member.id
    const controller = new AbortController()
    setPersonal({ memberId, status: 'loading' })
    Promise.all([
      fetchMyOrderApplications(controller.signal),
      fetchMyOrders(controller.signal),
      fetchMyCards(controller.signal),
    ]).then(([applicationData, orderData, cardData]) => {
      if (controller.signal.aborted) return
      const orders = orderData.orders
      setPersonal({ memberId, status: 'ready', summary: {
        pendingApplications: applicationData.applications.filter(app =>
          app.status === 'Pending' || app.status === 'Revision_Required').length,
        activeOrders: orders.filter(order => order.status === 'Pending_Draw' || order.status === 'Drawing').length,
        completedOrders: orders.filter(order => order.status === 'Completed').length,
        cards: cardData.cards.length,
        cardTypes: new Set(cardData.cards.map(card => card.catalog_id)).size,
        remainingDraws: orders.reduce((sum, order) => sum + Math.max(0, order.draw_count - order.drawn_count), 0),
        recentOrders: [...orders].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)).slice(0, 3),
      } })
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setPersonal({ memberId, status: 'error',
        message: err instanceof ApiError ? err.message : '無法載入你的訂單與卡片，請稍後重試。' })
    })
    return () => controller.abort()
  }, [member?.id, personalAttempt])

  useEffect(() => {
    const controller = new AbortController()
    setBatchesLoading(true)
    setBatchError('')
    setBatches([])
    fetchDrawBatches({ openOnly: true }, controller.signal).then(data => {
      if (!controller.signal.aborted) setBatches(data.batches)
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setBatchError(err instanceof ApiError ? err.message : '無法載入代抽批次，請稍後重試。')
    }).finally(() => { if (!controller.signal.aborted) setBatchesLoading(false) })
    return () => controller.abort()
  }, [batchAttempt])

  // Discard the previous account's data during the render before the next effect runs.
  const current = personal?.memberId === member?.id ? personal : null
  const summary = current?.status === 'ready' ? current.summary : null
  const personalLoading = !current || current.status === 'loading'

  return (
    <section className="page-shell">
      <div className="home-hero">
        <div>
          <p>{member?.nickname}，歡迎回來 <Mark name="a" /></p>
          <h2>記錄每一次心動</h2>
          <p>追蹤代抽進度，看看這次又遇見了哪些喜歡的卡片。</p>
        </div>
        <div className="home-hero-art" aria-hidden="true"><BannerArt index={0} /></div>
      </div>

      <section aria-labelledby="home-personal-title" className="home-personal">
        <div className="sectiontop">
          <div><h2 id="home-personal-title">我的訂單與卡片</h2><p>查看你的申請、抽卡進度與目前持有的卡片。</p></div>
          <button type="button" className="btn soft" disabled={personalLoading}
            onClick={() => setPersonalAttempt(value => value + 1)}>重新整理摘要</button>
        </div>
        {personalLoading ? <div className="empty" role="status">載入你的訂單與卡片中…</div>
          : current?.status === 'error' ? (
            <div className="info home-error" role="alert">
              <p>{current.message}</p>
              <button type="button" className="btn soft" onClick={() => setPersonalAttempt(value => value + 1)}>重新載入摘要</button>
            </div>
          ) : summary ? (
            <>
              <div className="home-stats">
                <Link to="/orders" className="home-stat" data-metric="pending-applications">
                  <span>待處理申請</span><strong>{summary.pendingApplications}</strong><small>等待審核或補正</small>
                </Link>
                <Link to="/orders" className="home-stat" data-metric="active-orders">
                  <span>進行中訂單</span><strong>{summary.activeOrders}</strong><small>待抽或抽取中</small>
                </Link>
                <Link to="/orders" className="home-stat" data-metric="completed-orders">
                  <span>已完成訂單</span><strong>{summary.completedOrders}</strong><small>抽卡結果已全部發布</small>
                </Link>
                <Link to="/cards" className="home-stat" data-metric="owned-cards">
                  <span>目前持有卡片</span><strong>{summary.cards}</strong><small>{summary.cardTypes} 種卡面</small>
                </Link>
              </div>
              <p className="home-progress-note">
                <span data-remaining-draws={summary.remainingDraws}>待發布抽數：{summary.remainingDraws} 抽</span>
                <span>抽卡進度以已發布結果為準。</span>
              </p>
              <div className="sectiontop">
                <h3>最近的正式訂單</h3><Link to="/orders" className="btn soft">查看全部訂單 →</Link>
              </div>
              {summary.recentOrders.length === 0 ? (
                <div className="empty">目前沒有正式訂單。送出代抽申請後，可到「我的訂單」追蹤審核進度。</div>
              ) : <div className="home-list">
                {summary.recentOrders.map(order => (
                  <article className="home-order" key={order.id} data-order-id={order.id}>
                    <div className="home-item-head">
                      <strong>{order.id} · {order.batch_name}</strong>
                      <StatusBadge status={order.status} label={ORDER_STATUS_LABEL[order.status]} tone={order.status === 'Completed' ? 'ok' : 'wait'} />
                    </div>
                    <progress aria-label={`${order.id} 抽卡進度`} max={Math.max(1, order.draw_count)} value={Math.min(order.drawn_count, order.draw_count)} />
                    <p className="note">已發布 {order.drawn_count} / {order.draw_count} 抽 · NT$ {order.total_price.toLocaleString('zh-TW')}</p>
                  </article>
                ))}
              </div>}
            </>
          ) : null}
      </section>

      <section aria-labelledby="home-batches-title" className="home-batches">
        <div className="sectiontop">
          <div><h2 id="home-batches-title">目前開放的代抽批次</h2><p>選擇喜歡的系列，開始新的代抽。</p></div>
          <Link className="btn primary" to="/order">去下單 →</Link>
        </div>
        {batchesLoading ? <div className="empty" role="status">載入代抽批次中…</div>
          : batchError ? <div className="info home-error" role="alert">
            <p>{batchError}</p><button type="button" className="btn soft" onClick={() => setBatchAttempt(value => value + 1)}>重新載入批次</button>
          </div>
          : batches.length === 0 ? <div className="empty">目前沒有開放中的批次</div>
          : <div className="home-list">{batches.map(batch => (
            <article className="home-batch" key={batch.id}>
              <div className="home-item-head">
                <strong>{batch.name}</strong><StatusBadge status={batch.status} label="開放中" tone="ok" />
              </div>
              <p className="note">第 {batch.series_number} 彈 · 每 {batch.unit_draw_count} 抽 NT$ {batch.unit_price.toLocaleString('zh-TW')}</p>
              {batch.description ? <p className="sub">{batch.description}</p> : null}
            </article>
          ))}</div>}
      </section>

      <div className="sectiontop"><h2>常用入口</h2></div>
      <nav className="home-links" aria-label="常用入口">
        <Link className="btn soft" to="/order">代抽下單</Link>
        <Link className="btn soft" to="/orders">我的訂單</Link>
        <Link className="btn soft" to="/cards">我的卡片</Link>
        <Link className="btn soft" to="/catalog">卡面圖鑑</Link>
      </nav>
    </section>
  )
}
