import { useEffect, useMemo, useState } from 'react'
import type { DrawBatch } from '@yuto-aikatsu/shared'
import { isDrawBatchOrderOpen } from '@yuto-aikatsu/shared'
import { ApiError } from '../../services/api/client'
import { fetchDrawBatches } from '../../services/api/draw-batches'
import { StatusBadge } from '../../components/common/StatusBadge'
import './order.css'

function money(value: number) {
  return `NT$ ${value.toLocaleString('zh-TW')}`
}

export function OrderApplyPage() {
  const [batches, setBatches] = useState<DrawBatch[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [units, setUnits] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setError(null)
      try {
        const data = await fetchDrawBatches()
        if (cancelled) return
        setBatches(data.batches)
        const firstOpen = data.batches.find((b) => isDrawBatchOrderOpen(b))
        setSelectedId(firstOpen?.id ?? data.batches[0]?.id ?? null)
      } catch (err) {
        if (cancelled) return
        setError(
          err instanceof ApiError
            ? err.message
            : '無法取得代抽批次，請先啟動後端。',
        )
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const selected = useMemo(
    () => batches.find((b) => b.id === selectedId) ?? null,
    [batches, selectedId],
  )

  const selectedOpen = selected ? isDrawBatchOrderOpen(selected) : false
  const total = selectedOpen && selected ? selected.unit_price * units : 0

  return (
    <section className="page-shell">
      <div className="sectiontop">
        <div>
          <h2>🛍️ 日本偶像卡片代抽</h2>
          <p>
            Phase 1：先從 API 讀取批次並試算金額。完整三步驟匯款送審於後續實作。
          </p>
        </div>
        <span className="tag">API 示範</span>
      </div>

      <div className="order-steps" aria-label="下單進度">
        <div className="order-step current">
          <span className="num">1</span>
          <span>選擇抽數</span>
        </div>
        <div className="order-step">
          <span className="num">2</span>
          <span>填寫匯款資訊</span>
        </div>
        <div className="order-step">
          <span className="num">3</span>
          <span>申請完成</span>
        </div>
      </div>

      {loading ? <div className="empty">載入代抽批次中…</div> : null}
      {error ? <div className="info">❌ {error}</div> : null}

      {!loading && !error && selected ? (
        <div className="order-panel">
          <h3>① 選擇代抽批次與抽數</h3>
          <p className="subtitle">
            以下列表來自 <code>GET /api/draw-batches</code>。金額由前端依單位價格試算；正式送出時後端會重新計算。
          </p>
          <div className="order-cols">
            <div>
              <div style={{ display: 'grid', gap: 10 }}>
                {batches.map((batch) => {
                  const open = isDrawBatchOrderOpen(batch)
                  return (
                    <label
                      key={batch.id}
                      className={`order-batch ${selectedId === batch.id ? 'selected' : ''}`}
                      style={open ? undefined : { opacity: 0.56, cursor: 'not-allowed' }}
                    >
                      <input
                        type="radio"
                        name="orderbatch"
                        value={batch.id}
                        checked={selectedId === batch.id}
                        disabled={!open}
                        onChange={() => {
                          setSelectedId(batch.id)
                          setUnits(1)
                        }}
                      />
                      <span>
                        <span className="batch-title">{batch.name}</span>
                        <div className="subtitle" style={{ margin: '6px 0 0' }}>
                          {batch.description ??
                            `每 ${batch.unit_draw_count} 抽 ${money(batch.unit_price)}`}
                        </div>
                        {!open ? (
                          <div style={{ marginTop: 8 }}>
                            <StatusBadge
                              status={batch.status}
                              label="未開放"
                              tone="wait"
                            />
                          </div>
                        ) : null}
                      </span>
                    </label>
                  )
                })}
              </div>

              {selectedOpen ? (
                <>
                  <div className="sectiontop">
                    <h2 style={{ fontSize: 16 }}>選擇抽數</h2>
                  </div>
                  <div className="order-control">
                    <button
                      type="button"
                      aria-label="減少"
                      onClick={() => setUnits((u) => Math.max(1, u - 1))}
                    >
                      －
                    </button>
                    <input
                      className="field"
                      readOnly
                      value={`${selected.unit_draw_count * units} 抽`}
                      aria-label="抽數"
                    />
                    <button
                      type="button"
                      aria-label="增加"
                      onClick={() => setUnits((u) => Math.min(10, u + 1))}
                    >
                      ＋
                    </button>
                  </div>
                  <p className="order-count-label">
                    每次增減 {selected.unit_draw_count} 抽（示範上限 100 抽）
                  </p>
                </>
              ) : null}
            </div>

            <div className="order-summary">
              <div className="eyebrow">ORDER SUMMARY</div>
              <h3 style={{ margin: '10px 0' }}>本次申請明細</h3>
              <dl className="order-dl">
                <dt>代抽批次</dt>
                <dd>{selected.name}</dd>
                <dt>申請抽數</dt>
                <dd>
                  {selectedOpen
                    ? `${selected.unit_draw_count * units} 抽`
                    : '—'}
                </dd>
                <dt>計價方式</dt>
                <dd>
                  {money(selected.unit_price)} / {selected.unit_draw_count} 抽
                </dd>
              </dl>
              <hr
                style={{
                  border: 0,
                  borderTop: '1px dashed #efc5db',
                  margin: '17px 0',
                }}
              />
              <div>應付總金額（試算）</div>
              <div className="price">{money(total)}</div>
              <p className="note">
                Step 2／3 匯款與送審尚未實作；此頁僅驗證 API 資料已進入下單畫面。
              </p>
            </div>
          </div>
          <div className="order-foot">
            <span className="subtitle">送出前不會成立訂單或扣款</span>
            <button type="button" className="btn primary" disabled>
              下一步：匯款資訊 →（後續 Phase）
            </button>
          </div>
        </div>
      ) : null}
    </section>
  )
}
