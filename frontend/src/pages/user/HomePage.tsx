import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { DrawBatch } from '@yuto-aikatsu/shared'
import { ApiError } from '../../services/api/client'
import { fetchDrawBatches } from '../../services/api/draw-batches'
import { fetchHealth } from '../../services/api/health'
import { StatusBadge } from '../../components/common/StatusBadge'

export function HomePage() {
  const [batches, setBatches] = useState<DrawBatch[]>([])
  const [apiOk, setApiOk] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)
      try {
        const [health, batchData] = await Promise.all([
          fetchHealth(),
          fetchDrawBatches({ openOnly: true }),
        ])
        if (cancelled) return
        setApiOk(health.message)
        setBatches(batchData.batches)
      } catch (err) {
        if (cancelled) return
        if (err instanceof ApiError) {
          setError(`${err.code}: ${err.message}`)
        } else {
          setError(
            '無法連線後端。請確認已執行 npm run dev:backend（wrangler dev）。',
          )
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <section className="page-shell">
      <div
        className="hero"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 120px',
          gap: 20,
          background:
            'linear-gradient(116deg, var(--pink), var(--pink2) 65%, var(--accent-sparkle))',
          borderRadius: 25,
          padding: '27px 30px',
          color: 'white',
          boxShadow: 'var(--shadow)',
          marginBottom: 21,
        }}
      >
        <div>
          <span
            style={{
              background: '#ffffff34',
              border: '1px solid #ffffff66',
              borderRadius: 20,
              padding: '5px 12px',
              fontSize: 12,
              fontWeight: 800,
            }}
          >
            ✦ Phase 1 架構就緒
          </span>
          <h2 style={{ fontSize: 25, lineHeight: 1.4, margin: '7px 0 9px' }}>
            歡迎來到 ゆうとアイカツ
          </h2>
          <p style={{ margin: 0, fontSize: 13, lineHeight: 1.75, color: '#fff7fb' }}>
            代抽、收藏、交換與出貨將逐步接上真實 API。此首頁已證明前端可呼叫
            Workers。
          </p>
        </div>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 64,
          }}
        >
          🃏💖
        </div>
      </div>

      <div className="sectiontop">
        <div>
          <h2>API 連線狀態</h2>
          <p>來自 GET /api/health 與 GET /api/draw-batches</p>
        </div>
      </div>

      {loading ? <div className="empty">載入中…</div> : null}
      {error ? (
        <div className="info" style={{ borderColor: '#f5c2d0', color: '#a43b5c' }}>
          ❌ {error}
        </div>
      ) : null}
      {apiOk ? (
        <div className="info" style={{ marginBottom: 16 }}>
          ✅ {apiOk}
        </div>
      ) : null}

      <div className="sectiontop">
        <div>
          <h2>目前開放的代抽批次</h2>
          <p>資料由後端 Mock 提供，格式與正式 API 一致</p>
        </div>
        <Link className="btn primary" to="/order">
          去下單 →
        </Link>
      </div>

      {!loading && !error && batches.length === 0 ? (
        <div className="empty">目前沒有開放中的批次</div>
      ) : null}

      <div style={{ display: 'grid', gap: 12 }}>
        {batches.map((batch) => (
          <article
            key={batch.id}
            style={{
              background: '#fff',
              border: '1px solid var(--border)',
              borderRadius: 17,
              padding: 18,
              boxShadow: 'var(--shadow)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                gap: 12,
                alignItems: 'center',
              }}
            >
              <div>
                <strong>{batch.name}</strong>
                <div className="note" style={{ marginTop: 6 }}>
                  {batch.id} · 第 {batch.series_number} 彈 · 每{' '}
                  {batch.unit_draw_count} 抽 NT${batch.unit_price}
                </div>
              </div>
              <StatusBadge status={batch.status} label="開放中" tone="ok" />
            </div>
            {batch.description ? (
              <p className="sub" style={{ marginTop: 10 }}>
                {batch.description}
              </p>
            ) : null}
          </article>
        ))}
      </div>

      <div className="sectiontop">
        <div>
          <h2>常用入口</h2>
          <p>後續會補訂單摘要、待處理交換與出貨狀態</p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <Link className="btn soft" to="/exchange">
          交換廣場
        </Link>
        <Link className="btn soft" to="/cards">
          我的卡片
        </Link>
        <Link className="btn soft" to="/orders">
          我的訂單
        </Link>
      </div>
      <p className="note" style={{ marginTop: 12 }}>
        管理員後台入口在右上角帳號區（僅 Admin 身分可見），不放在一般功能選單。
      </p>
    </section>
  )
}
