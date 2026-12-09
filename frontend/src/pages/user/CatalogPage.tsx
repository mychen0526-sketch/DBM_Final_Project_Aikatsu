import { useEffect, useMemo, useState } from 'react'
import type { CardAttribute, CardSeries, CatalogCard as CatalogCardData } from '@yuto-aikatsu/shared'
import { CatalogCard } from '../../components/cards/CatalogCard'
import { BannerArt } from '../../components/common/BannerArt'
import { Mark } from '../../components/common/Mark'
import { fetchCatalog } from '../../services/api/catalog'
import { fetchCardSeries } from '../../services/api/card-series'
import { ApiError } from '../../services/api/client'
import { ATTRIBUTE_META, CORE_ATTRIBUTES } from '../../styles/siteTheme'
import './my-cards.css'
import './catalog.css'

type CatalogFilters = {
  seriesNumber?: number
  character?: string
  rarity?: string
  clothingType?: string
  attribute?: string
  brand?: string
}

const clothingTypeForPart = (part: string) => part === '裙子' || part === '褲子' ? '下身' : part

function filterCatalog(cards: CatalogCardData[], filters: CatalogFilters) {
  return cards.filter((card) => (
    (filters.seriesNumber === undefined || card.series_number === filters.seriesNumber) &&
    (!filters.character || card.character_name === filters.character) &&
    (!filters.rarity || card.rarity === filters.rarity) &&
    (!filters.clothingType || clothingTypeForPart(card.part) === filters.clothingType) &&
    (!filters.attribute || card.attribute === filters.attribute) &&
    (!filters.brand || card.brand === filters.brand)
  ))
}

export function CatalogPage() {
  const [cards, setCards] = useState<CatalogCardData[]>([])
  const [series, setSeries] = useState<CardSeries[]>([])
  const [filters, setFilters] = useState<CatalogFilters>({})
  const seriesFilter = filters.seriesNumber
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadCount, setReloadCount] = useState(0)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [narrowFilters, setNarrowFilters] = useState(() => window.matchMedia('(max-width: 760px)').matches)

  useEffect(() => {
    const query = window.matchMedia('(max-width: 760px)')
    const update = () => setNarrowFilters(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      setLoading(true)
      setError(null)
      try {
        const [data, seriesData] = await Promise.all([
          fetchCatalog(controller.signal), fetchCardSeries(controller.signal),
        ])
        if (controller.signal.aborted) return
        setCards(data.cards)
        setSeries(seriesData.series)
        setFilters({})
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
    () => [...new Set(series.map((item) => item.series_number))].sort((a, b) => a - b),
    [series],
  )

  function seriesLabel(seriesNumber: number) {
    const match = series.find((item) => item.series_number === seriesNumber)
    return match?.description?.trim() || `第 ${seriesNumber} 彈`
  }

  function seriesCardCount(seriesNumber: number) {
    return series
      .filter((item) => item.series_number === seriesNumber)
      .reduce((sum, item) => sum + item.card_count, 0)
  }

  const filterOptions = useMemo(() => ({
    characters: [...new Set(cards.map((card) => card.character_name))]
      .sort((a, b) => a.localeCompare(b, 'zh-Hant')),
    rarities: [...new Set(cards.map((card) => card.rarity))].sort(),
    clothingTypes: [...new Set(cards.map((card) => clothingTypeForPart(card.part)))]
      .sort((a, b) => a.localeCompare(b, 'zh-Hant')),
    attributes: CORE_ATTRIBUTES.filter((attr) =>
      cards.some((card) => card.attribute === attr),
    ),
    brands: [...new Set(cards.map((card) => card.brand).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'zh-Hant')),
  }), [cards])

  const filtered = useMemo(() => filterCatalog(cards, filters), [cards, filters])
  const hasFilters = Object.keys(filters).length > 0

  function changeFilter<Key extends keyof CatalogFilters>(key: Key, value: CatalogFilters[Key]) {
    if (loading || error || filters[key] === value) return
    const nextFilters = { ...filters }
    if (value === undefined) delete nextFilters[key]
    else nextFilters[key] = value
    setFilters(nextFilters)

    if (import.meta.env.DEV && Object.keys(nextFilters).length > 0) {
      void fetch('/api/analytics/catalog-filters', {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ filters: nextFilters, resultCount: filterCatalog(cards, nextFilters).length }),
      }).catch(() => {
        // 事件回傳失敗時，使用者仍可繼續篩選圖鑑。
      })
    }
  }

  return (
    <section className="page-shell">
      <div className="sectiontop">
        <div>
          <h2 className="page-banner-title"><BannerArt index={4} />卡面圖鑑</h2>
          <p>依系列找卡面。還沒匯入的系列會標出來，這裡不跟著某一輪代抽批次。</p>
        </div>
        <span className="tag">
          {loading ? '載入中…' : error ? '載入失敗' : `共 ${cards.length} 種卡面`}
        </span>
      </div>

      <details
        className="category-panel catalog-filter-panel"
        open={!narrowFilters || filtersOpen}
        onToggle={(event) => {
          if (!narrowFilters) {
            event.currentTarget.open = true
            return
          }
          setFiltersOpen(event.currentTarget.open)
        }}
      >
        <summary>
          <span>{hasFilters ? '篩選中' : '篩選'}</span>
          <span className="category-summary-count">
            {loading ? '載入中…' : error ? '載入失敗' : `顯示 ${filtered.length} / ${cards.length} 種`}
          </span>
        </summary>
        <div className="catalog-filter-body">
        <div className="category-label">選擇卡片系列</div>
        <div className="category-row">
          <button
            type="button"
            className={`catbtn ${seriesFilter === undefined ? 'selected' : ''}`}
            aria-pressed={seriesFilter === undefined}
            disabled={loading || !!error}
            onClick={() => changeFilter('seriesNumber', undefined)}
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
              onClick={() => changeFilter('seriesNumber', seriesNumber)}
            >
              {seriesLabel(seriesNumber)} · {seriesCardCount(seriesNumber) > 0 ? `${seriesCardCount(seriesNumber)} 種` : '尚未匯入'}
            </button>
          ))}
        </div>
        <div className="catalog-filter-grid">
          <label className="catalog-filter" htmlFor="catalog-attribute">
            <span>屬性</span>
            <select
              id="catalog-attribute"
              className="field"
              value={filters.attribute ?? ''}
              disabled={loading || !!error}
              onChange={(event) => changeFilter('attribute', event.target.value || undefined)}
            >
              <option value="">全部屬性</option>
              {filterOptions.attributes.map((attribute) => (
                <option key={attribute} value={attribute}>
                  {ATTRIBUTE_META[attribute as CardAttribute].label}
                </option>
              ))}
            </select>
          </label>
          <label className="catalog-filter" htmlFor="catalog-brand">
            <span>品牌</span>
            <select
              id="catalog-brand"
              className="field"
              value={filters.brand ?? ''}
              disabled={loading || !!error}
              onChange={(event) => changeFilter('brand', event.target.value || undefined)}
            >
              <option value="">全部品牌</option>
              {filterOptions.brands.map((brand) => (
                <option key={brand} value={brand}>{brand}</option>
              ))}
            </select>
          </label>
          <label className="catalog-filter" htmlFor="catalog-character">
            <span>角色</span>
            <select
              id="catalog-character"
              className="field"
              value={filters.character ?? ''}
              disabled={loading || !!error}
              onChange={(event) => changeFilter('character', event.target.value || undefined)}
            >
              <option value="">全部角色</option>
              {filterOptions.characters.map((character) => (
                <option key={character} value={character}>{character}</option>
              ))}
            </select>
          </label>
          <label className="catalog-filter" htmlFor="catalog-rarity">
            <span>稀有度</span>
            <select
              id="catalog-rarity"
              className="field"
              value={filters.rarity ?? ''}
              disabled={loading || !!error}
              onChange={(event) => changeFilter('rarity', event.target.value || undefined)}
            >
              <option value="">全部稀有度</option>
              {filterOptions.rarities.map((rarity) => (
                <option key={rarity} value={rarity}>{rarity}</option>
              ))}
            </select>
          </label>
          <label className="catalog-filter" htmlFor="catalog-part">
            <span>服裝類型</span>
            <select
              id="catalog-part"
              className="field"
              value={filters.clothingType ?? ''}
              disabled={loading || !!error}
              onChange={(event) => changeFilter('clothingType', event.target.value || undefined)}
            >
              <option value="">全部服裝類型</option>
              {filterOptions.clothingTypes.map((clothingType) => (
                <option key={clothingType} value={clothingType}>{clothingType}</option>
              ))}
            </select>
          </label>
        </div>
        {!loading && !error ? (
          <div className="catalog-filter-footer">
            <p className="micro-note" role="status" aria-live="polite" aria-atomic="true">
              顯示 {filtered.length} / {cards.length} 種卡面
            </p>
            <button
              type="button"
              className="btn soft catalog-clear-filters"
              disabled={!hasFilters}
              onClick={() => setFilters({})}
            >
              清除篩選
            </button>
          </div>
        ) : null}
        </div>
      </details>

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
              {seriesFilter !== undefined && !cards.some(card => card.series_number === seriesFilter)
                ? `${seriesLabel(seriesFilter)}尚未匯入卡面資料`
                : cards.length === 0
                ? '圖鑑尚無卡面資料'
                : '沒有符合目前篩選條件的卡面，請調整條件。'}
            </div>
          ) : (
            filtered.map((card) => (
              <CatalogCard
                key={card.catalog_id}
                cardCode={card.card_code}
                name={`${card.character_name}・${card.outfit_name}${card.part}`}
                rarity={card.rarity}
                attribute={card.attribute}
                brand={card.brand}
                imageUrl={card.image_url}
                seriesNumber={card.series_number}
                seriesLabel={seriesLabel(card.series_number)}
                characterName={card.character_name}
                part={card.part}
              />
            ))
          )}
        </div>
      )}

      {!loading && !error && cards.some((card) => card.source_url) ? (
        <p className="micro-note">
          卡圖與日文原始資料來自官方圖鑑；中文服裝名稱為本專案譯名。
        </p>
      ) : null}

      <div className="info" style={{ marginTop: 20 }}>
        <Mark name="a" /> <b>卡面 vs. 實體卡片：</b>
        卡面圖鑑每種款式只展示一次；正式抽卡後才會在「我的卡片」中產生各自的實體卡片編號。
      </div>
    </section>
  )
}
