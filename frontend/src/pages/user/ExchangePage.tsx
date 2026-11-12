import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Modal } from '../../components/common/Modal'
import { Toast } from '../../components/common/Toast'
import { mockCatalog } from '../../mocks/catalog'
import { mockMyCards } from '../../mocks/cards'
import {
  mockExchangePosts,
  type ExchangePostMock,
} from '../../mocks/exchange-posts'
import './exchange.css'

type SeriesFilter = 'all' | '1' | '2'

export function ExchangePage() {
  const navigate = useNavigate()
  const [posts, setPosts] = useState<ExchangePostMock[]>(mockExchangePosts)
  const [query, setQuery] = useState('')
  const [series, setSeries] = useState<SeriesFilter>('all')
  const [toast, setToast] = useState<string | null>(null)

  const [createOpen, setCreateOpen] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newSeries, setNewSeries] = useState('1')
  const [newOfferCatalog, setNewOfferCatalog] = useState(
    () => mockMyCards.find((c) => c.exchange_status === 'Available')?.catalog_id ?? '',
  )
  const [newWantCatalog, setNewWantCatalog] = useState(
    () => mockCatalog[0]?.catalog_id ?? '',
  )

  const [exchangePost, setExchangePost] = useState<ExchangePostMock | null>(
    null,
  )
  const [exchangeStep, setExchangeStep] = useState<1 | 2>(1)
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([])

  const availableCards = useMemo(
    () => mockMyCards.filter((c) => c.exchange_status === 'Available'),
    [],
  )

  const availableCount = availableCards.length
  const pendingRequestCount = 2

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return posts.filter((p) => {
      const seriesOk =
        series === 'all' || String(p.series_number) === series
      if (!seriesOk) return false
      if (!q) return true
      const hay = [
        p.member_nickname,
        p.title,
        ...p.offer.map((x) => x.label),
        ...p.want.map((x) => x.label),
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [posts, query, series])

  function openCreate() {
    setNewTitle('')
    setNewSeries('1')
    setCreateOpen(true)
  }

  function submitCreate() {
    const title = newTitle.trim()
    if (!title) {
      setToast('請輸入貼文標題')
      return
    }
    const offerCard =
      availableCards.find((c) => c.catalog_id === newOfferCatalog) ??
      availableCards[0]
    const wantCard =
      mockCatalog.find((c) => c.catalog_id === newWantCatalog) ??
      mockCatalog[0]
    if (!offerCard || !wantCard) {
      setToast('請選擇可提供與想要的卡面')
      return
    }
    const post: ExchangePostMock = {
      id: Date.now(),
      member_nickname: '小櫻（我）',
      avatar: '🌸',
      title,
      series_number: Number(newSeries),
      offer: [
        {
          emoji: offerCard.emoji,
          label: `${offerCard.name} ×1`,
          catalog_id: offerCard.catalog_id,
          quantity: 1,
        },
      ],
      want: [
        {
          emoji: wantCard.emoji,
          label: `${wantCard.name} ×1`,
          catalog_id: wantCard.catalog_id,
          quantity: 1,
        },
      ],
      relative_time: '剛剛',
    }
    setPosts((prev) => [post, ...prev])
    setCreateOpen(false)
    setToast('示範貼文已發布！不會鎖定卡片。')
  }

  function openExchange(post: ExchangePostMock) {
    setExchangePost(post)
    setExchangeStep(1)
    setSelectedCardIds([])
  }

  function toggleCard(id: string) {
    setSelectedCardIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    )
  }

  function goExchangeConfirm() {
    if (!selectedCardIds.length) {
      setToast('請至少勾選一張可交換卡片')
      return
    }
    setExchangeStep(2)
  }

  function sendExchange() {
    setExchangePost(null)
    setToast('示範申請已建立！卡片已鎖定，請到交換申請查看。')
    window.setTimeout(() => navigate('/exchange/requests'), 500)
  }

  return (
    <section className="page-shell">
      <div className="exchange-hero">
        <div>
          <span className="exchange-pill">✦ 交換開放中</span>
          <h2>
            讓喜歡的卡片，
            <br />
            找到最適合的主人 ♡
          </h2>
          <p>
            刊登想交換的款式、尋找互補需求，正式交換由雙方確認與管理員審核。
          </p>
        </div>
        <div className="exchange-hero-art" aria-hidden>
          🃏💖
        </div>
      </div>

      <div className="exchange-stats">
        <div className="exchange-stat">
          <small>公開交換貼文</small>
          <strong>{posts.length}</strong>
          <small>筆模擬資料</small>
        </div>
        <div className="exchange-stat">
          <small>我的可交換卡片</small>
          <strong>{availableCount}</strong>
          <small>張實體卡</small>
        </div>
        <div className="exchange-stat">
          <small>處理中交換申請</small>
          <strong>{pendingRequestCount}</strong>
          <small>筆等待回覆／審核</small>
        </div>
      </div>

      <div className="sectiontop">
        <div>
          <h2>✨ 最新交換需求</h2>
          <p>看看大家想出、想求的卡片</p>
        </div>
        <button type="button" className="btn primary" onClick={openCreate}>
          ＋ 刊登交換貼文
        </button>
      </div>

      <div className="exchange-toolbar">
        <input
          className="field search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="🔎 搜尋角色、卡片或會員暱稱"
        />
        <select
          className="field"
          value={series}
          onChange={(e) => setSeries(e.target.value as SeriesFilter)}
        >
          <option value="all">所有彈數</option>
          <option value="1">第 1 彈</option>
          <option value="2">第 2 彈</option>
        </select>
      </div>

      <div className="posts">
        {shown.length === 0 ? (
          <div className="empty" style={{ gridColumn: '1 / -1' }}>
            沒有符合的交換貼文，試試其他關鍵字 ♡
          </div>
        ) : (
          shown.map((post) => (
            <article key={post.id} className="post">
              <div className="post-head">
                <div className="avatar">{post.avatar}</div>
                <div style={{ flex: 1 }}>
                  <strong>{post.member_nickname}</strong>
                  <small>{post.relative_time}</small>
                </div>
                <span className="tag">第 {post.series_number} 彈</span>
              </div>
              <h3>{post.title}</h3>
              <div className="line-label">💗 我有（Offer）</div>
              <div className="cardsline">
                {post.offer.map((item) => (
                  <span key={`${post.id}-o-${item.label}`} className="mini">
                    <span>{item.emoji}</span>
                    {item.label}
                  </span>
                ))}
              </div>
              <div className="line-label">✨ 我想要（Want）</div>
              <div className="cardsline wanted">
                {post.want.map((item) => (
                  <span key={`${post.id}-w-${item.label}`} className="mini">
                    <span>{item.emoji}</span>
                    {item.label}
                  </span>
                ))}
              </div>
              <div className="post-foot">
                <small>雙方確認後管理員審核</small>
                <button
                  type="button"
                  className="btn soft"
                  onClick={() => openExchange(post)}
                >
                  發起交換 →
                </button>
              </div>
            </article>
          ))
        )}
      </div>

      <div className="info" style={{ marginTop: 20 }}>
        公開貼文只表達交換意願，<b>不會鎖定實體卡</b>
        。發起正式交換時才選實體卡並鎖卡。完整雙方確認流程見
        <Link to="/exchange/requests"> 交換申請</Link>
        。資料目前為 Mock（
        <code>mocks/exchange-posts.ts</code>）。
      </div>

      {/* 刊登貼文 */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)}>
        <div className="modalhead">
          <h2>✨ 刊登交換貼文</h2>
          <button
            type="button"
            className="close"
            onClick={() => setCreateOpen(false)}
            aria-label="關閉"
          >
            ×
          </button>
        </div>
        <p className="sub">
          公開貼文只是交換意願，不會鎖定實體卡。正式提出申請時才會鎖卡。
        </p>
        <div className="modal-form">
          <label>
            貼文標題
            <input
              className="field"
              maxLength={50}
              placeholder="例如：想換第 1 彈草莓 PR"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
            />
          </label>
          <label>
            所屬彈數
            <select
              className="field"
              value={newSeries}
              onChange={(e) => setNewSeries(e.target.value)}
            >
              <option value="1">第 1 彈</option>
              <option value="2">第 2 彈</option>
            </select>
          </label>
          <label>
            我有（款式）
            <select
              className="field"
              value={newOfferCatalog}
              onChange={(e) => setNewOfferCatalog(e.target.value)}
            >
              {availableCards.map((c) => (
                <option key={c.id} value={c.catalog_id}>
                  {c.name}（{c.id}）
                </option>
              ))}
            </select>
          </label>
          <label>
            我想要（款式）
            <select
              className="field"
              value={newWantCatalog}
              onChange={(e) => setNewWantCatalog(e.target.value)}
            >
              {mockCatalog.map((c) => (
                <option key={c.catalog_id} value={c.catalog_id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <p className="note">
            簡化示範每次選一種「出」與「求」；正式版本可支援多款式與數量。
          </p>
        </div>
        <div className="actions">
          <button
            type="button"
            className="btn outline"
            onClick={() => setCreateOpen(false)}
          >
            取消
          </button>
          <button type="button" className="btn primary" onClick={submitCreate}>
            發布示範貼文
          </button>
        </div>
      </Modal>

      {/* 發起正式交換 */}
      <Modal
        open={!!exchangePost}
        onClose={() => setExchangePost(null)}
      >
        {exchangePost && exchangeStep === 1 ? (
          <>
            <div className="modalhead">
              <h2>💌 發起正式交換</h2>
              <button
                type="button"
                className="close"
                onClick={() => setExchangePost(null)}
                aria-label="關閉"
              >
                ×
              </button>
            </div>
            <div className="step">STEP 1 / 2　選擇你要提供的實體卡片</div>
            <p className="sub">
              交換對象：<b>{exchangePost.member_nickname}</b>
              <br />
              提出申請後，選中的卡片會立刻鎖定。
            </p>
            <div
              style={{
                background: 'var(--pale)',
                padding: 12,
                borderRadius: 13,
              }}
            >
              <b style={{ fontSize: 13 }}>對方公開想要：</b>
              <div className="cardsline wanted">
                {exchangePost.want.map((item) => (
                  <span key={item.label} className="mini">
                    <span>{item.emoji}</span>
                    {item.label}
                  </span>
                ))}
              </div>
            </div>
            <div className="checklist">
              {availableCards.map((card) => (
                <label key={card.id} className="check">
                  <input
                    type="checkbox"
                    checked={selectedCardIds.includes(card.id)}
                    onChange={() => toggleCard(card.id)}
                  />
                  <span style={{ fontSize: 27 }}>{card.emoji}</span>
                  <span>
                    <strong>{card.name}</strong>
                    <br />
                    <small>
                      {card.id} · {card.rarity}
                    </small>
                  </span>
                </label>
              ))}
            </div>
            <div className="note">
              只能選擇自己原始抽得、尚未出貨且未被鎖定的卡片。
            </div>
            <div className="actions">
              <button
                type="button"
                className="btn outline"
                onClick={() => setExchangePost(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={goExchangeConfirm}
              >
                下一步 →
              </button>
            </div>
          </>
        ) : null}

        {exchangePost && exchangeStep === 2 ? (
          <>
            <div className="modalhead">
              <h2>確認交換申請</h2>
              <button
                type="button"
                className="close"
                onClick={() => setExchangePost(null)}
                aria-label="關閉"
              >
                ×
              </button>
            </div>
            <div className="step">STEP 2 / 2　確認發起內容</div>
            <p className="sub">
              對象：<b>{exchangePost.member_nickname}</b>
              <br />
              你將提供下列卡片，對方收到申請後才會選擇自己的卡片。
            </p>
            <div className="info">
              {availableCards
                .filter((c) => selectedCardIds.includes(c.id))
                .map((c) => (
                  <div key={c.id}>
                    🃏 {c.name}{' '}
                    <small style={{ color: '#958599' }}>({c.id})</small>
                  </div>
                ))}
            </div>
            <p className="note">
              此操作將暫時鎖定所選卡片；此展示只修改前端模擬狀態。
            </p>
            <div className="actions">
              <button
                type="button"
                className="btn outline"
                onClick={() => setExchangeStep(1)}
              >
                ← 返回
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={sendExchange}
              >
                送出交換申請
              </button>
            </div>
          </>
        ) : null}
      </Modal>

      <Toast message={toast} onClear={() => setToast(null)} />
    </section>
  )
}
