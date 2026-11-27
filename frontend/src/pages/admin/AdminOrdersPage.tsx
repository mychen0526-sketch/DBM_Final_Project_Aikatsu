import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ORDER_STATUS_LABEL, type AdminOrder, type OrderStatus } from '@yuto-aikatsu/shared'
import { fetchAdminOrders } from '../../services/api/orders'
import { ManualOrderCreate } from '../../components/admin/ManualOrderCreate'
import './admin.css'

const money = (value: number) => `NT$ ${value.toLocaleString('zh-TW')}`

type OrderListFilter = 'incomplete' | OrderStatus | 'all'

const ORDER_FILTERS: { id: OrderListFilter; label: string }[] = [
  { id: 'incomplete', label: '未完成' },
  { id: 'Pending_Draw', label: '待抽' },
  { id: 'Drawing', label: '抽取中' },
  { id: 'Completed', label: '抽取完成' },
  { id: 'all', label: '全部訂單' },
]

function matchesOrderFilter(order: AdminOrder, filter: OrderListFilter) {
  if (filter === 'all') return true
  if (filter === 'incomplete') return order.drawn_count < order.draw_count
  return order.status === filter
}

function orderSearchText(order: AdminOrder) {
  return [
    order.id,
    order.member_nickname,
    order.member_id,
    order.batch_name,
    order.batch_id,
    order.source_application_id ?? '管理員建立',
    ORDER_STATUS_LABEL[order.status],
    ...order.results.flatMap((result) => result.items.flatMap((item) => [item.catalog_name, item.card_code ?? ''])),
  ].join(' ').toLowerCase()
}

export function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [query, setQuery] = useState('')
  const [progress, setProgress] = useState<OrderListFilter>('incomplete')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [notice, setNotice] = useState('')
  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return orders.filter((order) => matchesOrderFilter(order, progress) && (!keyword || orderSearchText(order).includes(keyword)))
  }, [orders, progress, query])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError('')
    fetchAdminOrders(controller.signal).then(data => {
      if (!controller.signal.aborted) setOrders(data.orders)
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : '無法讀取正式訂單')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [attempt])

  return <section className="page-shell">
    <div className="admin-head admin-order-head">
      <div><h2>正式訂單與代抽進度</h2><p>預設只列出還沒發布完結果的訂單，可改看全部或依狀態篩選。</p></div>
      <div className="adm-actions">
        <ManualOrderCreate onCreated={(order, existing) => {
          setNotice(existing ? `${order.id} 已經建立，不會重複新增` : `已建立正式訂單 ${order.id}，會員可在「我的訂單」查看`)
          setAttempt(number => number + 1)
        }} />
        <button type="button" className="adm-button secondary" disabled={loading} onClick={() => setAttempt(n => n + 1)}>重新整理訂單</button>
        <Link className="adm-link-btn" to="/admin/approvals">前往審核中心 →</Link>
      </div>
    </div>
    {notice && <p role="status">{notice}</p>}
    <div className="admin-panel">
      <div className="adm-filters">
        <select
          className="adm-input"
          aria-label="篩選訂單"
          value={progress}
          onChange={(event) => setProgress(event.target.value as OrderListFilter)}
        >
          {ORDER_FILTERS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
        <input
          className="adm-input"
          type="search"
          aria-label="搜尋訂單"
          placeholder="搜尋訂單編號、會員、批次、狀態或卡面"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {!loading && !error ? <span className="small">顯示 {filtered.length} / {orders.length} 筆</span> : null}
      </div>
      {loading ? <p role="status">載入訂單中…</p> : error ? <p role="alert">{error}</p> : <div className="admin-table-scroll">
        <table className="admin-table"><thead><tr>
          <th>訂單</th><th>會員／批次</th><th>抽卡進度</th><th>金額</th><th>狀態</th><th>操作</th>
        </tr></thead><tbody>
          {!filtered.length ? <tr><td colSpan={6}>{orders.length ? '沒有符合的訂單' : '目前沒有正式訂單'}</td></tr> : filtered.map(order => <tr key={order.id} data-order-id={order.id}>
            <td><b>{order.id}</b><small className="small">{order.source_application_id ? `來源 ${order.source_application_id}` : '管理員建立'}</small>
              <small className="small">{new Date(order.created_at).toLocaleString('zh-TW')}</small></td>
            <td>{order.member_nickname}<small className="small">{order.batch_name}</small></td>
            <td>已發布 {order.drawn_count} / {order.draw_count} 抽<small className="small">未發布草稿 {order.recorded_count - order.drawn_count} 張</small></td>
            <td>{money(order.total_price)}</td>
            <td><span className={`adm-badge ${order.status === 'Completed' ? 'ok' : 'wait'}`}>{ORDER_STATUS_LABEL[order.status]}</span></td>
            <td><Link className="adm-link-btn" to={`/admin/draw-results?order=${encodeURIComponent(order.id)}`}>登錄／查看結果</Link></td>
          </tr>)}
        </tbody></table>
      </div>}
    </div>
    <p className="adm-note">手動建單顯示「管理員建立」；抽卡結果發布後會更新訂單進度。</p>
  </section>
}
