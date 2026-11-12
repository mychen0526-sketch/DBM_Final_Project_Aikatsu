import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Modal } from '../../components/common/Modal'
import { Toast } from '../../components/common/Toast'
import { mockCatalog, type CatalogCardMock } from '../../mocks/catalog'
import {
  cloneAdminBatches,
  cloneAdminDrawResults,
  cloneAdminOrders,
  type AdminDrawItemMock,
  type AdminDrawResultMock,
  type AdminOrderMock,
} from '../../mocks/admin'
import './admin.css'

const CSV_EXAMPLE = `order_id,catalog_id,quantity
O001,C001,2
O001,C002,3`

function pickDefaultOrderId(preset: string) {
  const list = cloneAdminOrders()
  if (preset && list.some((o) => o.id === preset)) return preset
  return (
    list.find((o) => o.drawn_count < o.draw_count)?.id ?? list[0]?.id ?? ''
  )
}

function qtyMapTotal(qty: Record<string, number>) {
  return Object.values(qty).reduce((sum, n) => sum + n, 0)
}

function selectedItems(qty: Record<string, number>): AdminDrawItemMock[] {
  return Object.entries(qty)
    .filter(([, n]) => n > 0)
    .map(([catalog_id, quantity]) => ({ catalog_id, quantity }))
}

export function AdminDrawResultsPage() {
  const [searchParams] = useSearchParams()
  const presetOrder = searchParams.get('order') ?? ''

  const [orders, setOrders] = useState(cloneAdminOrders)
  const [batches] = useState(cloneAdminBatches)
  const [draws, setDraws] = useState(cloneAdminDrawResults)
  const [toast, setToast] = useState<string | null>(null)
  const [photoId, setPhotoId] = useState<string | null>(null)

  const [orderId, setOrderId] = useState(() => pickDefaultOrderId(presetOrder))
  const [drawnAt, setDrawnAt] = useState('2026-10-15')
  const [csvText, setCsvText] = useState('')

  const [pickerOpen, setPickerOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [qtyByCatalog, setQtyByCatalog] = useState<Record<string, number>>({})

  useEffect(() => {
    if (presetOrder) setOrderId(presetOrder)
  }, [presetOrder])

  const selectedOrder = useMemo(
    () => orders.find((o) => o.id === orderId) ?? null,
    [orders, orderId],
  )

  const selectedBatch = useMemo(() => {
    if (!selectedOrder) return null
    return batches.find((b) => b.id === selectedOrder.batch_id) ?? null
  }, [batches, selectedOrder])

  const batchCatalog = useMemo(() => {
    if (!selectedBatch) return [] as CatalogCardMock[]
    return mockCatalog.filter(
      (c) => c.series_number === selectedBatch.series_number,
    )
  }, [selectedBatch])

  const remainingDraws = selectedOrder
    ? selectedOrder.draw_count - selectedOrder.drawn_count
    : 0

  const pickedTotal = qtyMapTotal(qtyByCatalog)
  const pickedItems = useMemo(
    () => selectedItems(qtyByCatalog),
    [qtyByCatalog],
  )

  function catalogName(id: string) {
    return mockCatalog.find((c) => c.catalog_id === id)?.name ?? id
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

  function commitDrawEntry(order: AdminOrderMock, items: AdminDrawItemMock[]) {
    const total = items.reduce((s, x) => s + x.quantity, 0)
    const nextDrawn = order.drawn_count + total
    setOrders((prev) =>
      prev.map((x) =>
        x.id === order.id
          ? {
              ...x,
              drawn_count: nextDrawn,
              status: nextDrawn === x.draw_count ? 'Completed' : 'Drawing',
            }
          : x,
      ),
    )

    const result: AdminDrawResultMock = {
      id: `DR${String(100 + draws.length)}`,
      order_id: order.id,
      drawn_at: drawnAt,
      items,
      published: false,
    }
    setDraws((prev) => [result, ...prev])
    closePicker()
    setToast(`已登錄 ${total} 張抽卡結果（模擬）`)
  }

  function confirmAndSave() {
    if (!selectedOrder || pickedItems.length === 0) return
    commitDrawEntry(selectedOrder, pickedItems)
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
    const raw = csvText.trim()
    let rows = raw
      .split(/\r?\n/)
      .map((line) => line.split(',').map((cell) => cell.trim()))
      .filter((cols) => cols.length === 3 && cols[0] && cols[1] && cols[2])

    if (rows[0]?.[0]?.toLowerCase() === 'order_id') rows = rows.slice(1)
    if (!rows.length) {
      setToast('請輸入正確的三欄 CSV')
      return
    }

    const updates: Record<string, number> = {}
    const parsed: { oid: string; cid: string; n: number }[] = []

    for (const [oid, cid, q] of rows) {
      const o = orders.find((x) => x.id === oid)
      const c = mockCatalog.find((x) => x.catalog_id === cid)
      const n = Number(q)
      if (!o || !c || !Number.isInteger(n) || n <= 0) {
        setToast(`無效的訂單、卡面或數量：${oid} ${cid}`)
        return
      }
      updates[oid] = (updates[oid] || 0) + n
      if (o.drawn_count + updates[oid] > o.draw_count) {
        setToast(`匯入超過訂單抽數：${oid}`)
        return
      }
      parsed.push({ oid, cid, n })
    }

    const totalCards = parsed.reduce((s, x) => s + x.n, 0)
    if (
      !window.confirm(
        `將新增 ${parsed.length} 筆卡面明細，共 ${totalCards} 張卡片的示範抽卡紀錄，確定？`,
      )
    ) {
      return
    }

    setOrders((prev) =>
      prev.map((o) => {
        const add = updates[o.id]
        if (!add) return o
        const nextDrawn = o.drawn_count + add
        return {
          ...o,
          drawn_count: nextDrawn,
          status: nextDrawn === o.draw_count ? 'Completed' : 'Drawing',
        }
      }),
    )

    const grouped = new Map<string, { catalog_id: string; quantity: number }[]>()
    for (const row of parsed) {
      const list = grouped.get(row.oid) ?? []
      list.push({ catalog_id: row.cid, quantity: row.n })
      grouped.set(row.oid, list)
    }

    const newDraws: AdminDrawResultMock[] = []
    let i = 0
    for (const [oid, items] of grouped) {
      newDraws.push({
        id: `DR${String(100 + draws.length + i)}`,
        order_id: oid,
        drawn_at: '2026-10-15',
        items,
        published: false,
      })
      i += 1
    }
    setDraws((prev) => [...newDraws, ...prev])
    setToast('CSV 已匯入示範結果')
  }

  function publishDraw(id: string) {
    setDraws((prev) =>
      prev.map((d) => (d.id === id ? { ...d, published: true } : d)),
    )
    setToast('已發布抽卡結果（示範）')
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
                disabled={!selectedOrder || remainingDraws <= 0}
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
              {draws.length === 0 ? (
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
                          disabled={d.published}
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
                        {card.emoji}
                      </span>
                      <div>
                        <strong>{card.name}</strong>
                        <small>
                          {card.catalog_id} · {card.rarity} · {card.part}
                        </small>
                      </div>
                    </div>
                    <div className="draw-qty-controls">
                      <button
                        type="button"
                        className="draw-qty-btn"
                        aria-label={`減少 ${card.name}`}
                        disabled={qty <= 0}
                        onClick={() => changeQty(card.catalog_id, -1)}
                      >
                        −
                      </button>
                      <span className="draw-qty-value">{qty}</span>
                      <button
                        type="button"
                        className="draw-qty-btn"
                        aria-label={`增加 ${card.name}`}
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
              onClick={confirmAndSave}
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
