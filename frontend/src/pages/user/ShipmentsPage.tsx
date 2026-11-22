import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { StatusBadge } from '../../components/common/StatusBadge'
import { SHIPMENT_STATUS_LABEL, type MemberShipment, type ShipmentStatus } from '@yuto-aikatsu/shared'
import { useAuth } from '../../app/AuthContext'
import { getMyShipments } from '../../services/api/me'
import { BannerArt } from '../../components/common/BannerArt'
import { Mark } from '../../components/common/Mark'
import './shipments.css'

type TabId = 'all' | 'Pending' | 'Shipped' | 'Cancelled'

const TABS: { id: TabId; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'Pending', label: '待出貨' },
  { id: 'Shipped', label: '已出貨' },
  { id: 'Cancelled', label: '已取消' },
]

function money(value: number) {
  return `NT$ ${value.toLocaleString('zh-TW')}`
}

function formatDate(iso: string | null) {
  if (!iso) return '—'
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

function statusTone(
  status: ShipmentStatus,
): 'ok' | 'wait' | 'fail' | 'default' {
  if (status === 'Shipped') return 'ok'
  if (status === 'Cancelled') return 'fail'
  return 'wait'
}

function ShipmentCardThumbnail({ url }: { url: string | null }) {
  const [failed, setFailed] = useState(false)
  return url && !failed ? (
    <img className="shipment-item-image" src={url} alt="" loading="lazy" onError={() => setFailed(true)} />
  ) : (
    <span className="emoji" aria-hidden><Mark name="a" /></span>
  )
}

export function ShipmentsPage() {
  const { member } = useAuth()
  return member ? <MemberShipments key={member.id} /> : null
}

function MemberShipments() {
  const [shipments, setShipments] = useState<MemberShipment[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [tab, setTab] = useState<TabId>('all')

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    getMyShipments(controller.signal)
      .then(({ shipments }) => {
        if (!controller.signal.aborted) setShipments(shipments)
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : '無法載入出貨紀錄')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [attempt])

  const pending = useMemo(
    () => shipments.filter((s) => s.status === 'Pending'),
    [shipments],
  )
  const shipped = useMemo(
    () => shipments.filter((s) => s.status === 'Shipped'),
    [shipments],
  )
  const cancelled = useMemo(
    () => shipments.filter((s) => s.status === 'Cancelled'),
    [shipments],
  )

  const list = useMemo(() => {
    if (tab === 'all') return shipments
    return shipments.filter((s) => s.status === tab)
  }, [tab, shipments])

  return (
    <section className="page-shell">
      <div className="sectiontop">
        <div>
          <h2 className="page-banner-title"><BannerArt index={1} />出貨紀錄</h2>
          <p>查看出貨單、國際運費與卡片明細；明細由管理員建立後不可自行修改。</p>
        </div>
        <Link className="btn soft" to="/cards">
          我的卡片 ↗
        </Link>
      </div>

      <div className="shipments-stats">
        <div className="shipments-stat">
          <small>待出貨</small>
          <strong>{loading || error ? '—' : pending.length}</strong>
        </div>
        <div className="shipments-stat">
          <small>已出貨</small>
          <strong>{loading || error ? '—' : shipped.length}</strong>
        </div>
        <div className="shipments-stat">
          <small>已取消</small>
          <strong>{loading || error ? '—' : cancelled.length}</strong>
        </div>
      </div>

      <div className="shipments-tabs" role="tablist" aria-label="出貨狀態">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`shipments-tab ${tab === item.id ? 'selected' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="shipments-list">
        {loading ? (
          <div className="empty" role="status">載入出貨紀錄中…</div>
        ) : error ? (
          <div className="empty" role="alert">
            {error} <button type="button" className="btn soft" onClick={() => setAttempt((n) => n + 1)}>重新載入</button>
          </div>
        ) : list.length === 0 ? (
          <div className="empty">這個分類目前沒有出貨單 ♡</div>
        ) : (
          list.map((s) => (
            <article
              key={s.id}
              className={`shipment-card ${s.status === 'Cancelled' ? 'is-cancelled' : ''}`}
            >
              <div className="shipment-head">
                <div>
                  <strong>出貨紀錄</strong>
                  <small>
                    建立：{formatDate(s.created_at)}
                    {s.shipped_at
                      ? ` · 出貨：${formatDate(s.shipped_at)}`
                      : ''}
                    {s.cancelled_at
                      ? ` · 取消：${formatDate(s.cancelled_at)}`
                      : ''}
                  </small>
                </div>
                <StatusBadge
                  status={s.status}
                  label={SHIPMENT_STATUS_LABEL[s.status]}
                  tone={statusTone(s.status)}
                />
              </div>

              <div className="shipment-meta">
                <div className="shipment-meta-item">
                  <span>國際運費</span>
                  <b>{money(s.international_shipping_fee)}</b>
                </div>
                <div className="shipment-meta-item">
                  <span>卡片張數</span>
                  <b>{s.items.length} 張</b>
                </div>
                <div className="shipment-meta-item">
                  <span>狀態說明</span>
                  <b>
                    {s.status === 'Pending'
                      ? '管理員準備寄送中'
                      : s.status === 'Shipped'
                        ? '已確認寄出'
                        : '已取消（保留歷史）'}
                  </b>
                </div>
              </div>

              <p className="shipment-items-label">出貨明細（建立後不可修改）</p>
              <div className="shipment-items">
                {s.items.map((item) => (
                  <div key={item.card_instance_id} className="shipment-item">
                    <ShipmentCardThumbnail key={item.image_url} url={item.image_url} />
                    <div>
                      <strong>{item.name}</strong>
                      <small>
                        第 {item.series_number} 彈 · {item.rarity}
                      </small>
                    </div>
                  </div>
                ))}
              </div>

              {s.status === 'Cancelled' && s.cancellation_reason ? (
                <div className="shipment-cancel-note">
                  取消原因：{s.cancellation_reason}
                </div>
              ) : null}
            </article>
          ))
        )}
      </div>

      <div className="sectiontop">
        <h2>注意事項</h2>
      </div>
      <div className="info">
        <Mark name="a" /> 出貨單由管理員建立；會員端只可查閱進度與明細。
        <br />
        <Mark name="b" /> 建立後卡片明細不可修改；要改只能取消後再建新單。
        <br />
        <Mark name="c" /> 管理員取消已出貨的單據時，紀錄仍會保留原出貨時間。
        <br />
        <Mark name="d" /> 已列入有效出貨單的卡片，通常不可再參與交換。
      </div>
    </section>
  )
}
