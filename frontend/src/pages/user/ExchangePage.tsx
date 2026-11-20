import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { CatalogCard, CardInstance, ExchangePostStatsResponse, ExchangePost, ExchangePostInput, ExchangePostItem } from '@yuto-aikatsu/shared'
import { useAuth } from '../../app/AuthContext'
import { Modal } from '../../components/common/Modal'
import { ExchangePostEditor } from '../../components/exchange/ExchangePostEditor'
import { fetchMyCards } from '../../services/api/draw-results'
import { fetchCatalog } from '../../services/api/catalog'
import { fetchExchangePosts, fetchExchangePostStats, fetchExchangePost, saveExchangePost, deleteExchangePost, type PostFilters } from '../../services/api/exchange-posts'
import './exchange.css'

function relativeTime(value: string) {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 60000))
  if (minutes < 1) return '剛剛'
  if (minutes < 60) return `${minutes} 分鐘前`
  if (minutes < 1440) return `${Math.floor(minutes / 60)} 小時前`
  return `${Math.floor(minutes / 1440)} 天前`
}
function postSeries(post: ExchangePost) {
  const series = [...new Set([...post.offer, ...post.want].map((item) => item.card.series_number))].sort((a, b) => a - b)
  return series.length === 1 ? `第 ${series[0]} 彈` : '跨彈交換'
}
function cardName(item: ExchangePostItem) {
  return `${item.card.character_name}・${item.card.outfit_name} ${item.card.part}`
}
function ItemList({ label, items, wanted = false }: { label: string; items: ExchangePostItem[]; wanted?: boolean }) {
  return <><div className="line-label">{label}</div><div className={`cardsline${wanted ? ' wanted' : ''}`}>
    {items.map((item) => <span className="mini" key={item.catalog_id}><span className="exchange-card-icon" aria-hidden>{item.card.part === '鞋子' ? '👠' : item.card.part === '飾品' ? '🎀' : '🃏'}</span><span className="exchange-card-label">{cardName(item)} ×{item.quantity}</span></span>)}
  </div></>
}
export function ExchangePage() {
  const { member } = useAuth()
  const [posts, setPosts] = useState<ExchangePost[]>([])
  const [cards, setCards] = useState<CatalogCard[]>([])
  const [ownedCards, setOwnedCards] = useState<CardInstance[]>([])
  const [ownedLoading, setOwnedLoading] = useState(true)
  const [ownedError, setOwnedError] = useState('')
  const [ownedVersion, setOwnedVersion] = useState(0)
  const [stats, setStats] = useState<ExchangePostStatsResponse | null>(null)
  const [catalogError, setCatalogError] = useState('')
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogVersion, setCatalogVersion] = useState(0)
  const [query, setQuery] = useState('')
  const [series, setSeries] = useState('')
  const [mine, setMine] = useState(false)
  const [filters, setFilters] = useState<PostFilters>({})
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [version, setVersion] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [editor, setEditor] = useState<{ post?: ExchangePost } | null>(null)
  const [detail, setDetail] = useState<ExchangePost | null>(null)
  const [actionBusy, setActionBusy] = useState(false)
  const seriesNumbers = useMemo(() => [...new Set(cards.map((card) => card.series_number))].sort((a, b) => a - b), [cards])
  const eligibleCards = (items: CardInstance[]) => items.filter((card) => card.current_owner_id === member?.id && card.original_owner_id === member?.id && card.exchange_status === 'Available')
  useEffect(() => {
    const controller = new AbortController()
    setOwnedLoading(true)
    setOwnedError('')
    fetchMyCards(controller.signal).then(({ cards }) => {
      if (!controller.signal.aborted) setOwnedCards(eligibleCards(cards))
    }, (err: unknown) => {
      if (!controller.signal.aborted) { setOwnedCards([]); setOwnedError(err instanceof Error ? err.message : '持有卡片載入失敗') }
    }).finally(() => { if (!controller.signal.aborted) setOwnedLoading(false) })
    return () => controller.abort()
  }, [ownedVersion, member?.id])
  useEffect(() => {
    const controller = new AbortController()
    setCatalogLoading(true)
    setCatalogError('')
    fetchCatalog(controller.signal).then(({ cards }) => { if (!controller.signal.aborted) setCards(cards) }, (err: unknown) => {
      if (!controller.signal.aborted) setCatalogError(err instanceof Error ? err.message : '圖鑑載入失敗')
    }).finally(() => { if (!controller.signal.aborted) setCatalogLoading(false) })
    return () => controller.abort()
  }, [catalogVersion])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setPosts([])
    setHasMore(false)
    Promise.all([fetchExchangePosts({ ...filters, offset }, controller.signal), fetchExchangePostStats(controller.signal)]).then(([data, stats]) => {
      if (!controller.signal.aborted) { setPosts(data.posts); setHasMore(data.has_more); setStats(stats) }
    }, (err: unknown) => {
      if (!controller.signal.aborted) { setStats(null); setError(err instanceof Error ? err.message : '貼文載入失敗') }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [filters, offset, version])
  function search(event: FormEvent) {
    event.preventDefault()
    setOffset(0)
    setFilters({ q: query.trim(), series, mine })
  }
  async function save(input: ExchangePostInput, id?: string) {
    await saveExchangePost(input, id)
    setEditor(null)
    setDetail(null)
    setMessage(id ? '貼文已更新' : '貼文已發布，不會鎖定實體卡')
    setOffset(0)
    setVersion((n) => n + 1)
  }
  async function openEditor(post?: ExchangePost) {
    const { cards: latest } = await fetchMyCards()
    setOwnedCards(eligibleCards(latest))
    setOwnedError('')
    setEditor({ post })
  }
  async function create() {
    setActionBusy(true)
    setError('')
    try { await openEditor() }
    catch (err) { setError(err instanceof Error ? err.message : '持有卡片載入失敗') }
    finally { setActionBusy(false) }
  }
  async function showPost(id: string, edit = false) {
    setActionBusy(true)
    setError('')
    try {
      const { post } = await fetchExchangePost(id)
      if (edit) await openEditor(post)
      else setDetail(post)
    } catch (err) { setError(err instanceof Error ? err.message : '無法讀取貼文') }
    finally { setActionBusy(false) }
  }
  async function remove(post: ExchangePost) {
    if (!window.confirm(`確定刪除「${post.title}」？此操作不影響實體卡片。`)) return
    setActionBusy(true)
    setError('')
    try {
      await deleteExchangePost(post.id)
      setDetail(null)
      setMessage('貼文已刪除')
      setOffset(0)
      setVersion((n) => n + 1)
    } catch (err) { setError(err instanceof Error ? err.message : '刪除失敗，請重試') }
    finally { setActionBusy(false) }
  }
  return <section className="page-shell exchange-page">
    <div className="exchange-hero"><div><span className="exchange-pill">✦ 交換廣場</span><h2>讓喜歡的卡片，<br />找到最適合的主人 ♡</h2>
      <p>刊登想交換的款式、尋找互補需求，讓收藏遇見新的可能。</p></div><div className="exchange-hero-art" aria-hidden>🃏💖</div></div>
    <div className="exchange-stats">
      <div className="exchange-stat"><small>公開交換貼文</small><strong>{stats?.public_posts ?? '—'}</strong><small>筆交換意願</small></div>
      <div className="exchange-stat"><small>我的可提供卡片</small><strong>{ownedLoading || ownedError ? '—' : ownedCards.length}</strong><small>張持有卡片</small></div>
      <div className="exchange-stat"><small>我的交換貼文</small><strong>{stats?.my_posts ?? '—'}</strong><small>筆已刊登貼文</small></div>
    </div>
    <div className="sectiontop"><div><h2>✨ 最新交換需求</h2><p>看看大家想出、想求的卡片。</p></div>
      <button type="button" className="btn primary" disabled={catalogLoading || !!catalogError || cards.length === 0 || actionBusy || ownedLoading || !!ownedError || ownedCards.length === 0} onClick={create}>＋ 刊登交換貼文</button></div>
    {catalogLoading && <p role="status">圖鑑載入中…</p>}
    {catalogError && <p role="alert" className="exchange-error">{catalogError} <button type="button" className="btn soft" onClick={() => setCatalogVersion((n) => n + 1)}>重試圖鑑</button></p>}
    {!catalogLoading && !catalogError && cards.length === 0 && <p>目前沒有可選擇的圖鑑卡面，暫時無法刊登。</p>}
    {ownedError && <div role="alert" className="exchange-error">{ownedError} <button type="button" className="btn soft" onClick={() => setOwnedVersion((n) => n + 1)}>重新載入卡片</button></div>}
    {!ownedLoading && !ownedError && ownedCards.length === 0 && <div className="info exchange-empty-collection">目前沒有可提供的持有卡片，取得卡片後就能刊登交換貼文。<Link to="/cards" className="btn soft">查看我的卡片 ↗</Link></div>}
    <form className="exchange-toolbar" onSubmit={search} aria-label="搜尋交換貼文">
      <input className="field search" aria-label="搜尋貼文" type="search" maxLength={100} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜尋標題、角色、卡號或會員暱稱" />
      <select className="field" aria-label="貼文系列" value={series} onChange={(e) => setSeries(e.target.value)}>
        <option value="">所有彈數</option>{seriesNumbers.map((n) => <option key={n} value={n}>第 {n} 彈</option>)}
      </select>
      <label className="exchange-mine-filter"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> 只看我的貼文</label>
      <button type="submit" className="btn soft">搜尋</button>
    </form>
    {message && <p role="status">{message}</p>}
    {error && <div role="alert" className="exchange-error">{error} <button type="button" className="btn soft" onClick={() => setVersion((n) => n + 1)}>重新載入</button></div>}
    {loading ? <div className="empty" role="status">貼文載入中…</div> : !error && posts.length === 0 ? <div className="empty">目前沒有符合的交換貼文</div> : null}
    <div className="posts">{posts.map((post) => <article className="post" key={post.id}>
      <div className="post-head"><div className="avatar" aria-hidden>🌸</div><div className="post-author"><strong>{post.member_nickname}</strong><small><time dateTime={post.created_at}>{relativeTime(post.created_at)}</time></small></div>
        <span className="tag">{postSeries(post)}</span></div>
      <h3>{post.title}</h3>{post.description && <p className="exchange-description">{post.description}</p>}
      <ItemList label="💗 我有（Offer）" items={post.offer} /><ItemList label="✨ 我想要（Want）" items={post.want} wanted />
      <div className="post-foot"><small>{post.member_id === member?.id ? '我的貼文 · 刊登不鎖卡' : '公開交換意願 · 刊登不鎖卡'}</small><button type="button" className="btn soft" disabled={actionBusy} onClick={() => showPost(post.id)}>查看詳情</button>{member?.role==='User'&&post.member_id!==member.id&&<Link className="btn primary" to={`/exchange/requests?recipient=${encodeURIComponent(post.member_id)}&post=${encodeURIComponent(post.id)}`}>發起交換 →</Link>}
        {post.member_id === member?.id && <div className="exchange-post-actions" aria-label="管理我的貼文"><button type="button" className="btn outline" disabled={actionBusy || catalogLoading || !!catalogError} onClick={() => showPost(post.id, true)}>編輯</button>
          <button type="button" className="btn outline" disabled={actionBusy} onClick={() => remove(post)}>刪除</button></div>}</div>
    </article>)}</div>
    {!loading && !error && <nav className="exchange-pagination" aria-label="貼文分頁"><button type="button" className="btn outline" disabled={offset === 0} onClick={() => setOffset((n) => Math.max(0, n - 20))}>上一頁</button>
      <span>第 {offset / 20 + 1} 頁</span><button type="button" className="btn outline" disabled={!hasMore} onClick={() => setOffset((n) => n + 20)}>下一頁</button></nav>}
    <div className="info" style={{ marginTop: 20 }}>公開貼文只表達意願，<b>不會鎖卡或移轉所有權</b>。正式申請需雙方選卡確認，流程可參考 <Link to="/help#exchange-flow">交換說明</Link>。</div>
    {editor && <ExchangePostEditor key={editor.post?.id ?? 'new'} post={editor.post} cards={cards} ownedCards={ownedCards} onSave={save} onClose={() => setEditor(null)} />}
    <Modal open={!!detail} onClose={() => setDetail(null)}>{detail && <>
      <div className="modalhead"><h2>{detail.title}</h2><button type="button" className="close" aria-label="關閉詳情" onClick={() => setDetail(null)}>×</button></div>
      <p>{detail.member_nickname} · 更新於 {new Date(detail.updated_at).toLocaleString('zh-TW')}</p><p className="exchange-description">{detail.description || '沒有補充說明'}</p>
      <ItemList label="想出" items={detail.offer} /><ItemList label="想求" items={detail.want} wanted />
      <p className="note">貼文只表達意願，送出正式交換申請後才會鎖定選中的實體卡。</p>
      {member?.role==='User'&&detail.member_id!==member.id&&<div className="actions"><Link className="btn primary" to={`/exchange/requests?recipient=${encodeURIComponent(detail.member_id)}&post=${encodeURIComponent(detail.id)}`}>發起交換 →</Link></div>}
    </>}</Modal>
  </section>
}
