import { useMemberRecords } from '../../app/useMemberRecords'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CollectionCard } from '../../components/cards/CollectionCard'
import {
  countByCatalog,
  type CardExchangeStatus,
} from '../../mocks/cards'
import './my-cards.css'

type SeriesFilter = 'all' | '1' | '2' | '3'
type StatusFilter = 'all' | CardExchangeStatus

const SERIES_OPTIONS: { value: SeriesFilter; label: string }[] = [
  { value: 'all', label: '全部卡片' },
  { value: '1', label: '第 1 彈' },
  { value: '2', label: '第 2 彈' },
  { value: '3', label: '第 3 彈' },
]

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: '全部狀態' },
  { value: 'Available', label: '可交換' },
  { value: 'Locked', label: '已鎖定' },
  { value: 'Exchanged', label: '已交換' },
]

export function MyCardsPage() {
  const { cards } = useMemberRecords()
  const [seriesFilter, setSeriesFilter] = useState<SeriesFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

  const filtered = useMemo(() => {
    return cards.filter((card) => {
      const seriesOk =
        seriesFilter === 'all' ||
        String(card.series_number) === seriesFilter
      const statusOk =
        statusFilter === 'all' || card.exchange_status === statusFilter
      return seriesOk && statusOk
    })
  }, [seriesFilter, statusFilter, cards])

  const stats = useMemo(() => {
    const available = cards.filter(
      (c) => c.exchange_status === 'Available',
    ).length
    const locked = cards.filter(
      (c) => c.exchange_status === 'Locked',
    ).length
    const exchanged = cards.filter(
      (c) => c.exchange_status === 'Exchanged',
    ).length
    return {
      total: cards.length,
      available,
      locked,
      exchanged,
    }
  }, [cards])

  const duplicates = useMemo(() => countByCatalog(filtered), [filtered])

  return (
    <section className="page-shell">
      <div className="sectiontop">
        <div>
          <h2>我的卡片收藏</h2>
          <p>每張實體卡皆有獨立 ID；已鎖定／已交換卡片不可再次交換。</p>
        </div>
        <Link className="btn soft" to="/exchange">
          去交換廣場 ↗
        </Link>
      </div>

      <div className="cards-summary">
        <div className="cards-summary-item">
          <small>持有總數</small>
          <strong>{stats.total}</strong>
        </div>
        <div className="cards-summary-item">
          <small>可交換</small>
          <strong>{stats.available}</strong>
        </div>
        <div className="cards-summary-item">
          <small>已鎖定</small>
          <strong>{stats.locked}</strong>
        </div>
        <div className="cards-summary-item">
          <small>已交換取得</small>
          <strong>{stats.exchanged}</strong>
        </div>
      </div>

      <div className="category-panel">
        <div className="category-label">🌷 按彈數分類</div>
        <div className="category-row">
          {SERIES_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`catbtn ${seriesFilter === opt.value ? 'selected' : ''}`}
              onClick={() => setSeriesFilter(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <div className="category-label" style={{ marginTop: 12 }}>
          ✨ 按狀態分類
        </div>
        <div className="category-row">
          {STATUS_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`catbtn ${statusFilter === opt.value ? 'selected' : ''}`}
              onClick={() => setStatusFilter(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {duplicates.length > 0 ? (
        <div className="dup-panel">
          <h3>同款式數量（依目前篩選）</h3>
          <div className="dup-chips">
            {duplicates.map((item) => (
              <span key={item.catalog_id} className="dup-chip">
                {item.name} × {item.count}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div className="collection">
        {filtered.length === 0 ? (
          <div className="empty" style={{ gridColumn: '1 / -1' }}>
            這個分類目前沒有卡片 ♡
          </div>
        ) : (
          filtered.map((card) => (
            <CollectionCard
              key={card.id}
              id={card.id}
              name={card.name}
              emoji={card.emoji}
              rarity={card.rarity}
              color={card.color}
              seriesNumber={card.series_number}
              exchangeStatus={card.exchange_status}
              catalogId={card.catalog_id}
            />
          ))
        )}
      </div>

      <div className="sectiontop">
        <h2>卡片狀態說明</h2>
      </div>
      <div className="info">
        🟢 <b>可交換：</b>原始抽得、未出貨、未鎖定的卡片。
        <br />
        🟠 <b>交換鎖定：</b>正在正式交換申請中，不能再用於另一筆交換。
        <br />
        🟣 <b>已交換：</b>透過交換取得的卡片不可再次交換。
        <br />
        <span className="note">
          卡片收藏功能尚未開放，取得卡片後才能參與交換。
        </span>
      </div>
    </section>
  )
}
