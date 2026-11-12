import { useMemo, useState } from 'react'
import { CatalogCard } from '../../components/cards/CatalogCard'
import { mockCatalog } from '../../mocks/catalog'
import './my-cards.css'
import './catalog.css'

type SeriesFilter = 'all' | '1' | '2' | '3' | '4'

const SERIES_OPTIONS: { value: SeriesFilter; label: string }[] = [
  { value: 'all', label: '全部彈數' },
  { value: '1', label: '第 1 彈' },
  { value: '2', label: '第 2 彈' },
  { value: '3', label: '第 3 彈' },
  { value: '4', label: '第 4 彈' },
]

const OFFICIAL_CATALOG_URL =
  'https://dcd.aikatsu.com/encore/cardlist/?search=true&series=629001&display=1&sort=1'

export function CatalogPage() {
  const [seriesFilter, setSeriesFilter] = useState<SeriesFilter>('all')

  const filtered = useMemo(() => {
    if (seriesFilter === 'all') return mockCatalog
    return mockCatalog.filter(
      (card) => String(card.series_number) === seriesFilter,
    )
  }, [seriesFilter])

  return (
    <section className="page-shell">
      <div className="teammate-note">
        <b>給組員 A／負責圖鑑的同學：</b>
        <br />
        目前此頁先用前端 Mock 還原原型畫面。正式卡面資料與圖片可從官方圖鑑串接或匯入：
        <br />
        <a href={OFFICIAL_CATALOG_URL} target="_blank" rel="noreferrer">
          {OFFICIAL_CATALOG_URL}
        </a>
        <br />
        <b>功能期待：</b>
        可以的話，希望查詢／篩選功能盡量對齊官方圖鑑頁（例如系列、角色、稀有度、部位等條件），做成
        <b>繁體中文版介面</b>
        ；資料欄位與圖片來源再依我們的 CARD_CATALOG／R2 規劃落地。
        <br />
        <span className="note">
          建議流程：先對照官方有哪些篩選條件 → 對應到我們的表單與 API → 整理系列／卡面欄位寫入
          CARD_CATALOG（或 CSV 匯入）→ 圖片存 R2，資料庫只存
          URL。官方站為動態頁，需另外解析資料來源，不要在前端直接爬、也不要把官方圖硬編碼進
          repo。
        </span>
      </div>

      <div className="sectiontop">
        <div>
          <h2>📚 卡面圖鑑</h2>
          <p>按照彈數瀏覽卡面種類，與「我的卡片」中的實體卡不同。</p>
        </div>
        <span className="tag">展示版圖鑑</span>
      </div>

      <div className="category-panel">
        <div className="category-label">選擇卡片系列</div>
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
        <p className="micro-note">
          系列篩選已可運作；下方為 Mock 卡面。正式資料接上後改打{' '}
          <code>GET /api/catalog</code>。
        </p>
      </div>

      <div className="collection">
        {filtered.length === 0 ? (
          <div className="empty" style={{ gridColumn: '1 / -1' }}>
            這個系列目前沒有卡面 ♡
          </div>
        ) : (
          filtered.map((card) => (
            <CatalogCard
              key={card.catalog_id}
              catalogId={card.catalog_id}
              name={card.name}
              emoji={card.emoji}
              rarity={card.rarity}
              color={card.color}
              seriesNumber={card.series_number}
              characterName={card.character_name}
              part={card.part}
            />
          ))
        )}
      </div>

      <div className="info" style={{ marginTop: 20 }}>
        📖 <b>卡面 vs. 實體卡片：</b>
        卡面圖鑑每種款式只展示一次；正式抽卡後才會在「我的卡片」中產生各自的實體卡片編號。
      </div>
    </section>
  )
}
