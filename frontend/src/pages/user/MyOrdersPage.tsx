import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { StatusBadge } from '../../components/common/StatusBadge'
import {
  APPLICATION_STATUS_LABEL,
  ORDER_STATUS_LABEL,
  mockMyApplications,
  mockMyOrders,
  type ApplicationStatus,
  type OrderStatus,
} from '../../mocks/orders'
import './my-orders.css'

type TabId = 'all' | 'applications' | 'orders' | 'history'

const TABS: { id: TabId; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'applications', label: '申請中' },
  { id: 'orders', label: '正式訂單' },
  { id: 'history', label: '歷史／結果' },
]

function money(value: number) {
  return `NT$ ${value.toLocaleString('zh-TW')}`
}

function formatDate(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('zh-TW', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function applicationTone(
  status: ApplicationStatus,
): 'ok' | 'wait' | 'fail' | 'default' {
  if (status === 'Approved') return 'ok'
  if (status === 'Rejected') return 'fail'
  return 'wait'
}

function orderTone(status: OrderStatus): 'ok' | 'wait' | 'fail' | 'default' {
  if (status === 'Completed') return 'ok'
  return 'wait'
}

export function MyOrdersPage() {
  const [tab, setTab] = useState<TabId>('all')

  const pendingApps = useMemo(
    () =>
      mockMyApplications.filter((a) =>
        ['Pending', 'Revision_Required'].includes(a.status),
      ),
    [],
  )

  const applicationList = useMemo(() => {
    if (tab === 'applications') return pendingApps
    // 全部：顯示尚未／沒有對應成「只看申請狀態」的非 Approved 申請
    return mockMyApplications.filter((a) => a.status !== 'Approved')
  }, [tab, pendingApps])

  const activeOrders = useMemo(
    () =>
      mockMyOrders.filter((o) =>
        ['Pending_Draw', 'Drawing'].includes(o.status),
      ),
    [],
  )

  const historyOrders = useMemo(
    () => mockMyOrders.filter((o) => o.status === 'Completed'),
    [],
  )

  const showApplications = tab === 'all' || tab === 'applications'
  const showActiveOrders = tab === 'all' || tab === 'orders'
  const showHistory = tab === 'all' || tab === 'history'

  return (
    <section className="page-shell">
      <div className="sectiontop">
        <div>
          <h2>📋 我的訂單</h2>
          <p>查看代抽申請、正式訂單、抽卡進度與已發布結果。</p>
        </div>
        <Link className="btn primary" to="/order">
          ＋ 前往代抽下單
        </Link>
      </div>

      <div className="orders-stats">
        <div className="orders-stat">
          <small>待處理申請</small>
          <strong>{pendingApps.length}</strong>
        </div>
        <div className="orders-stat">
          <small>進行中訂單</small>
          <strong>{activeOrders.length}</strong>
        </div>
        <div className="orders-stat">
          <small>已完成訂單</small>
          <strong>{historyOrders.length}</strong>
        </div>
      </div>

      <div className="orders-tabs" role="tablist" aria-label="訂單分類">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`orders-tab ${tab === item.id ? 'selected' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {showApplications ? (
        <>
          <div className="sectiontop">
            <div>
              <h2>代抽申請</h2>
              <p>送出後為待審核；核准後才會成立正式訂單。</p>
            </div>
          </div>
          <div className="orders-list">
            {applicationList.length === 0 ? (
              <div className="empty">目前沒有符合的代抽申請 ♡</div>
            ) : (
              applicationList.map((app) => (
                <article key={app.id} className="order-card">
                  <div className="order-card-head">
                    <div>
                      <strong>
                        {app.id} · {app.batch_name}
                      </strong>
                      <small>
                        {app.draw_count} 抽 · 應付 {money(app.amount)} · 匯款申報{' '}
                        {money(app.actual_amount)}
                        <br />
                        後五碼 {app.transfer_last_five} · 送出{' '}
                        {formatDate(app.applied_at)}
                      </small>
                    </div>
                    <StatusBadge
                      status={app.status}
                      label={APPLICATION_STATUS_LABEL[app.status]}
                      tone={applicationTone(app.status)}
                    />
                  </div>
                  {app.rejection_reason ? (
                    <div className="order-reason">
                      <b>
                        {app.status === 'Revision_Required'
                          ? '補正說明：'
                          : '拒絕原因：'}
                      </b>
                      {app.rejection_reason}
                    </div>
                  ) : null}
                </article>
              ))
            )}
          </div>
        </>
      ) : null}

      {showActiveOrders ? (
        <>
          <div className="sectiontop">
            <div>
              <h2>正式訂單（進行中）</h2>
              <p>管理員核准或手動建立後的訂單，可查看抽卡進度。</p>
            </div>
          </div>
          <div className="orders-list">
            {activeOrders.length === 0 ? (
              <div className="empty">目前沒有進行中的正式訂單</div>
            ) : (
              activeOrders.map((order) => {
                const pct =
                  order.draw_count === 0
                    ? 0
                    : Math.round((100 * order.drawn_count) / order.draw_count)
                return (
                  <article key={order.id} className="order-card">
                    <div className="order-card-head">
                      <div>
                        <strong>
                          {order.id} · {order.batch_name}
                        </strong>
                        <small>
                          {order.draw_count} 抽 · {money(order.total_price)}
                          {order.source_application_id
                            ? ` · 來源申請 ${order.source_application_id}`
                            : ' · 管理員建立'}
                          <br />
                          成立時間 {formatDate(order.created_at)}
                        </small>
                      </div>
                      <StatusBadge
                        status={order.status}
                        label={ORDER_STATUS_LABEL[order.status]}
                        tone={orderTone(order.status)}
                      />
                    </div>
                    <div className="order-progress-wrap">
                      <div className="order-progress-meta">
                        <span>抽卡進度</span>
                        <span>
                          {order.drawn_count} / {order.draw_count} 抽（{pct}%）
                        </span>
                      </div>
                      <div className="order-progress" aria-hidden>
                        <span style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                    {order.results.some((r) => r.published) ? (
                      <div className="order-results">
                        <h4>已發布的部分結果</h4>
                        {order.results
                          .filter((r) => r.published)
                          .map((result) => (
                            <div key={result.id} className="result-block">
                              <small>
                                {result.id} · 抽卡日 {result.drawn_at}
                              </small>
                              <div className="result-items">
                                {result.items.map((item) => (
                                  <span
                                    key={`${result.id}-${item.catalog_id}`}
                                    className="result-chip"
                                  >
                                    {item.catalog_name} × {item.quantity}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ))}
                      </div>
                    ) : null}
                  </article>
                )
              })
            )}
          </div>
        </>
      ) : null}

      {showHistory ? (
        <>
          <div className="sectiontop">
            <div>
              <h2>歷史訂單與抽卡結果</h2>
              <p>抽取完成且已發布的結果會顯示在這裡。</p>
            </div>
          </div>
          <div className="orders-list">
            {historyOrders.length === 0 ? (
              <div className="empty">尚無已完成的歷史訂單</div>
            ) : (
              historyOrders.map((order) => (
                <article key={order.id} className="order-card">
                  <div className="order-card-head">
                    <div>
                      <strong>
                        {order.id} · {order.batch_name}
                      </strong>
                      <small>
                        {order.draw_count} 抽 · {money(order.total_price)} · 成立{' '}
                        {formatDate(order.created_at)}
                      </small>
                    </div>
                    <StatusBadge
                      status={order.status}
                      label={ORDER_STATUS_LABEL[order.status]}
                      tone="ok"
                    />
                  </div>
                  <div className="order-progress-wrap">
                    <div className="order-progress-meta">
                      <span>抽卡進度</span>
                      <span>
                        {order.drawn_count} / {order.draw_count} 抽
                      </span>
                    </div>
                    <div className="order-progress" aria-hidden>
                      <span style={{ width: '100%' }} />
                    </div>
                  </div>
                  <div className="order-results">
                    <h4>抽卡結果</h4>
                    {order.results.filter((r) => r.published).length === 0 ? (
                      <p className="note">結果尚未發布</p>
                    ) : (
                      order.results
                        .filter((r) => r.published)
                        .map((result) => (
                          <div key={result.id} className="result-block">
                            <small>
                              {result.id} · 抽卡日 {result.drawn_at}
                            </small>
                            <div className="result-items">
                              {result.items.map((item) => (
                                <span
                                  key={`${result.id}-${item.catalog_id}`}
                                  className="result-chip"
                                >
                                  {item.catalog_name} × {item.quantity}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))
                    )}
                  </div>
                  <div className="orders-actions">
                    <Link className="btn soft" to="/cards">
                      查看我的卡片 →
                    </Link>
                  </div>
                </article>
              ))
            )}
          </div>
        </>
      ) : null}

      <div className="info" style={{ marginTop: 22 }}>
        目前為前端 Mock（集中於 <code>mocks/orders.ts</code>
        ）。之後改接 <code>GET /api/me/order-applications</code> 與{' '}
        <code>GET /api/me/orders</code>。
      </div>
    </section>
  )
}
