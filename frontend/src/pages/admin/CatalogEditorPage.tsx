import { useEffect, useMemo, useState } from 'react'
import type { CardAttribute, CardSeries, CatalogCard } from '@yuto-aikatsu/shared'
import { fetchCatalog } from '../../services/api/catalog'
import { fetchCardSeries } from '../../services/api/card-series'
import { updateCatalogCard } from '../../services/api/admin-catalog'
import { ApiError } from '../../services/api/client'
import { ATTRIBUTE_META, CORE_ATTRIBUTES } from '../../styles/siteTheme'
import { Mark } from '../../components/common/Mark'
import './admin.css'
import './catalog-editor.css'

const PARTS = ['上衣', '裙子', '褲子', '鞋子', '飾品', '連身裝', '全套']
const RARITIES = ['PR', 'R', 'N', 'ER', 'CP']

type Draft = {
  series_number: number
  character_name: string
  rarity: string
  outfit_name: string
  part: string
  attribute: CardAttribute | ''
  brand: string
}

function toDraft(card: CatalogCard): Draft {
  return {
    series_number: card.series_number,
    character_name: card.character_name,
    rarity: card.rarity,
    outfit_name: card.outfit_name,
    part: card.part,
    attribute: card.attribute ?? '',
    brand: card.brand,
  }
}

function sameDraft(card: CatalogCard, draft: Draft) {
  const current = toDraft(card)
  return (Object.keys(current) as (keyof Draft)[]).every((key) => current[key] === draft[key])
}

export function CatalogEditorPage() {
  const [cards, setCards] = useState<CatalogCard[]>([])
  const [series, setSeries] = useState<CardSeries[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [seriesFilter, setSeriesFilter] = useState<number | 'all'>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError(null)
    Promise.all([
      fetchCatalog(controller.signal),
      fetchCardSeries(controller.signal),
    ])
      .then(([catalog, seriesData]) => {
        if (controller.signal.aborted) return
        setCards(catalog.cards)
        setSeries(seriesData.series)
        const first = catalog.cards[0]
        if (first) {
          setSelectedId(first.catalog_id)
          setDraft(toDraft(first))
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setError(err instanceof ApiError ? err.message : '無法載入卡面')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [])

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    return cards.filter((card) => {
      if (seriesFilter !== 'all' && card.series_number !== seriesFilter) return false
      if (!keyword) return true
      return [
        card.card_code,
        card.catalog_id,
        card.character_name,
        card.outfit_name,
        card.part,
        card.brand,
        card.rarity,
      ].some((value) => value?.toLowerCase().includes(keyword))
    })
  }, [cards, query, seriesFilter])

  const selected = cards.find((card) => card.catalog_id === selectedId) ?? null
  const dirty = selected && draft ? !sameDraft(selected, draft) : false
  const selectedIndex = filtered.findIndex((card) => card.catalog_id === selectedId)

  function choose(card: CatalogCard) {
    if (dirty && !window.confirm('這張卡的修改還沒儲存，要捨棄嗎？')) return
    setSelectedId(card.catalog_id)
    setDraft(toDraft(card))
    setNotice(null)
  }

  function move(step: number) {
    const next = filtered[selectedIndex + step]
    if (next) choose(next)
  }

  async function save() {
    if (!selected || !draft || saving) return
    setSaving(true)
    setNotice(null)
    try {
      const result = await updateCatalogCard(selected.catalog_id, {
        ...draft,
        attribute: draft.attribute || null,
      })
      setCards((current) => current.map((card) => (
        card.catalog_id === result.card.catalog_id ? result.card : card
      )))
      setDraft(toDraft(result.card))
      setNotice('已儲存')
    } catch (err) {
      setNotice(err instanceof ApiError ? err.message : '儲存失敗')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section>
      <div className="admin-head">
        <div>
          <h2>卡面校正</h2>
          <p>臨時工具。修正會直接寫入資料庫，不會改官方卡號與圖片。</p>
        </div>
      </div>

      {loading ? <div className="empty" role="status">載入卡面中…</div> : error ? (
        <div className="info" role="alert">{error}</div>
      ) : (
        <>
          <div className="adm-filters">
            <select
              className="adm-input"
              aria-label="彈數"
              value={seriesFilter}
              onChange={(event) => {
                setSeriesFilter(event.target.value === 'all' ? 'all' : Number(event.target.value))
              }}
            >
              <option value="all">全部彈數</option>
              {series.map((item) => (
                <option key={item.id} value={item.series_number}>
                  {item.description?.trim() || `第 ${item.series_number} 彈`}
                </option>
              ))}
            </select>
            <input
              className="adm-input"
              value={query}
              placeholder="搜尋卡號、角色、服裝、品牌"
              aria-label="搜尋卡面"
              onChange={(event) => setQuery(event.target.value)}
            />
            <span className="micro-note">{filtered.length} / {cards.length} 張</span>
          </div>

          <div className="catalog-editor">
            <ul className="catalog-editor-list">
              {filtered.map((card) => (
                <li key={card.catalog_id}>
                  <button
                    type="button"
                    className={`catalog-editor-item${card.catalog_id === selectedId ? ' selected' : ''}`}
                    onClick={() => choose(card)}
                  >
                    {card.image_url ? (
                      <img src={card.image_url} alt="" />
                    ) : <span className="catalog-editor-thumb" aria-hidden><Mark name="a" /></span>}
                    <span>
                      <strong>{card.character_name}・{card.outfit_name}</strong>
                      <small>{card.card_code ?? '官方卡號尚未設定'} · {card.part} · {card.brand}</small>
                    </span>
                  </button>
                </li>
              ))}
            </ul>

            {selected && draft ? (
              <form
                className="admin-panel catalog-editor-form"
                onSubmit={(event) => {
                  event.preventDefault()
                  void save()
                }}
              >
                {selected.image_url ? (
                  <img className="catalog-editor-preview" src={selected.image_url} alt={selected.outfit_name} />
                ) : <div className="catalog-editor-preview" />}
                <div>
                  <p className="micro-note">
                    官方卡號 {selected.card_code ?? '尚未設定'}
                  </p>
                  <div className="catalog-editor-fields">
                    <label>
                      彈數
                      <select
                        className="adm-input"
                        value={draft.series_number}
                        onChange={(event) => setDraft({ ...draft, series_number: Number(event.target.value) })}
                      >
                        {series.map((item) => (
                          <option key={item.id} value={item.series_number}>
                            {item.series_number} · {item.description?.trim() || `第 ${item.series_number} 彈`}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      稀有度
                      <input
                        className="adm-input"
                        list="catalog-rarities"
                        value={draft.rarity}
                        maxLength={5}
                        onChange={(event) => setDraft({ ...draft, rarity: event.target.value })}
                      />
                    </label>
                    <label>
                      角色
                      <input
                        className="adm-input"
                        value={draft.character_name}
                        maxLength={100}
                        onChange={(event) => setDraft({ ...draft, character_name: event.target.value })}
                      />
                    </label>
                    <label>
                      服裝
                      <input
                        className="adm-input"
                        value={draft.outfit_name}
                        maxLength={100}
                        onChange={(event) => setDraft({ ...draft, outfit_name: event.target.value })}
                      />
                    </label>
                    <label>
                      部位
                      <input
                        className="adm-input"
                        list="catalog-parts"
                        value={draft.part}
                        maxLength={50}
                        onChange={(event) => setDraft({ ...draft, part: event.target.value })}
                      />
                    </label>
                    <label>
                      屬性
                      <select
                        className="adm-input"
                        value={draft.attribute}
                        onChange={(event) => setDraft({
                          ...draft,
                          attribute: event.target.value as Draft['attribute'],
                        })}
                      >
                        <option value="">未設定</option>
                        {CORE_ATTRIBUTES.map((attribute) => (
                          <option key={attribute} value={attribute}>
                            {ATTRIBUTE_META[attribute].label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      品牌
                      <input
                        className="adm-input"
                        value={draft.brand}
                        maxLength={50}
                        onChange={(event) => setDraft({ ...draft, brand: event.target.value })}
                      />
                    </label>
                  </div>
                  <datalist id="catalog-parts">
                    {PARTS.map((part) => <option key={part} value={part} />)}
                  </datalist>
                  <datalist id="catalog-rarities">
                    {RARITIES.map((rarity) => <option key={rarity} value={rarity} />)}
                  </datalist>
                  <div className="catalog-editor-actions">
                    <button className="adm-button" type="submit" disabled={!dirty || saving}>
                      {saving ? '儲存中…' : '儲存這張'}
                    </button>
                    <button className="adm-button alt" type="button" disabled={selectedIndex <= 0} onClick={() => move(-1)}>
                      上一張
                    </button>
                    <button
                      className="adm-button alt"
                      type="button"
                      disabled={selectedIndex < 0 || selectedIndex >= filtered.length - 1}
                      onClick={() => move(1)}
                    >
                      下一張
                    </button>
                  </div>
                  {notice ? <p className="micro-note" role="status">{notice}</p> : null}
                </div>
              </form>
            ) : (
              <div className="empty">沒有符合的卡面</div>
            )}
          </div>
        </>
      )}
    </section>
  )
}
