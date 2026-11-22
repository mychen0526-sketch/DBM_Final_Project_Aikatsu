import { useCallback, useEffect, useState } from 'react'
import type { CardSeries, DrawBatch } from '@yuto-aikatsu/shared'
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
  updateAdminDrawBatchStatus,
} from '../../services/api/admin-draw-batches'
import { fetchCardSeries } from '../../services/api/card-series'
import { ApiError } from '../../services/api/client'
import './admin.css'

const NEW_SERIES = '__new__'

type BatchForm = {
  id: string
  name: string
  series_id: string
  new_series_name: string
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

function exchangeWindowStatus(batch: DrawBatch, now = new Date()) {
  const start = batch.exchange_open_at ? new Date(batch.exchange_open_at).getTime() : Number.NaN
  const end = batch.exchange_close_at ? new Date(batch.exchange_close_at).getTime() : Number.NaN
  const nowMs = now.getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end)) return { text: '未設定', tone: 'fail' }
  if (nowMs < start) return { text: '尚未開放', tone: 'wait' }
  if (nowMs < end) return { text: '開放中', tone: 'ok' }
  return { text: '已截止', tone: 'fail' }
}

function batchToForm(b: DrawBatch): BatchForm {
  return {
    id: b.id,
    name: b.name,
    series_id: b.series_id,
    new_series_name: '',
    unit_draw_count: b.unit_draw_count,
    unit_price: b.unit_price,
    open_at: toLocalInput(b.order_open_at),
    close_at: toLocalInput(b.order_close_at),
    exchange_start_at: toLocalInput(b.exchange_open_at),
    exchange_end_at: toLocalInput(b.exchange_close_at),
  }
}

function creatingSeriesInForm(form: BatchForm) {
  return !form.id && form.series_id === NEW_SERIES
}

function seriesChoiceLabel(series: CardSeries) {
  const name = series.description?.trim() || `第 ${series.series_number} 彈`
  const cards = series.card_count > 0 ? `${series.card_count} 種卡面` : '尚未匯入卡面'
  return `${name}（第 ${series.series_number} 彈，${cards}）`
}

function emptyBatchForm(): BatchForm {
  return {
    id: '',
    name: '',
    series_id: '',
    new_series_name: '',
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
  const [seriesList, setSeriesList] = useState<CardSeries[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [batchModal, setBatchModal] = useState<BatchForm | null>(null)
  const [exchangeModal, setExchangeModal] = useState<BatchForm | null>(null)

  const loadBatches = useCallback(async () => {
    setLoading(true)
    try {
      const [data, series] = await Promise.all([
        fetchAdminDrawBatches(),
        fetchCardSeries(),
      ])
      setBatches(data.batches)
      setSeriesList(series.series)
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
      series_id: seriesId,
      new_series_name: seriesNameInput,
      open_at: start,
      close_at: end,
      exchange_start_at: exchangeStart,
      exchange_end_at: exchangeEnd,
    } = batchModal
    const creatingSeries = !batchModal.id && seriesId === NEW_SERIES
    const seriesName = seriesNameInput.trim()
    const selectedSeries = seriesList.find((item) => item.id === seriesId)

    if (!name || !(unit > 0) || !(price >= 0) || !start || !end || end <= start) {
      setToast('請確認批次名稱、價格、抽數，並填寫完整開放期間')
      return
    }
    if (creatingSeries && !seriesName) {
      setToast('請為新系列取名')
      return
    }
    if (!creatingSeries && !selectedSeries) {
      setToast('請選擇系列，或建立新系列並為它命名')
      return
    }

    const orderOpenAt = toIsoOrNull(start)
    const orderCloseAt = toIsoOrNull(end)
    if (!orderOpenAt || !orderCloseAt) {
      setToast('開放時間格式無效')
      return
    }
    const exchangeOpenAt = toIsoOrNull(exchangeStart)
    const exchangeCloseAt = toIsoOrNull(exchangeEnd)
    if (!batchModal.id) {
      if (!exchangeStart || !exchangeEnd || exchangeEnd <= exchangeStart) {
        setToast('請填寫交換期間，而且結束要晚於開始')
        return
      }
      if (!exchangeOpenAt || !exchangeCloseAt) {
        setToast('交換時間格式無效')
        return
      }
    }

    setSaving(true)
    try {
      if (!batchModal.id) {
        const created = await createAdminDrawBatch(
          creatingSeries
            ? {
                name,
                new_series_name: seriesName,
                unit_draw_count: unit,
                unit_price: price,
                order_open_at: orderOpenAt,
                order_close_at: orderCloseAt,
                exchange_open_at: exchangeOpenAt,
                exchange_close_at: exchangeCloseAt,
              }
            : {
                name,
                series_id: selectedSeries!.id,
                series_number: selectedSeries!.series_number,
                unit_draw_count: unit,
                unit_price: price,
                order_open_at: orderOpenAt,
                order_close_at: orderCloseAt,
                exchange_open_at: exchangeOpenAt,
                exchange_close_at: exchangeCloseAt,
              },
        )
        setBatches((prev) =>
          [...prev, created].sort((a, b) => a.id.localeCompare(b.id)),
        )
        setSeriesList((prev) =>
          prev.some((item) => item.id === created.series_id)
            ? prev
            : [
                ...prev,
                {
                  id: created.series_id,
                  series_number: created.series_number,
                  is_active: true,
                  description: created.description,
                  card_count: 0,
                },
              ].sort((a, b) => a.series_number - b.series_number),
        )
      } else if (selectedSeries) {
        const updated = await updateAdminDrawBatch(batchModal.id, {
          name,
          series_id: selectedSeries.id,
          series_number: selectedSeries.series_number,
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

  async function toggleBatchCancellation() {
    if (!batchModal?.id || saving) return
    const current = batches.find((batch) => batch.id === batchModal.id)
    if (!current) return
    const restoring = current.status === 'Cancelled'
    const confirmed = window.confirm(
      restoring
        ? `確定恢復「${current.name}」？狀態會依照可下單期間回到尚未開始、開放中或已截止。`
        : `確定取消「${current.name}」？會員不能再下單或補正，這批也不能再核准或手動建單。`,
    )
    if (!confirmed) return
    setSaving(true)
    try {
      const updated = await updateAdminDrawBatchStatus(
        current.id,
        restoring ? 'Open' : 'Cancelled',
      )
      setBatches((prev) => prev.map((batch) => (batch.id === updated.id ? updated : batch)))
      setBatchModal(null)
      setToast(
        restoring
          ? `批次已恢復為${drawBatchOrderAvailabilityLabel(updated)}`
          : '批次已取消',
      )
    } catch (err) {
      setToast(err instanceof ApiError ? err.message : restoring ? '恢復批次失敗' : '取消批次失敗')
    } finally {
      setSaving(false)
    }
  }

  function openExchange(id: string) {
    const b = batches.find((x) => x.id === id)
    if (b) setExchangeModal(batchToForm(b))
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
            批次是這一輪代抽，例如「2012第一彈第一次」。系列可以選已經建立的，也可以新建一個並為它命名。開放期間就是會員可下單的時間。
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
                          {seriesChoiceLabel(
                            seriesList.find((item) => item.id === b.series_id) ?? {
                              id: b.series_id,
                              series_number: b.series_number,
                              description: b.description,
                              is_active: true,
                              card_count: 0,
                            },
                          )}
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
        <h3><Mark name="c" /> 交換開放期間</h3>
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>批次</th>
                <th>開始</th>
                <th>結束</th>
                <th>狀態</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5}>載入中…</td>
                </tr>
              ) : exchangeRows.length === 0 ? (
                <tr>
                  <td colSpan={5}>尚未設定任何交換期間</td>
                </tr>
              ) : (
                exchangeRows.map((b) => {
                  const windowStatus = exchangeWindowStatus(b)
                  return (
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
                      <span className={`adm-badge ${windowStatus.tone}`}>
                        {windowStatus.text}
                      </span>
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
                  )
                })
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
                  placeholder="例如：2012第一彈第一次"
                  value={batchModal.name}
                  onChange={(e) =>
                    setBatchModal({ ...batchModal, name: e.target.value })
                  }
                />
              </label>
              <label>
                所屬系列
                <select
                  className="adm-input"
                  style={{ maxWidth: 'none' }}
                  value={batchModal.series_id}
                  onChange={(e) =>
                    setBatchModal({
                      ...batchModal,
                      series_id: e.target.value,
                    })
                  }
                >
                  <option value="">請選擇系列</option>
                  {seriesList.map((item) => (
                    <option key={item.id} value={item.id}>
                      {seriesChoiceLabel(item)}
                    </option>
                  ))}
                  {!batchModal.id ? (
                    <option value={NEW_SERIES}>建立新系列</option>
                  ) : null}
                </select>
              </label>
              {creatingSeriesInForm(batchModal) ? (
                <label>
                  新系列名稱
                  <input
                    className="adm-input"
                    style={{ maxWidth: 'none' }}
                    placeholder="例如：アイカツ！アンコール｜2026シリーズ第1彈"
                    value={batchModal.new_series_name}
                    onChange={(e) =>
                      setBatchModal({
                        ...batchModal,
                        new_series_name: e.target.value,
                      })
                    }
                  />
                </label>
              ) : null}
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
              {!batchModal.id ? (
                <>
                  <label>
                    交換開始
                    <input
                      className="adm-input"
                      style={{ maxWidth: 'none' }}
                      type="datetime-local"
                      value={batchModal.exchange_start_at}
                      onChange={(e) =>
                        setBatchModal({
                          ...batchModal,
                          exchange_start_at: e.target.value,
                        })
                      }
                    />
                  </label>
                  <label>
                    交換截止
                    <input
                      className="adm-input"
                      style={{ maxWidth: 'none' }}
                      type="datetime-local"
                      value={batchModal.exchange_end_at}
                      onChange={(e) =>
                        setBatchModal({
                          ...batchModal,
                          exchange_end_at: e.target.value,
                        })
                      }
                    />
                  </label>
                </>
              ) : null}
              <div className="adm-form-actions">
                <button
                  type="button"
                  className="adm-button secondary"
                  onClick={() => void saveBatch()}
                  disabled={saving}
                >
                  {saving ? '儲存中…' : '儲存批次'}
                </button>
                {batchModal.id ? (
                  <button
                    type="button"
                    className="adm-button secondary batch-cancel"
                    onClick={() => void toggleBatchCancellation()}
                    disabled={saving}
                  >
                    {batches.find((batch) => batch.id === batchModal.id)?.status === 'Cancelled'
                      ? '恢復批次'
                      : '取消批次'}
                  </button>
                ) : null}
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
