import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useMemberRecords } from '../../app/useMemberRecords'
import { mockExchangePosts } from '../../mocks/exchange-posts'
import './exchange.css'

type SeriesFilter = 'all' | '1' | '2'

export function ExchangePage() {
  const { cards, exchangeRequests } = useMemberRecords()
  const posts = mockExchangePosts
  const [query, setQuery] = useState('')
  const [series, setSeries] = useState<SeriesFilter>('all')
  const availableCount = cards.filter((card) => card.exchange_status === 'Available').length
  const pendingRequestCount = exchangeRequests.filter((request) =>
    ['Pending_Recipient', 'Pending_Initiator', 'Pending_Admin'].includes(request.status),
  ).length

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

  return (
    <section className="page-shell">
      <div className="exchange-hero">
        <div>
          <span className="exchange-pill">✦ 交換功能準備中</span>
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
          <small>公開貼文範例</small>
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
          <p>以下為公開貼文範例，不是你的交換紀錄；刊登與申請尚未開放。</p>
        </div>
        <button type="button" className="btn primary" disabled title="交換刊登尚未開放">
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
                  disabled title="交換申請尚未開放"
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
        。以下是公開貼文範例，尚未開放刊登或發起交換。
      </div>

    </section>
  )
}
