import { useEffect, useMemo, useState } from 'react'
import type { CatalogCard as CatalogCardData } from '@yuto-aikatsu/shared'
import { CatalogCard } from '../../components/cards/CatalogCard'
import { fetchCatalog } from '../../services/api/catalog'
import { ApiError } from '../../services/api/client'
import './my-cards.css'
import './catalog.css'

type SeriesFilter = 'all' | number

export function CatalogPage() {
  const [cards, setCards] = useState<CatalogCardData[]>([])
  const [seriesFilter, setSeriesFilter] = useState<SeriesFilter>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadCount, setReloadCount] = useState(0)

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      setLoading(true)
      setError(null)
      try {
        const data = await fetchCatalog(controller.signal)
        if (controller.signal.aborted) return
        setCards(data.cards)
        setSeriesFilter('all')
      } catch (err) {
        if (controller.signal.aborted) return
        setError(
          err instanceof ApiError
            ? err.message
            : '無法載入卡面資料，請稍後再試。',
        )
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void load()
    return () => controller.abort()
  }, [reloadCount])

  const seriesNumbers = useMemo(
    () => [...new Set(cards.map((card) => card.series_number))].sort((a, b) => a - b),
    [cards],
  )

  const filtered = useMemo(() => {
    if (seriesFilter === 'all') return cards
    return cards.filter((card) => card.series_number === seriesFilter)
  }, [cards, seriesFilter])

  return (
    <section className="page-shell">
      <div className="sectiontop">
        <div>
          <h2>📚 卡面圖鑑</h2>
          <p>按照彈數瀏覽卡面種類，與「我的卡片」中的實體卡不同。</p>
        </div>
        <span className="tag">
          {loading ? '載入中…' : error ? '載入失敗' : `共 ${cards.length} 種卡面`}
        </span>
      </div>

      <div className="category-panel">
        <div className="category-label">選擇卡片系列</div>
        <div className="category-row">
          <button
            type="button"
            className={`catbtn ${seriesFilter === 'all' ? 'selected' : ''}`}
            aria-pressed={seriesFilter === 'all'}
            disabled={loading || !!error}
            onClick={() => setSeriesFilter('all')}
          >
            全部彈數
          </button>
          {seriesNumbers.map((seriesNumber) => (
            <button
              key={seriesNumber}
              type="button"
              className={`catbtn ${seriesFilter === seriesNumber ? 'selected' : ''}`}
              aria-pressed={seriesFilter === seriesNumber}
              disabled={loading || !!error}
              onClick={() => setSeriesFilter(seriesNumber)}
            >
              第 {seriesNumber} 彈
            </button>
          ))}
        </div>
        {!loading && !error ? (
          <p className="micro-note">
            顯示 {filtered.length} / {cards.length} 種卡面
          </p>
        ) : null}
      </div>

      {loading ? (
        <div className="empty" role="status">載入卡面中…</div>
      ) : error ? (
        <div className="info catalog-error" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="btn soft"
            onClick={() => setReloadCount((count) => count + 1)}
          >
            重新載入
          </button>
        </div>
      ) : (
        <div className="collection">
          {filtered.length === 0 ? (
            <div className="empty" style={{ gridColumn: '1 / -1' }}>
              {cards.length === 0 ? '圖鑑尚無卡面資料' : '這個系列目前沒有卡面 ♡'}
            </div>
          ) : (
            filtered.map((card) => (
              <CatalogCard
                key={card.catalog_id}
                catalogId={card.catalog_id}
                name={`${card.character_name}・${card.outfit_name}${card.part}`}
                rarity={card.rarity}
                imageUrl={card.image_url}
                seriesNumber={card.series_number}
                characterName={card.character_name}
                part={card.part}
              />
            ))
          )}
        </div>
      )}

      <div className="info" style={{ marginTop: 20 }}>
        📖 <b>卡面 vs. 實體卡片：</b>
        卡面圖鑑每種款式只展示一次；正式抽卡後才會在「我的卡片」中產生各自的實體卡片編號。
      </div>
    </section>
  )
}
