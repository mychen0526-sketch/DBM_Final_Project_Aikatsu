import { useState } from 'react'
import { Modal } from '../../components/common/Modal'
import { Toast } from '../../components/common/Toast'
import {
  cloneAdminBatches,
  type AdminBatchMock,
} from '../../mocks/admin'
import './admin.css'

function money(value: number) {
  return `NT$ ${value.toLocaleString('zh-TW')}`
}

function formatRange(start: string, end: string) {
  if (!start && !end) return '未設定'
  return `${start || '—'} ～ ${end || '—'}`
}

const emptyBatchForm = (): AdminBatchMock => ({
  id: '',
  name: '',
  series_number: 1,
  unit_draw_count: 10,
  unit_price: 300,
  open: false,
  open_at: '',
  close_at: '',
  exchange_start_at: '',
  exchange_end_at: '',
  detail: '管理員自訂批次',
})

export function AdminBatchesPage() {
  const [batches, setBatches] = useState(cloneAdminBatches)
  const [toast, setToast] = useState<string | null>(null)

  const [batchModal, setBatchModal] = useState<AdminBatchMock | null>(null)
  const [exchangeModal, setExchangeModal] = useState<AdminBatchMock | null>(
    null,
  )

  function toggleOpen(id: string) {
    setBatches((prev) =>
      prev.map((b) => (b.id === id ? { ...b, open: !b.open } : b)),
    )
    setToast('批次狀態已更新（示範；正式版會同步前台下單）')
  }

  function openCreateBatch() {
    setBatchModal(emptyBatchForm())
  }

  function openEditBatch(id: string) {
    const b = batches.find((x) => x.id === id)
    if (b) setBatchModal({ ...b })
  }

  function saveBatch() {
    if (!batchModal) return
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
      (start && end && end <= start)
    ) {
      setToast('請確認名稱、價格、抽數與開放日期')
      return
    }

    if (!batchModal.id) {
      const id = `B${String(100 + batches.length)}`
      setBatches((prev) => [
        ...prev,
        {
          ...batchModal,
          id,
          name,
          detail: batchModal.detail || '管理員自訂批次',
        },
      ])
    } else {
      setBatches((prev) =>
        prev.map((b) =>
          b.id === batchModal.id ? { ...batchModal, name } : b,
        ),
      )
    }
    setBatchModal(null)
    setToast('批次設定已儲存')
  }

  function openExchange(id?: string) {
    if (id) {
      const b = batches.find((x) => x.id === id)
      if (b) setExchangeModal({ ...b })
      return
    }
    const first = batches[0]
    if (!first) {
      setToast('請先建立代抽批次')
      return
    }
    setExchangeModal({ ...first })
  }

  function saveExchange() {
    if (!exchangeModal) return
    const { exchange_start_at: start, exchange_end_at: end } = exchangeModal
    if (!start || !end || end <= start) {
      setToast('結束時間必須晚於開始時間')
      return
    }
    setBatches((prev) =>
      prev.map((b) =>
        b.id === exchangeModal.id
          ? {
              ...b,
              exchange_start_at: start,
              exchange_end_at: end,
            }
          : b,
      ),
    )
    setExchangeModal(null)
    setToast('交換開放期間已儲存（欄位對應 DRAW_BATCHES）')
  }

  const exchangeRows = batches.filter(
    (b) => b.exchange_start_at || b.exchange_end_at,
  )

  return (
    <section className="page-shell">
      <div className="admin-head">
        <div>
          <h2>代抽批次與交換開放時間</h2>
          <p>設定每彈的喊單期間、價格、交換期限及目前開放狀態。</p>
        </div>
        <button type="button" className="adm-button" onClick={openCreateBatch}>
          ＋ 新增代抽批次
        </button>
      </div>

      <div className="admin-panel">
        <h3>🗓️ 代抽批次設定</h3>
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>批次／系列</th>
                <th>每單位抽數</th>
                <th>單位價格</th>
                <th>開放狀態</th>
                <th>申請期間</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => (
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
                      className={`adm-badge ${b.open ? 'ok' : 'fail'}`}
                    >
                      {b.open ? '開放中' : '已暫停'}
                    </span>
                  </td>
                  <td>{formatRange(b.open_at, b.close_at)}</td>
                  <td>
                    <div className="adm-actions">
                      <button
                        type="button"
                        onClick={() => openEditBatch(b.id)}
                      >
                        編輯
                      </button>
                      <button
                        type="button"
                        className="secondary"
                        onClick={() => toggleOpen(b.id)}
                      >
                        {b.open ? '暫停' : '開放'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="admin-panel">
        <div className="admin-panel-head">
          <h3>💌 交換開放期間</h3>
          <button
            type="button"
            className="adm-button alt"
            onClick={() => openExchange()}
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
              {exchangeRows.length === 0 ? (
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
                    <td>{b.exchange_start_at.replace('T', ' ') || '—'}</td>
                    <td>{b.exchange_end_at.replace('T', ' ') || '—'}</td>
                    <td>
                      <div className="adm-actions">
                        <button
                          type="button"
                          onClick={() => openExchange(b.id)}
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
                申請開始時間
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
                申請截止時間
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
              <label
                className="wide"
                style={{ display: 'flex', alignItems: 'center', gap: 9 }}
              >
                <input
                  type="checkbox"
                  checked={batchModal.open}
                  onChange={(e) =>
                    setBatchModal({ ...batchModal, open: e.target.checked })
                  }
                />
                允許會員下單
              </label>
              <div className="wide">
                <button type="button" className="adm-button" onClick={saveBatch}>
                  儲存批次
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
                    if (b) setExchangeModal({ ...b })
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
                  onClick={saveExchange}
                >
                  儲存期間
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
