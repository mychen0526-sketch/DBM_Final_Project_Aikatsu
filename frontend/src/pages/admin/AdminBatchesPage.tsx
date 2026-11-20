import { useCallback, useEffect, useState } from 'react'
import type { DrawBatch } from '@yuto-aikatsu/shared'
import {
  drawBatchOrderAvailabilityLabel,
  isDrawBatchOrderOpen,
} from '@yuto-aikatsu/shared'
import { Modal } from '../../components/common/Modal'
import { Toast } from '../../components/common/Toast'
import { Mark } from '../../components/common/Mark'
import {
  createAdminDrawBatch,
  fetchAdminDrawBatches,
  updateAdminDrawBatch,
} from '../../services/api/admin-draw-batches'
import { ApiError } from '../../services/api/client'
import './admin.css'

type BatchForm = {
  id: string
  name: string
  series_number: number
  unit_draw_count: number
  unit_price: number
  open_at: string
  close_at: string
  exchange_start_at: string
  exchange_end_at: string
}

function money(value: number) {
  return `NT$ ${value.toLocaleString('zh-TW')}`
}

function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function toIsoOrNull(local: string): string | null {
  if (!local.trim()) return null
  const d = new Date(local)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

function formatRange(start: string | null, end: string | null) {
  const a = toLocalInput(start)
  const b = toLocalInput(end)
  if (!a && !b) return '未設定'
  return `${a || '—'} ～ ${b || '—'}`
}

function formatDisplay(localOrIso: string) {
  if (!localOrIso) return '—'
  return localOrIso.replace('T', ' ').slice(0, 16)
}

function batchToForm(b: DrawBatch): BatchForm {
  return {
    id: b.id,
    name: b.name,
    series_number: b.series_number,
    unit_draw_count: b.unit_draw_count,
    unit_price: b.unit_price,
    open_at: toLocalInput(b.order_open_at),
    close_at: toLocalInput(b.order_close_at),
    exchange_start_at: toLocalInput(b.exchange_open_at),
    exchange_end_at: toLocalInput(b.exchange_close_at),
  }
}

function emptyBatchForm(): BatchForm {
  return {
    id: '',
    name: '',
    series_number: 1,
    unit_draw_count: 10,
    unit_price: 300,
    open_at: '',
    close_at: '',
    exchange_start_at: '',
    exchange_end_at: '',
  }
}

export function AdminBatchesPage() {
  const [batches, setBatches] = useState<DrawBatch[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [batchModal, setBatchModal] = useState<BatchForm | null>(null)
  const [exchangeModal, setExchangeModal] = useState<BatchForm | null>(null)

  const loadBatches = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchAdminDrawBatches()
      setBatches(data.batches)
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : '無法載入批次資料'
      setToast(message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadBatches()
  }, [loadBatches])

  function openCreateBatch() {
    setBatchModal(emptyBatchForm())
  }

  function openEditBatch(id: string) {
    const b = batches.find((x) => x.id === id)
    if (b) setBatchModal(batchToForm(b))
  }

  async function saveBatch() {
    if (!batchModal || saving) return
    const name = batchModal.name.trim()
    const {
      unit_draw_count: unit,
      unit_price: price,
      series_number: series,
      open_at: start,
      close_at: end,
    } = batchModal

    if (
      !name ||
      !(unit > 0) ||
      !(price >= 0) ||
      !(series > 0) ||
      !start ||
      !end ||
      end <= start
    ) {
      setToast('請確認名稱、價格、抽數，並填寫完整開放期間')
      return
    }

    const orderOpenAt = toIsoOrNull(start)
    const orderCloseAt = toIsoOrNull(end)
    if (!orderOpenAt || !orderCloseAt) {
      setToast('開放時間格式無效')
      return
    }

    setSaving(true)
    try {
      if (!batchModal.id) {
        const created = await createAdminDrawBatch({
          name,
          series_number: series,
          unit_draw_count: unit,
          unit_price: price,
          order_open_at: orderOpenAt,
          order_close_at: orderCloseAt,
          description: name,
        })
        setBatches((prev) =>
          [...prev, created].sort((a, b) => a.id.localeCompare(b.id)),
        )
      } else {
        const updated = await updateAdminDrawBatch(batchModal.id, {
          name,
          series_number: series,
          unit_draw_count: unit,
          unit_price: price,
          order_open_at: orderOpenAt,
          order_close_at: orderCloseAt,
        })
        setBatches((prev) =>
          prev.map((b) => (b.id === updated.id ? updated : b)),
        )
      }
      setBatchModal(null)
      setToast('批次設定已儲存（可下單期間＝開放期間）')
    } catch (err) {
      setToast(err instanceof ApiError ? err.message : '儲存批次失敗')
    } finally {
      setSaving(false)
    }
  }

  function openExchange(id?: string) {
    if (id) {
      const b = batches.find((x) => x.id === id)
      if (b) setExchangeModal(batchToForm(b))
      return
    }
    const first = batches[0]
    if (!first) {
      setToast('請先建立代抽批次')
      return
    }
    setExchangeModal(batchToForm(first))
  }

  async function saveExchange() {
    if (!exchangeModal || saving) return
    const { exchange_start_at: start, exchange_end_at: end } = exchangeModal
    if (!start || !end || end <= start) {
      setToast('結束時間必須晚於開始時間')
      return
    }

    const exchangeOpenAt = toIsoOrNull(start)
    const exchangeCloseAt = toIsoOrNull(end)
    if (!exchangeOpenAt || !exchangeCloseAt) {
      setToast('交換時間格式無效')
      return
    }

    setSaving(true)
    try {
      const updated = await updateAdminDrawBatch(exchangeModal.id, {
        exchange_open_at: exchangeOpenAt,
        exchange_close_at: exchangeCloseAt,
      })
      setBatches((prev) =>
        prev.map((b) => (b.id === updated.id ? updated : b)),
      )
      setExchangeModal(null)
      setToast('交換開放期間已儲存')
    } catch (err) {
      setToast(err instanceof ApiError ? err.message : '儲存交換期間失敗')
    } finally {
      setSaving(false)
    }
  }

  const exchangeRows = batches.filter(
    (b) => b.exchange_open_at || b.exchange_close_at,
  )

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>代抽批次與交換開放時間</h2>
          <p>
            開放期間即會員可下單期間；狀態依目前時間自動判斷（尚未開始／開放中／已截止）。
          </p>
        </div>
        <button
          type="button"
          className="adm-button"
          onClick={openCreateBatch}
          disabled={loading || saving}
        >
          ＋ 新增代抽批次
        </button>
      </div>

      <div className="admin-panel">
        <h3><Mark name="d" /> 代抽批次設定</h3>
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>批次／系列</th>
                <th>每單位抽數</th>
                <th>單位價格</th>
                <th>下單狀態</th>
                <th>開放期間（可下單）</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6}>載入中…</td>
                </tr>
              ) : batches.length === 0 ? (
                <tr>
                  <td colSpan={6}>尚無批次，請新增一筆</td>
                </tr>
              ) : (
                batches.map((b) => {
                  const accepting = isDrawBatchOrderOpen(b)
                  return (
                    <tr key={b.id}>
                      <td>
                        <b>{b.name}</b>
                        <small className="small">
                          {b.id} · 第 {b.series_number} 彈
                        </small>
                      </td>
                      <td>{b.unit_draw_count} 抽</td>
                      <td>{money(b.unit_price)}</td>
                      <td>
                        <span
                          className={`adm-badge ${accepting ? 'ok' : 'fail'}`}
                        >
                          {drawBatchOrderAvailabilityLabel(b)}
                        </span>
                      </td>
                      <td>
                        {formatRange(b.order_open_at, b.order_close_at)}
                      </td>
                      <td>
                        <div className="adm-actions">
                          <button
                            type="button"
                            onClick={() => openEditBatch(b.id)}
                            disabled={saving}
                          >
                            編輯
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="admin-panel">
        <div className="admin-panel-head">
          <h3><Mark name="c" /> 交換開放期間</h3>
          <button
            type="button"
            className="adm-button alt"
            onClick={() => openExchange()}
            disabled={loading || saving}
          >
            ＋ 設定交換期間
          </button>
        </div>
        <p className="admin-subtitle">
          依資料庫設計，交換窗口存在各批次的
          <code> exchange_start_at / exchange_end_at </code>
          ，不另建表。
        </p>
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>批次</th>
                <th>開始</th>
                <th>結束</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4}>載入中…</td>
                </tr>
              ) : exchangeRows.length === 0 ? (
                <tr>
                  <td colSpan={4}>尚未設定任何交換期間</td>
                </tr>
              ) : (
                exchangeRows.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <b>{b.name}</b>
                      <small className="small">{b.id}</small>
                    </td>
                    <td>
                      {formatDisplay(toLocalInput(b.exchange_open_at))}
                    </td>
                    <td>
                      {formatDisplay(toLocalInput(b.exchange_close_at))}
                    </td>
                    <td>
                      <div className="adm-actions">
                        <button
                          type="button"
                          onClick={() => openExchange(b.id)}
                          disabled={saving}
                        >
                          修改日期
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

      <Modal open={!!batchModal} onClose={() => setBatchModal(null)}>
        {batchModal ? (
          <>
            <div className="modalhead">
              <h2>{batchModal.id ? '編輯' : '新增'}代抽批次</h2>
              <button
                type="button"
                className="close"
                onClick={() => setBatchModal(null)}
                aria-label="關閉"
              >
                ×
              </button>
            </div>
            <div className="adm-form">
              <label>
                批次名稱
                <input
                  className="adm-input"
                  style={{ maxWidth: 'none' }}
                  value={batchModal.name}
                  onChange={(e) =>
                    setBatchModal({ ...batchModal, name: e.target.value })
                  }
                />
              </label>
              <label>
                系列（第幾彈）
                <input
                  className="adm-input"
                  style={{ maxWidth: 'none' }}
                  type="number"
                  min={1}
                  value={batchModal.series_number}
                  onChange={(e) =>
                    setBatchModal({
                      ...batchModal,
                      series_number: Number(e.target.value),
                    })
                  }
                />
              </label>
              <label>
                每單位抽數
                <input
                  className="adm-input"
                  style={{ maxWidth: 'none' }}
                  type="number"
                  min={1}
                  value={batchModal.unit_draw_count}
                  onChange={(e) =>
                    setBatchModal({
                      ...batchModal,
                      unit_draw_count: Number(e.target.value),
                    })
                  }
                />
              </label>
              <label>
                單位價格 NT$
                <input
                  className="adm-input"
                  style={{ maxWidth: 'none' }}
                  type="number"
                  min={0}
                  value={batchModal.unit_price}
                  onChange={(e) =>
                    setBatchModal({
                      ...batchModal,
                      unit_price: Number(e.target.value),
                    })
                  }
                />
              </label>
              <label>
                開放開始（可下單）
                <input
                  className="adm-input"
                  style={{ maxWidth: 'none' }}
                  type="datetime-local"
                  value={batchModal.open_at}
                  onChange={(e) =>
                    setBatchModal({ ...batchModal, open_at: e.target.value })
                  }
                />
              </label>
              <label>
                開放截止（可下單）
                <input
                  className="adm-input"
                  style={{ maxWidth: 'none' }}
                  type="datetime-local"
                  value={batchModal.close_at}
                  onChange={(e) =>
                    setBatchModal({ ...batchModal, close_at: e.target.value })
                  }
                />
              </label>
              <p className="wide admin-subtitle" style={{ margin: 0 }}>
                不必另設「允許下單」：只要現在落在開放期間內，會員即可下單。
              </p>
              <div className="wide">
                <button
                  type="button"
                  className="adm-button"
                  onClick={() => void saveBatch()}
                  disabled={saving}
                >
                  {saving ? '儲存中…' : '儲存批次'}
                </button>
              </div>
            </div>
          </>
        ) : null}
      </Modal>

      <Modal open={!!exchangeModal} onClose={() => setExchangeModal(null)}>
        {exchangeModal ? (
          <>
            <div className="modalhead">
              <h2>設定交換開放期間</h2>
              <button
                type="button"
                className="close"
                onClick={() => setExchangeModal(null)}
                aria-label="關閉"
              >
                ×
              </button>
            </div>
            <div className="adm-form">
              <label className="wide">
                代抽批次
                <select
                  className="adm-input"
                  style={{ maxWidth: 'none' }}
                  value={exchangeModal.id}
                  onChange={(e) => {
                    const b = batches.find((x) => x.id === e.target.value)
                    if (b) setExchangeModal(batchToForm(b))
                  }}
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                開始時間
                <input
                  className="adm-input"
                  style={{ maxWidth: 'none' }}
                  type="datetime-local"
                  value={exchangeModal.exchange_start_at}
                  onChange={(e) =>
                    setExchangeModal({
                      ...exchangeModal,
                      exchange_start_at: e.target.value,
                    })
                  }
                />
              </label>
              <label>
                截止時間
                <input
                  className="adm-input"
                  style={{ maxWidth: 'none' }}
                  type="datetime-local"
                  value={exchangeModal.exchange_end_at}
                  onChange={(e) =>
                    setExchangeModal({
                      ...exchangeModal,
                      exchange_end_at: e.target.value,
                    })
                  }
                />
              </label>
              <div className="wide">
                <button
                  type="button"
                  className="adm-button"
                  onClick={() => void saveExchange()}
                  disabled={saving}
                >
                  {saving ? '儲存中…' : '儲存期間'}
                </button>
              </div>
            </div>
          </>
        ) : null}
      </Modal>

      <Toast message={toast} onClear={() => setToast(null)} />
    </section>
  )
}
