import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ORDER_APPLICATION_STATUS_LABEL, ORDER_STATUS_LABEL, type FormalOrder, type OrderStatus, type OrderApplication, type OrderApplicationStatus } from '@yuto-aikatsu/shared'
import { fetchMyOrderApplications } from '../../services/api/order-applications'
import { fetchMyOrders } from '../../services/api/orders'
import { ApiError } from '../../services/api/client'
import { useAuth } from '../../app/AuthContext'
import { StatusBadge } from '../../components/common/StatusBadge'
import { Modal } from '../../components/common/Modal'
import { PaymentCorrection } from '../../components/orders/PaymentCorrection'
import { BannerArt } from '../../components/common/BannerArt'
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

function ResultCard({ item }: { item: FormalOrder['results'][number]['items'][number] }) {
  const [failed, setFailed] = useState(false)
  const showImage = Boolean(item.image_url) && !failed
  return (
    <article className="order-result-card">
      <div className="order-result-art">
        {showImage ? (
          <img
            src={item.image_url!}
            alt={item.catalog_name}
            loading="lazy"
            onError={() => setFailed(true)}
          />
        ) : (
          <span className="order-result-fallback" aria-hidden="true" />
        )}
        <b>× {item.quantity}</b>
      </div>
      <strong>{item.catalog_name}</strong>
      {item.card_code ? <small>{item.card_code}</small> : null}
    </article>
  )
}

function OrderResults({ title, results }: { title: string; results: FormalOrder['results'] }) {
  const published = results.filter((result) => result.published)
  return (
    <details className="order-results">
      <summary>
        <span>{title}</span>
        <span className="order-results-count">
          {published.length === 0 ? '尚未發布' : `${published.length} 次`}
        </span>
      </summary>
      <div className="order-results-body">
        {published.length === 0 ? (
          <p className="note">結果尚未發布</p>
        ) : (
          published.map((result) => (
            <div key={result.id} className="result-block">
              <small>抽卡日 {formatDate(result.drawn_at)}</small>
              <div className="result-items">
                {result.items.map((item) => (
                  <ResultCard key={`${result.id}-${item.catalog_id}`} item={item} />
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </details>
  )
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
  status: OrderApplicationStatus,
): 'ok' | 'wait' | 'fail' | 'default' {
  if (status === 'Approved') return 'ok'
  if (status === 'Rejected') return 'fail'
  return 'wait'
}

function ApplicationDetail({
  application,
  onClose,
  onUpdated,
  onReload,
}: {
  application: OrderApplication
  onClose: () => void
  onUpdated: (application: OrderApplication) => void
  onReload: () => void
}) {
  return (
    <Modal open onClose={onClose} labelledBy="application-detail-title">
      <div className="modalhead">
        <h2 id="application-detail-title">{application.batch_name}</h2>
        <button type="button" className="close" aria-label="關閉申請詳情" onClick={onClose}>×</button>
      </div>
      <div className="application-detail-status">
        <StatusBadge
          status={application.status}
          label={ORDER_APPLICATION_STATUS_LABEL[application.status]}
          tone={applicationTone(application.status)}
        />
        <span>申請時間 {formatDate(application.applied_at)}</span>
      </div>
      <p>
        {application.draw_count} 抽 · 應付 {money(application.amount)} · 已匯合計 {money(application.actual_amount)}
      </p>
      <ul className="order-payments">
        {application.payments.map((payment, index) => (
          <li key={payment.payment_id}>
            第 {index + 1} 筆 {money(payment.transfer_amount)} · 後五碼 {payment.transfer_last_five} · {formatDate(payment.transfer_at)}
          </li>
        ))}
      </ul>
      {application.rejection_reason ? (
        <div className="order-reason">
          <b>{application.status === 'Revision_Required' ? '補正說明：' : '拒絕原因：'}</b>
          {application.rejection_reason}
        </div>
      ) : null}
      <PaymentCorrection application={application} onUpdated={onUpdated} onReload={onReload} />
    </Modal>
  )
}

function orderTone(status: OrderStatus): 'ok' | 'wait' | 'fail' | 'default' {
  if (status === 'Completed') return 'ok'
  return 'wait'
}

export function MyOrdersPage() {
  const [orders, setOrders] = useState<FormalOrder[]>([])
  const { member } = useAuth()
  const [applications, setApplications] = useState<OrderApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [tab, setTab] = useState<TabId>('all')
  const [openApplicationId, setOpenApplicationId] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    setApplications([])
    setOrders([])
    Promise.all([fetchMyOrderApplications(controller.signal), fetchMyOrders(controller.signal)]).then(([data, orderData]) => {
      if (!controller.signal.aborted) { setApplications(data.applications); setOrders(orderData.orders) }
    }).catch((err: unknown) => {
      if (!controller.signal.aborted) setError(err instanceof ApiError ? err.message : '無法載入申請或訂單，請稍後重試。')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [member?.id, attempt])

  const pendingApps = useMemo(
    () =>
      applications.filter((a) =>
        ['Pending', 'Revision_Required'].includes(a.status),
      ),
    [applications],
  )

  const applicationList = useMemo(() => {
    if (tab === 'applications') return pendingApps
    return applications
  }, [tab, pendingApps, applications])

  const activeOrders = useMemo(
    () =>
      orders.filter((o) =>
        ['Pending_Draw', 'Drawing'].includes(o.status),
      ),
    [orders],
  )

  const historyOrders = useMemo(
    () => orders.filter((o) => o.status === 'Completed'),
    [orders],
  )

  const openApplication = applications.find((application) => application.id === openApplicationId) ?? null
  const showApplications = tab === 'all' || tab === 'applications'
  const showActiveOrders = tab === 'all' || tab === 'orders'
  const showHistory = tab === 'all' || tab === 'history'

  return (
    <section className="page-shell">
      <div className="sectiontop orders-page-head">
        <div>
          <h2 className="page-banner-title"><BannerArt index={2} />我的訂單</h2>
          <p>查看代抽申請、正式訂單、抽卡進度與已發布結果。</p>
        </div>
        <Link className="btn primary orders-apply-link" to="/order">
          前往代抽下單
        </Link>
      </div>

      {loading ? <div className="empty" role="status">載入申請與訂單中…</div> : error ? (
        <div className="info" role="alert">
          <p>{error}</p>
          <button type="button" className="btn soft" onClick={() => setAttempt(n => n + 1)}>重新載入</button>
        </div>
      ) : <>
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
          <div className="application-list">
            {applicationList.length === 0 ? (
              <div className="empty">目前沒有符合的代抽申請 ♡</div>
            ) : (
              applicationList.map((app) => (
                <button
                  key={`${member?.id}:${app.id}`}
                  type="button"
                  className="application-row"
                  data-application-id={app.id}
                  onClick={() => setOpenApplicationId(app.id)}
                >
                  <strong>{app.batch_name}</strong>
                  <small>{formatDate(app.applied_at)}</small>
                </button>
              ))
            )}
          </div>
          {openApplication ? (
            <ApplicationDetail
              application={openApplication}
              onClose={() => setOpenApplicationId(null)}
              onUpdated={(updated) => setApplications((current) => current.map((item) => item.id === updated.id ? updated : item))}
              onReload={() => setAttempt((value) => value + 1)}
            />
          ) : null}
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
                        <strong>{order.batch_name}</strong>
                        <small>
                          {order.draw_count} 抽 · {money(order.total_price)}
                          {order.source_application_id
                            ? ' · 來自代抽申請'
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
                      <OrderResults title="已發布的部分結果" results={order.results} />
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
                      <strong>{order.batch_name}</strong>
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
                  <OrderResults title="抽卡結果" results={order.results} />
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
        申請須經管理員核對匯款後才成立正式訂單。抽卡結果發布後，可在「我的卡片」查看每張實體卡片。
      </div>
      </>}
    </section>
  )
}
