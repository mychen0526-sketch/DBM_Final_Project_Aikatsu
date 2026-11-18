import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import type { AdminDrawResult, AdminOrder, CatalogCard, DrawBatch } from '@yuto-aikatsu/shared'
import { Modal } from '../../components/common/Modal'
import { Toast } from '../../components/common/Toast'
import { fetchAdminDrawBatches } from '../../services/api/admin-draw-batches'
import { fetchCatalog } from '../../services/api/catalog'
import {
  getAdminDrawResults,
  getAdminOrders,
  publishAdminDrawResult,
  recordAdminDrawResult,
} from '../../services/api/admin-orders'
import './admin.css'

const CSV_EXAMPLE = `order_id,catalog_id,quantity
O001,C001,2
O001,C002,3`

function qtyMapTotal(qty: Record<string, number>) {
  return Object.values(qty).reduce((sum, n) => sum + n, 0)
}

function selectedItems(qty: Record<string, number>) {
  return Object.entries(qty)
    .filter(([, n]) => n > 0)
    .map(([catalog_id, quantity]) => ({ catalog_id, quantity }))
}

export function AdminDrawResultsPage() {
  const [searchParams] = useSearchParams()
  const presetOrder = searchParams.get('order') ?? ''

  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [batches, setBatches] = useState<DrawBatch[]>([])
  const [catalog, setCatalog] = useState<CatalogCard[]>([])
  const [draws, setDraws] = useState<AdminDrawResult[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [photoId, setPhotoId] = useState<string | null>(null)

  const [orderId, setOrderId] = useState(presetOrder)
  const [drawnAt, setDrawnAt] = useState(() => new Date().toISOString().slice(0, 10))
  const [csvText, setCsvText] = useState('')

  const [pickerOpen, setPickerOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [qtyByCatalog, setQtyByCatalog] = useState<Record<string, number>>({})

  useEffect(() => {
    if (presetOrder) setOrderId(presetOrder)
  }, [presetOrder])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [orderData, batchData, catalogData, resultData] = await Promise.all([
        getAdminOrders(),
        fetchAdminDrawBatches(),
        fetchCatalog(),
        getAdminDrawResults(),
      ])
      setOrders(orderData.orders)
      setBatches(batchData.batches)
      setCatalog(catalogData.cards)
      setDraws(resultData.results)
      setOrderId((current) => current || orderData.orders.find((order) => order.drawn_count < order.draw_count)?.id || '')
    } catch (err) {
      setToast(err instanceof Error ? err.message : '無法載入抽卡資料')
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => { void loadData() }, [loadData])

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === orderId) ?? null,
    [orders, orderId],
  )

  const selectedBatch = useMemo(() => {
    if (!selectedOrder) return null
    return batches.find((b) => b.id === selectedOrder.batch_id) ?? null
  }, [batches, selectedOrder])

  const batchCatalog = useMemo(() => {
    if (!selectedBatch) return []
    return catalog.filter((card) => card.series_number === selectedBatch.series_number)
  }, [catalog, selectedBatch])

  const remainingDraws = selectedOrder
    ? selectedOrder.draw_count - selectedOrder.drawn_count
    : 0

  const pickedTotal = qtyMapTotal(qtyByCatalog)
  const pickedItems = useMemo(
    () => selectedItems(qtyByCatalog),
    [qtyByCatalog],
  )

  function catalogName(id: string) {
    const card = catalog.find((item) => item.catalog_id === id)
    return card ? `${card.character_name}・${card.outfit_name}` : id
  }

  function openPicker() {
    const o = selectedOrder
    if (!o) {
      setToast('請先選擇訂單')
      return
    }
    if (o.drawn_count >= o.draw_count) {
      setToast('此訂單抽數已登錄完畢')
      return
    }
    if (!selectedBatch) {
      setToast('找不到訂單對應批次')
      return
    }
    if (batchCatalog.length === 0) {
      setToast('此批次尚無對應卡面')
      return
    }
    setQtyByCatalog({})
    setConfirmOpen(false)
    setPickerOpen(true)
  }

  function closePicker() {
    setPickerOpen(false)
    setConfirmOpen(false)
    setQtyByCatalog({})
  }

  function changeQty(catalogId: string, delta: number) {
    const current = qtyByCatalog[catalogId] ?? 0
    const next = current + delta
    if (next < 0) return
    const others = pickedTotal - current
    if (others + next > remainingDraws) {
      setToast(`不可超過剩餘可登錄抽數（${remainingDraws}）`)
      return
    }
    if (next === 0) {
      setQtyByCatalog((prev) => {
        const rest = { ...prev }
        delete rest[catalogId]
        return rest
      })
      return
    }
    setQtyByCatalog((prev) => ({ ...prev, [catalogId]: next }))
  }

  function requestConfirm() {
    if (pickedTotal <= 0) {
      setToast('請至少用 ＋ 選一張卡面')
      return
    }
    if (pickedTotal > remainingDraws) {
      setToast(`總數超過剩餘可登錄抽數（${remainingDraws}）`)
      return
    }
    setConfirmOpen(true)
  }

  async function confirmAndSave() {
    if (!selectedOrder || pickedItems.length === 0) return
    setSaving(true)
    try {
      const result = await recordAdminDrawResult(selectedOrder.id, {
        drawn_at: new Date(`${drawnAt}T12:00:00`).toISOString(),
        items: pickedItems,
      })
      closePicker()
      await loadData()
      setToast(`已登錄 ${result.card_instance_ids.length} 張實體卡，發布後可建立出貨單`)
    } catch (err) {
      setToast(err instanceof Error ? err.message : '登錄抽卡結果失敗')
    } finally {
      setSaving(false)
    }
  }

  function fillCsvExample() {
    setCsvText(CSV_EXAMPLE)
  }

  function readCsvFile(file: File | undefined) {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      setCsvText(String(reader.result ?? ''))
    }
    reader.readAsText(file)
  }

  function importDrawCsv() {
    setToast('CSV 匯入尚未接上資料庫，請使用手動登錄以確保訂單抽數交易正確')
  }

  async function publishDraw(id: string) {
    setSaving(true)
    try {
      await publishAdminDrawResult(id)
      await loadData()
      setToast('抽卡結果已發布，卡片可供出貨')
    } catch (err) {
      setToast(err instanceof Error ? err.message : '發布抽卡結果失敗')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>抽卡結果登錄與匯入</h2>
          <p>依訂單批次選卡面數量，也可模擬以 CSV 批次匯入抽卡結果。</p>
        </div>
      </div>

      <div className="admin-grid">
        <div className="admin-panel">
          <h3>✍️ 手動登錄抽卡結果</h3>
          <p className="admin-subtitle">
            選擇訂單後按「新增抽卡結果」，會列出該批次全部卡面，可用 ＋／－
            調整張數。
          </p>
          <div className="adm-form">
            <label className="wide">
              選擇訂單
              <select
                className="adm-input"
                style={{ maxWidth: 'none' }}
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
              >
                {orders.map((o) => (
                  <option
                    key={o.id}
                    value={o.id}
                    disabled={o.drawn_count >= o.draw_count}
                  >
                    {o.id} · {o.member_nickname}（{o.drawn_count}/
                    {o.draw_count} 抽）
                  </option>
                ))}
              </select>
            </label>
            <label>
              實際抽卡日期
              <input
                className="adm-input"
                style={{ maxWidth: 'none' }}
                type="date"
                value={drawnAt}
                onChange={(e) => setDrawnAt(e.target.value)}
              />
            </label>
            <div className="wide draw-entry-summary">
              {selectedOrder && selectedBatch ? (
                <span>
                  批次：{selectedBatch.name} · 剩餘可登錄{' '}
                  <b>{remainingDraws}</b> 抽 · 卡面 {batchCatalog.length} 款
                </span>
              ) : (
                <span>請選擇尚未抽完的訂單</span>
              )}
            </div>
            <div className="wide">
              <button
                type="button"
                className="adm-button"
                onClick={openPicker}
                disabled={!selectedOrder || remainingDraws <= 0 || saving}
              >
                新增抽卡結果
              </button>
            </div>
          </div>
        </div>

        <div className="admin-panel">
          <h3>📄 CSV 批次匯入</h3>
          <div className="upload-area">
            <p>
              <b>示範匯入格式</b>
            </p>
            <pre className="csv-sample">{CSV_EXAMPLE}</pre>
            <textarea
              className="adm-input"
              style={{ maxWidth: 'none', minHeight: 110 }}
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="貼上 CSV 內容，或選擇 .csv 檔案"
            />
            <div className="adm-filters" style={{ marginTop: 10 }}>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => readCsvFile(e.target.files?.[0])}
              />
              <button
                type="button"
                className="adm-button alt"
                onClick={fillCsvExample}
              >
                填入範例
              </button>
            </div>
            <button
              type="button"
              className="adm-button"
              style={{ marginTop: 10 }}
              onClick={importDrawCsv}
            >
              預覽並匯入示範資料
            </button>
          </div>
          <p className="micro-note">
            正式版需後端驗證卡面屬於訂單系列、抽數未超額、避免重複匯入。
          </p>
        </div>
      </div>

      <div className="admin-panel">
        <h3>📸 最近抽卡結果</h3>
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>結果編號</th>
                <th>訂單</th>
                <th>抽卡日期</th>
                <th>卡面／數量</th>
                <th>發布</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}>載入抽卡結果中…</td></tr>
              ) : draws.length === 0 ? (
                <tr>
                  <td colSpan={6}>尚無抽卡結果</td>
                </tr>
              ) : (
                draws.map((d) => (
                  <tr key={d.id}>
                    <td>{d.id}</td>
                    <td>{d.order_id}</td>
                    <td>{d.drawn_at}</td>
                    <td>
                      {d.items
                        .map((x) => `${x.catalog_id} × ${x.quantity}`)
                        .join('、')}
                    </td>
                    <td>
                      <span
                        className={`adm-badge ${d.published ? 'ok' : 'wait'}`}
                      >
                        {d.published ? '已發布' : '待發布'}
                      </span>
                    </td>
                    <td>
                      <div className="adm-actions">
                        <button
                          type="button"
                          disabled={d.published || saving}
                          onClick={() => publishDraw(d.id)}
                        >
                          {d.published ? '已發布' : '發布結果'}
                        </button>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => setPhotoId(d.id)}
                        >
                          照片
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={pickerOpen && !confirmOpen} onClose={closePicker}>
        {selectedOrder && selectedBatch ? (
          <>
            <div className="modalhead">
              <h2>選擇抽卡卡面</h2>
              <button
                type="button"
                className="close"
                onClick={closePicker}
                aria-label="關閉"
              >
                ×
              </button>
            </div>
            <p className="admin-subtitle">
              {selectedOrder.id} · {selectedOrder.member_nickname} ·{' '}
              {selectedBatch.name}
              <br />
              剩餘可登錄 <b>{remainingDraws}</b> 抽 · 已選{' '}
              <b>{pickedTotal}</b> 張
            </p>
            <div className="draw-picker-list">
              {batchCatalog.map((card) => {
                const qty = qtyByCatalog[card.catalog_id] ?? 0
                return (
                  <div key={card.catalog_id} className="draw-picker-row">
                    <div className="draw-picker-card">
                      <span className="draw-picker-emoji" aria-hidden>
                        {card.rarity}
                      </span>
                      <div>
                        <strong>{card.character_name}・{card.outfit_name}</strong>
                        <small>
                          {card.catalog_id} · {card.rarity} · {card.part}
                        </small>
                      </div>
                    </div>
                    <div className="draw-qty-controls">
                      <button
                        type="button"
                        className="draw-qty-btn"
                        aria-label={`減少 ${card.character_name} ${card.outfit_name}`}
                        disabled={qty <= 0}
                        onClick={() => changeQty(card.catalog_id, -1)}
                      >
                        −
                      </button>
                      <span className="draw-qty-value">{qty}</span>
                      <button
                        type="button"
                        className="draw-qty-btn"
                        aria-label={`增加 ${card.character_name} ${card.outfit_name}`}
                        disabled={pickedTotal >= remainingDraws}
                        onClick={() => changeQty(card.catalog_id, 1)}
                      >
                        ＋
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="draw-picker-actions">
              <button
                type="button"
                className="adm-button alt"
                onClick={closePicker}
              >
                取消
              </button>
              <button
                type="button"
                className="adm-button"
                onClick={requestConfirm}
                disabled={pickedTotal <= 0}
              >
                新增（已選 {pickedTotal}）
              </button>
            </div>
          </>
        ) : null}
      </Modal>

      <Modal
        open={pickerOpen && confirmOpen}
        onClose={() => setConfirmOpen(false)}
      >
        <>
          <div className="modalhead">
            <h2>確認新增抽卡結果</h2>
            <button
              type="button"
              className="close"
              onClick={() => setConfirmOpen(false)}
              aria-label="關閉"
            >
              ×
            </button>
          </div>
          <p className="admin-subtitle">
            請再確認本次要登錄的卡面與總數。確定後會寫入示範抽卡結果。
          </p>
          <div className="draw-confirm-box">
            <div className="draw-confirm-meta">
              <span>
                訂單 <b>{selectedOrder?.id}</b>
              </span>
              <span>
                日期 <b>{drawnAt}</b>
              </span>
              <span>
                總數 <b>{pickedTotal}</b> 張
              </span>
            </div>
            <ul className="draw-confirm-list">
              {pickedItems.map((item) => (
                <li key={item.catalog_id}>
                  <span>
                    {catalogName(item.catalog_id)}
                    <small> · {item.catalog_id}</small>
                  </span>
                  <b>× {item.quantity}</b>
                </li>
              ))}
            </ul>
          </div>
          <div className="draw-picker-actions">
            <button
              type="button"
              className="adm-button alt"
              onClick={() => setConfirmOpen(false)}
            >
              返回修改
            </button>
            <button
              type="button"
              className="adm-button"
              disabled={saving}
              onClick={() => void confirmAndSave()}
            >
              確定新增
            </button>
          </div>
        </>
      </Modal>

      <Modal open={!!photoId} onClose={() => setPhotoId(null)}>
        {photoId ? (
          <>
            <div className="modalhead">
              <h2>📸 抽卡結果照片 · {photoId}</h2>
              <button
                type="button"
                className="close"
                onClick={() => setPhotoId(null)}
                aria-label="關閉"
              >
                ×
              </button>
            </div>
            <p className="admin-subtitle">
              可將一筆抽卡結果連結多張照片（DRAW_RESULT_PHOTOS）。本次僅示範選取檔案，不會上傳到伺服器。
            </p>
            <input className="adm-input" type="file" accept="image/*" multiple />
            <p className="micro-note">
              實際實作時照片存雲端，資料庫只儲存檔案網址。
            </p>
          </>
        ) : null}
      </Modal>

      <Toast message={toast} onClear={() => setToast(null)} />
    </section>
  )
}
