import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import type { CatalogCard, CardInstance, ExchangePostStatsResponse, ExchangePost, ExchangePostInput } from '@yuto-aikatsu/shared'
import { useAuth } from '../../app/AuthContext'
import { ExchangePostEditor } from '../../components/exchange/ExchangePostEditor'
import { fetchMyCards } from '../../services/api/draw-results'
import { fetchCatalog } from '../../services/api/catalog'
import { fetchExchangePosts, fetchExchangePostStats, saveExchangePost, type PostFilters } from '../../services/api/exchange-posts'
import { PostPreview } from './ExchangePostPage'
import { BannerArt } from '../../components/common/BannerArt'
import { Mark } from '../../components/common/Mark'
import './exchange.css'

export function ExchangePage() {
  const { member } = useAuth()
  const [savedContact, setSavedContact] = useState(member?.contact_url ?? '')
  useEffect(() => { setSavedContact(member?.contact_url ?? '') }, [member?.contact_url])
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
  const [actionBusy, setActionBusy] = useState(false)
  const seriesNumbers = useMemo(() => [...new Set(cards.map((card) => card.series_number))].sort((a, b) => a - b), [cards])
  const eligibleCards = (items: CardInstance[]) => items.filter((card) => card.current_owner_id === member?.id && card.original_owner_id === member?.id && card.exchange_status === 'Available' && !card.in_active_shipment)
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
    if (input.contact_mode === 'link' && input.contact_url) setSavedContact(input.contact_url)
    setEditor(null)
    setMessage(id ? '貼文已更新' : '貼文已發布，不會鎖定實體卡')
    setOffset(0)
    setVersion((n) => n + 1)
  }
  async function openEditor(post?: ExchangePost) {
    try {
      const { cards: latest } = await fetchMyCards()
      setOwnedCards(eligibleCards(latest))
      setOwnedError('')
    } catch (err) {
      setOwnedCards([])
      setOwnedError(err instanceof Error ? err.message : '持有卡片載入失敗')
    }
    setEditor({ post })
  }
  async function create() {
    setActionBusy(true)
    setError('')
    try { await openEditor() }
    catch (err) { setError(err instanceof Error ? err.message : '持有卡片載入失敗') }
    finally { setActionBusy(false) }
  }
  return <section className="page-shell exchange-page">
    <div className="exchange-hero"><div><span className="exchange-pill"><Mark name="a" />交換廣場</span><h2>讓喜歡的卡片，<br />找到最適合的主人 ♡</h2>
      <p>把想出的、想收的說出來，喜歡的人就找得到你。</p></div><div className="exchange-hero-art" aria-hidden><BannerArt index={5} /></div></div>
    <div className="exchange-stats">
      <div className="exchange-stat"><small>公開交換貼文</small><strong>{stats?.public_posts ?? '—'}</strong><small>筆交換意願</small></div>
      <div className="exchange-stat"><small>我的可提供卡片</small><strong>{ownedLoading || ownedError ? '—' : ownedCards.length}</strong><small>張持有卡片</small></div>
      <div className="exchange-stat"><small>我的交換貼文</small><strong>{stats?.my_posts ?? '—'}</strong><small>筆已刊登貼文</small></div>
    </div>
    <div className="sectiontop"><div><h2><Mark name="b" /> 最新交換需求</h2><p>看大家的貼文，有興趣再私訊或發起交換。</p></div>
      <button type="button" className="btn primary" disabled={actionBusy} onClick={create}>＋ 刊登交換貼文</button></div>
    {catalogLoading && <p role="status">圖鑑載入中…</p>}
    {catalogError && <p role="alert" className="exchange-error">{catalogError} <button type="button" className="btn soft" onClick={() => setCatalogVersion((n) => n + 1)}>重試圖鑑</button></p>}
    {!catalogLoading && !catalogError && cards.length === 0 && <p>圖鑑還沒有卡面，選卡會是空的，仍可以只寫說明來刊登。</p>}
    {ownedError && <div role="alert" className="exchange-error">{ownedError} <button type="button" className="btn soft" onClick={() => setOwnedVersion((n) => n + 1)}>重新載入卡片</button></div>}
    {!ownedLoading && !ownedError && ownedCards.length === 0 && <div className="info exchange-empty-collection">目前沒有可標成「想出」的持有卡片，還是可以刊登貼文，把想交換的內容寫在說明裡。<Link to="/cards" className="btn soft">查看我的卡片 ↗</Link></div>}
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
    <div className="posts">{posts.map((post) => <PostPreview post={post} key={post.id} />)}</div>
    {!loading && !error && <nav className="exchange-pagination" aria-label="貼文分頁"><button type="button" className="btn outline" disabled={offset === 0} onClick={() => setOffset((n) => Math.max(0, n - 20))}>上一頁</button>
      <span>第 {offset / 20 + 1} 頁</span><button type="button" className="btn outline" disabled={!hasMore} onClick={() => setOffset((n) => n + 20)}>下一頁</button></nav>}
    <div className="info" style={{ marginTop: 20 }}>公開貼文只表達意願，<b>不會鎖卡或移轉所有權</b>。正式申請需雙方選卡確認，流程可參考 <Link to="/help#exchange-flow">交換說明</Link>。</div>
    {editor && <ExchangePostEditor key={editor.post?.id ?? 'new'} post={editor.post} cards={cards} ownedCards={ownedCards} defaultContactUrl={savedContact} onSave={save} onClose={() => setEditor(null)} />}
  </section>
}
