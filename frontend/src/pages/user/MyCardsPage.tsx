import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../app/AuthContext'
import type { CardInstance, CardExchangeStatus } from '@yuto-aikatsu/shared'
import { fetchMyCards } from '../../services/api/draw-results'
import { Link } from 'react-router-dom'
import { CollectionCard } from '../../components/cards/CollectionCard'
import './my-cards.css'

type SeriesFilter = 'all' | string
type StatusFilter = 'all' | CardExchangeStatus

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'all', label: '全部狀態' },
  { value: 'Available', label: '可交換' },
  { value: 'Locked', label: '已鎖定' },
  { value: 'Exchanged', label: '已交換' },
]

export function MyCardsPage() {
  const { member } = useAuth()
  const [cards, setCards] = useState<CardInstance[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [seriesFilter, setSeriesFilter] = useState<SeriesFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true); setError(''); setCards([]); setSeriesFilter('all'); setStatusFilter('all')
    fetchMyCards(controller.signal).then(data => { if (!controller.signal.aborted) setCards(data.cards) })
      .catch((err: unknown) => { if (!controller.signal.aborted) setError(err instanceof Error ? err.message : '無法載入卡片') })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [member?.id, attempt])
  const seriesOptions = useMemo(() => [{ value: 'all', label: '全部卡片' },
    ...[...new Set(cards.map(card => card.series_number))].sort((a, b) => a - b).map(value => ({ value: String(value), label: `第 ${value} 彈` })),
  ], [cards])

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

  const duplicates = useMemo(() => {
    const grouped = new Map<string, { catalog_id: string; card_code: string | null; name: string; count: number }>()
    for (const card of filtered) {
      const entry = grouped.get(card.catalog_id)
      if (entry) entry.count++
      else grouped.set(card.catalog_id, { catalog_id: card.catalog_id, card_code: card.card_code, name: card.name, count: 1 })
    }
    return [...grouped.values()]
  }, [filtered])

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

      {loading ? <div className="empty" role="status">載入卡片中…</div> : error ? <div className="info" role="alert">
        <p>{error}</p><button type="button" className="btn soft" onClick={() => setAttempt(n => n + 1)}>重新載入</button>
      </div> : <>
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
          {seriesOptions.map((opt) => (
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
                {item.card_code ? `${item.card_code} · ` : ''}{item.name} × {item.count}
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
              imageUrl={card.image_url}
              cardCode={card.card_code}
              rarity={card.rarity}
              seriesNumber={card.series_number}
              exchangeStatus={card.exchange_status}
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
          此處顯示已發布結果中的持有卡片；能否交換仍須符合交換期間、所有權與出貨規則。
        </span>
      </div>
      </>}
    </section>
  )
}
