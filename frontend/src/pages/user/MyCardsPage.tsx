import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../app/AuthContext'
import type { CardAttribute, CardInstance, CardExchangeStatus } from '@yuto-aikatsu/shared'
import { fetchMyCards } from '../../services/api/draw-results'
import { Link } from 'react-router-dom'
import { CollectionCard } from '../../components/cards/CollectionCard'
import { BannerArt } from '../../components/common/BannerArt'
import { Mark } from '../../components/common/Mark'
import { ATTRIBUTE_META, CORE_ATTRIBUTES } from '../../styles/siteTheme'
import { ApiError } from '../../services/api/client'
import './my-cards.css'
import './catalog.css'

type SeriesFilter = 'all' | number
type StatusFilter = 'all' | CardExchangeStatus

const clothingTypeForPart = (part: string) => part === '裙子' || part === '褲子' ? '下身' : part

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
  const [characterFilter, setCharacterFilter] = useState('')
  const [rarityFilter, setRarityFilter] = useState('')
  const [clothingTypeFilter, setClothingTypeFilter] = useState('')
  const [attributeFilter, setAttributeFilter] = useState('')
  const [brandFilter, setBrandFilter] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setCards([])
    setSeriesFilter('all')
    setStatusFilter('all')
    setCharacterFilter('')
    setRarityFilter('')
    setClothingTypeFilter('')
    setAttributeFilter('')
    setBrandFilter('')

    fetchMyCards(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setCards(data.cards)
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof ApiError
              ? err.message
              : err instanceof Error
                ? err.message
                : '無法載入卡片',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [member?.id, attempt])

  const seriesNumbers = useMemo(
    () => [...new Set(cards.map((card) => card.series_number))].sort((a, b) => a - b),
    [cards],
  )

  function seriesLabel(seriesNumber: number) {
    const match = cards.find((card) => card.series_number === seriesNumber)
    return match?.series_description?.trim() || `第 ${seriesNumber} 彈`
  }

  function seriesCardCount(seriesNumber: number) {
    return cards.filter((card) => card.series_number === seriesNumber).length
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

  const filtered = useMemo(() => cards.filter((card) => (
    (seriesFilter === 'all' || card.series_number === seriesFilter) &&
    (statusFilter === 'all' || card.exchange_status === statusFilter) &&
    (!characterFilter || card.character_name === characterFilter) &&
    (!rarityFilter || card.rarity === rarityFilter) &&
    (!clothingTypeFilter || clothingTypeForPart(card.part) === clothingTypeFilter) &&
    (!attributeFilter || card.attribute === attributeFilter) &&
    (!brandFilter || card.brand === brandFilter)
  )), [cards, seriesFilter, statusFilter, characterFilter, rarityFilter, clothingTypeFilter, attributeFilter, brandFilter])

  const hasFilters = seriesFilter !== 'all' || statusFilter !== 'all' ||
    characterFilter !== '' || rarityFilter !== '' || clothingTypeFilter !== '' ||
    attributeFilter !== '' || brandFilter !== ''

  function clearFilters() {
    setSeriesFilter('all')
    setStatusFilter('all')
    setCharacterFilter('')
    setRarityFilter('')
    setClothingTypeFilter('')
    setAttributeFilter('')
    setBrandFilter('')
  }

  const stats = useMemo(() => {
    const available = cards.filter((c) => c.exchange_status === 'Available').length
    const locked = cards.filter((c) => c.exchange_status === 'Locked').length
    const exchanged = cards.filter((c) => c.exchange_status === 'Exchanged').length
    return { total: cards.length, available, locked, exchanged }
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
          <h2 className="page-banner-title"><BannerArt index={3} />我的卡片</h2>
          <p>依彈數、屬性、品牌、角色、稀有度、服裝類型與交換狀態查詢持有卡片。</p>
        </div>
        <Link className="btn soft" to="/exchange">
          去交換廣場 ↗
        </Link>
      </div>

      {loading ? (
        <div className="empty" role="status">載入卡片中…</div>
      ) : error ? (
        <div className="info" role="alert">
          <p>{error}</p>
          <button type="button" className="btn soft" onClick={() => setAttempt((n) => n + 1)}>
            重新載入
          </button>
        </div>
      ) : (
        <>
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
            <div className="category-label">選擇卡片系列</div>
            <div className="category-row">
              <button
                type="button"
                className={`catbtn ${seriesFilter === 'all' ? 'selected' : ''}`}
                aria-pressed={seriesFilter === 'all'}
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
                  onClick={() => setSeriesFilter(seriesNumber)}
                >
                  {seriesLabel(seriesNumber)} · {seriesCardCount(seriesNumber)} 張
                </button>
              ))}
            </div>

            <div className="catalog-filter-grid my-cards-filter-grid">
              <label className="catalog-filter" htmlFor="my-cards-attribute">
                <span>屬性</span>
                <select
                  id="my-cards-attribute"
                  className="field"
                  value={attributeFilter}
                  onChange={(event) => setAttributeFilter(event.target.value)}
                >
                  <option value="">全部屬性</option>
                  {filterOptions.attributes.map((attribute) => (
                    <option key={attribute} value={attribute}>
                      {ATTRIBUTE_META[attribute as CardAttribute].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="catalog-filter" htmlFor="my-cards-brand">
                <span>品牌</span>
                <select
                  id="my-cards-brand"
                  className="field"
                  value={brandFilter}
                  onChange={(event) => setBrandFilter(event.target.value)}
                >
                  <option value="">全部品牌</option>
                  {filterOptions.brands.map((brand) => (
                    <option key={brand} value={brand}>{brand}</option>
                  ))}
                </select>
              </label>
              <label className="catalog-filter" htmlFor="my-cards-character">
                <span>角色</span>
                <select
                  id="my-cards-character"
                  className="field"
                  value={characterFilter}
                  onChange={(event) => setCharacterFilter(event.target.value)}
                >
                  <option value="">全部角色</option>
                  {filterOptions.characters.map((character) => (
                    <option key={character} value={character}>{character}</option>
                  ))}
                </select>
              </label>
              <label className="catalog-filter" htmlFor="my-cards-rarity">
                <span>稀有度</span>
                <select
                  id="my-cards-rarity"
                  className="field"
                  value={rarityFilter}
                  onChange={(event) => setRarityFilter(event.target.value)}
                >
                  <option value="">全部稀有度</option>
                  {filterOptions.rarities.map((rarity) => (
                    <option key={rarity} value={rarity}>{rarity}</option>
                  ))}
                </select>
              </label>
              <label className="catalog-filter" htmlFor="my-cards-part">
                <span>服裝類型</span>
                <select
                  id="my-cards-part"
                  className="field"
                  value={clothingTypeFilter}
                  onChange={(event) => setClothingTypeFilter(event.target.value)}
                >
                  <option value="">全部服裝類型</option>
                  {filterOptions.clothingTypes.map((clothingType) => (
                    <option key={clothingType} value={clothingType}>{clothingType}</option>
                  ))}
                </select>
              </label>
              <label className="catalog-filter" htmlFor="my-cards-status">
                <span>狀態</span>
                <select
                  id="my-cards-status"
                  className="field"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="catalog-filter-footer">
              <p className="micro-note" role="status" aria-live="polite" aria-atomic="true">
                顯示 {filtered.length} / {cards.length} 張卡片
              </p>
              <button
                type="button"
                className="btn soft catalog-clear-filters"
                disabled={!hasFilters}
                onClick={clearFilters}
              >
                清除篩選
              </button>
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
                {cards.length === 0
                  ? '尚未持有已發布的卡片'
                  : '沒有符合目前篩選條件的卡片，請調整條件。'}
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
                  attribute={card.attribute}
                  brand={card.brand}
                  seriesNumber={card.series_number}
                  seriesLabel={card.series_description}
                  exchangeStatus={card.exchange_status}
                />
              ))
            )}
          </div>

          <div className="sectiontop">
            <h2>卡片狀態說明</h2>
          </div>
          <div className="info">
            <Mark name="a" /> <b>可交換：</b>原始抽得、未出貨、未鎖定的卡片。
            <br />
            <Mark name="b" /> <b>交換鎖定：</b>正在正式交換申請中，不能再用於另一筆交換。
            <br />
            <Mark name="c" /> <b>已交換：</b>透過交換取得的卡片不可再次交換。
            <br />
            <span className="note">
              此處顯示已發布結果中的持有卡片；能否交換仍須符合交換期間、所有權與出貨規則。
            </span>
          </div>
        </>
      )}
    </section>
  )
}
