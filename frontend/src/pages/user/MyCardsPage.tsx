import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../app/AuthContext'
import type { CardAttribute, CardInstance, CardExchangeStatus } from '@yuto-aikatsu/shared'
import { fetchMyCards } from '../../services/api/draw-results'
import { Link, useSearchParams } from 'react-router-dom'
import { CollectionCard } from '../../components/cards/CollectionCard'
import { BannerArt } from '../../components/common/BannerArt'
import { Mark } from '../../components/common/Mark'
import { ATTRIBUTE_META, CORE_ATTRIBUTES } from '../../styles/siteTheme'
import { ApiError } from '../../services/api/client'
import './my-cards.css'
import './catalog.css'

type SeriesFilter = 'all' | number
type StatusFilter = 'unshipped' | CardExchangeStatus | 'shipped' | 'all'

const clothingTypeForPart = (part: string) => part === '裙子' || part === '褲子' ? '下身' : part

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'unshipped', label: '全部未出貨卡片' },
  { value: 'Available', label: '可交換' },
  { value: 'Locked', label: '交換申請中(鎖卡)' },
  { value: 'Exchanged', label: '已交換' },
  { value: 'shipped', label: '已出貨' },
  { value: 'all', label: '全部卡片（包含已出貨與未出貨）' },
]

function matchesStatus(card: CardInstance, status: StatusFilter) {
  if (status === 'all') return true
  if (status === 'shipped') return card.shipped
  if (card.shipped) return false
  if (status === 'unshipped') return true
  return card.exchange_status === status
}

export function MyCardsPage() {
  const { member } = useAuth()
  const [params, setParams] = useSearchParams()
  const requestedStatus = params.get('exchange_status') ?? 'unshipped'
  const invalidStatus = !STATUS_OPTIONS.some(option => option.value === requestedStatus)
  const statusFilter: StatusFilter = invalidStatus ? 'unshipped' : requestedStatus as StatusFilter
  const [cards, setCards] = useState<CardInstance[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [seriesFilter, setSeriesFilter] = useState<SeriesFilter>('all')
  const [characterFilter, setCharacterFilter] = useState('')
  const [rarityFilter, setRarityFilter] = useState('')
  const [clothingTypeFilter, setClothingTypeFilter] = useState('')
  const [attributeFilter, setAttributeFilter] = useState('')
  const [brandFilter, setBrandFilter] = useState('')

  function setStatusFilter(value: StatusFilter) {
    setParams(current => {
      const next = new URLSearchParams(current)
      if (value === 'unshipped') next.delete('exchange_status')
      else next.set('exchange_status', value)
      return next
    }, { replace: true })
  }

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setCards([])
    setSeriesFilter('all')
    setCharacterFilter('')
    setRarityFilter('')
    setClothingTypeFilter('')
    setAttributeFilter('')
    setBrandFilter('')

    if (invalidStatus) {
      return () => controller.abort()
    }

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
  }, [member?.id, attempt, invalidStatus])

  const statusScoped = useMemo(
    () => cards.filter((card) => matchesStatus(card, statusFilter)),
    [cards, statusFilter],
  )

  const seriesNumbers = useMemo(
    () => [...new Set(statusScoped.map((card) => card.series_number))].sort((a, b) => a - b),
    [statusScoped],
  )

  function seriesLabel(seriesNumber: number) {
    const match = statusScoped.find((card) => card.series_number === seriesNumber)
    return match?.series_description?.trim() || `第 ${seriesNumber} 彈`
  }

  function seriesCardCount(seriesNumber: number) {
    return statusScoped.filter((card) => card.series_number === seriesNumber).length
  }

  const filterOptions = useMemo(() => ({
    characters: [...new Set(statusScoped.map((card) => card.character_name))]
      .sort((a, b) => a.localeCompare(b, 'zh-Hant')),
    rarities: [...new Set(statusScoped.map((card) => card.rarity))].sort(),
    clothingTypes: [...new Set(statusScoped.map((card) => clothingTypeForPart(card.part)))]
      .sort((a, b) => a.localeCompare(b, 'zh-Hant')),
    attributes: CORE_ATTRIBUTES.filter((attr) =>
      statusScoped.some((card) => card.attribute === attr),
    ),
    brands: [...new Set(statusScoped.map((card) => card.brand).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'zh-Hant')),
  }), [statusScoped])

  const filtered = useMemo(() => statusScoped.filter((card) => (
    (seriesFilter === 'all' || card.series_number === seriesFilter) &&
    (!characterFilter || card.character_name === characterFilter) &&
    (!rarityFilter || card.rarity === rarityFilter) &&
    (!clothingTypeFilter || clothingTypeForPart(card.part) === clothingTypeFilter) &&
    (!attributeFilter || card.attribute === attributeFilter) &&
    (!brandFilter || card.brand === brandFilter)
  )), [statusScoped, seriesFilter, characterFilter, rarityFilter, clothingTypeFilter, attributeFilter, brandFilter])

  const hasFilters = seriesFilter !== 'all' || statusFilter !== 'unshipped' ||
    characterFilter !== '' || rarityFilter !== '' || clothingTypeFilter !== '' ||
    attributeFilter !== '' || brandFilter !== ''

  function clearFilters() {
    setSeriesFilter('all')
    setStatusFilter('unshipped')
    setCharacterFilter('')
    setRarityFilter('')
    setClothingTypeFilter('')
    setAttributeFilter('')
    setBrandFilter('')
  }

  const stats = useMemo(() => {
    const unshipped = cards.filter((card) => !card.shipped)
    return {
      total: cards.length,
      available: unshipped.filter((card) => card.exchange_status === 'Available').length,
      locked: unshipped.filter((card) => card.exchange_status === 'Locked').length,
      exchanged: unshipped.filter((card) => card.exchange_status === 'Exchanged').length,
      shipped: cards.filter((card) => card.shipped).length,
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
      <div className="sectiontop my-cards-head">
        <div>
          <h2 className="page-banner-title"><BannerArt index={3} />我的卡片</h2>
          <p>用彈數、屬性、品牌、角色、稀有度和服裝來找。已經寄出的卡要另外選「已出貨」。</p>
        </div>
        <Link className="btn soft cards-exchange-link" to="/exchange">
          去交換廣場 ↗
        </Link>
      </div>

      {invalidStatus ? (
        <div className="info" role="alert">
          <p>卡片狀態不正確</p>
          <button type="button" className="btn soft" onClick={clearFilters}>清除無效狀態</button>
        </div>
      ) : loading ? (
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
              <small>交換申請中</small>
              <strong>{stats.locked}</strong>
            </div>
            <div className="cards-summary-item">
              <small>已交換</small>
              <strong>{stats.exchanged}</strong>
            </div>
            <div className="cards-summary-item">
              <small>已出貨</small>
              <strong>{stats.shipped}</strong>
            </div>
          </div>

          <details className="category-panel">
            <summary>
              <span>{hasFilters ? '篩選中' : '篩選'}</span>
              <span className="category-summary-count" role="status" aria-live="polite" aria-atomic="true">
                顯示 {filtered.length} / {statusScoped.length} 張
              </span>
            </summary>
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
                  onChange={(event) => {
                    setStatusFilter(event.target.value as StatusFilter)
                    setSeriesFilter('all')
                    setCharacterFilter('')
                    setRarityFilter('')
                    setClothingTypeFilter('')
                    setAttributeFilter('')
                    setBrandFilter('')
                  }}
                >
                  {STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <div className="catalog-filter-footer">
              <p className="micro-note">
                顯示 {filtered.length} / {statusScoped.length} 張卡片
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
            <div className="cards-status-note">
              <h3>卡片狀態說明</h3>
              <div className="info">
                <Mark name="a" /> <b>可交換：</b>自己抽到的、還沒寄出、也沒有在跟別人換。
                <br />
                <Mark name="b" /> <b>交換申請中：</b>正在跟別人換，暫時不能再拿去換。
                <br />
                <Mark name="c" /> <b>已交換：</b>已經交換過的，不能再拿去換。
                <br />
                <Mark name="d" /> <b>已出貨：</b>已經寄出的卡不會混進上面那些分類。想一次看全部，選最下面的「全部卡片」。
                <br />
                <span className="note">
                  還沒寄出、但已經被排進出貨單的卡，仍會留在原本的分類，只是暫時不能拿去換。
                </span>
              </div>
            </div>
          </details>

          {duplicates.length > 0 ? (
            <details className="dup-panel">
              <summary>同款式數量（依目前篩選）</summary>
              <div className="dup-chips">
                {duplicates.map((item) => (
                  <span key={item.catalog_id} className="dup-chip">
                    {item.card_code ? `${item.card_code} · ` : ''}{item.name} × {item.count}
                  </span>
                ))}
              </div>
            </details>
          ) : null}

          <div className="collection">
            {filtered.length === 0 ? (
              <div className="empty" style={{ gridColumn: '1 / -1' }}>
                {cards.length === 0
                  ? '還沒有公布到你手上的卡'
                  : statusScoped.length === 0 && statusFilter === 'unshipped'
                    ? '還沒寄出的卡目前沒有。已經寄出的請改選「已出貨」。'
                    : '沒有符合目前條件的卡，請調整條件。'}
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
                  shipped={card.shipped}
                />
              ))
            )}
          </div>

        </>
      )}
    </section>
  )
}
