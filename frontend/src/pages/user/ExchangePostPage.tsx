import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { CatalogCard, CardInstance, ExchangePost, ExchangePostInput, ExchangePostItem } from '@yuto-aikatsu/shared'
import { useAuth } from '../../app/AuthContext'
import { ExchangePostComments } from '../../components/exchange/ExchangePostComments'
import { ExchangePostEditor } from '../../components/exchange/ExchangePostEditor'
import { cardName, postSeries } from '../../components/exchange/post-format'
import { Mark, MemberIcon } from '../../components/common/Mark'
import { fetchCatalog } from '../../services/api/catalog'
import { fetchMyCards } from '../../services/api/draw-results'
import { deleteExchangePost, fetchExchangePost, saveExchangePost } from '../../services/api/exchange-posts'
import './exchange.css'

function CardThumb({ item, large = false }: { item: ExchangePostItem; large?: boolean }) {
  const className = large ? 'exchange-detail-photo' : 'post-preview-thumb'
  const alt = large ? cardName(item) : ''
  if (!item.card.image_url) return <span className={className} aria-hidden="true" />
  return <img className={className} src={item.card.image_url} alt={alt} loading="lazy" onError={(event) => { event.currentTarget.style.visibility = 'hidden' }} />
}

function PreviewList({ items }: { items: ExchangePostItem[] }) {
  const shown = items.slice(0, 3)
  const extra = items.length - shown.length
  return <div className="post-preview-side">
    {items.length === 0 ? <p className="post-preview-none">未指定</p> : <ul className="post-preview-list">
      {shown.map((item) => <li key={item.catalog_id}>
        <CardThumb item={item} />
        <span><strong>{cardName(item)}</strong><small>{item.card.part}</small></span>
        <span className="post-preview-card-status"><b>× {item.quantity}</b><ExchangedBadge item={item} /></span>
      </li>)}
    </ul>}
    <p className="post-preview-more">{extra > 0 ? `另外 ${extra} 張` : '\u00a0'}</p>
  </div>
}

function ExchangedBadge({ item }: { item: ExchangePostItem }) {
  const count = item.exchanged_quantity ?? 0
  if (count === 0) return null
  return <span className="exchange-exchanged-badge">{count >= item.quantity ? '已換出' : `已換出 ${count}／${item.quantity} 張`}</span>
}

export function PostPreview({ post }: { post: ExchangePost }) {
  return <article className="post post-preview">
    <Link className="post-preview-link" to={`/exchange/${post.id}`}>
      <div className="post-head"><div className="avatar" aria-hidden><MemberIcon /></div><div className="post-author"><strong>{post.member_nickname}</strong><small><time dateTime={post.created_at}>{new Date(post.created_at).toLocaleDateString('zh-TW')}</time></small></div>
        <span className="tag">{postSeries(post)}</span></div>
      <h3>{post.title}</h3>
      <p className="post-preview-text">{post.description || '詳細條件寫在內文。'}</p>
      <div className="post-preview-cards">
        <div><small>想出</small><PreviewList items={post.offer} /></div>
        <div><small>想求</small><PreviewList items={post.want} /></div>
      </div>
      <p className="post-preview-meta"><span>留言 {post.comment_count}</span><span>聯絡方式請看內文</span></p>
    </Link>
  </article>
}

function DetailCards({ label, items, wanted = false }: { label: ReactNode; items: ExchangePostItem[]; wanted?: boolean }) {
  return <section className={wanted ? 'exchange-detail-side wanted' : 'exchange-detail-side'}>
    <h3>{label}</h3>
    {items.length === 0 ? <p className="note">沒有指定卡片，條件寫在內文裡。</p> : <div className="exchange-detail-grid">
      {items.map((item) => <article key={item.catalog_id}>
        <CardThumb item={item} large />
        <strong>{cardName(item)}</strong>
        <small>{item.card.part} · {item.card.rarity} · {item.card.card_code}</small>
        <b>× {item.quantity}</b>
        <ExchangedBadge item={item} />
      </article>)}
    </div>}
  </section>
}

function ContactBlock({ post }: { post: ExchangePost }) {
  if (post.contact_mode === 'link' && post.contact_url) {
    return <p className="exchange-contact">聯絡方式：<a href={post.contact_url} target="_blank" rel="noopener noreferrer">{post.contact_url}</a></p>
  }
  return <p className="exchange-contact">聯絡方式：{post.contact_mode === 'comment' ? '請留言' : '請直接發起交換申請'}</p>
}

export function ExchangePostPage() {
  const { postId = '' } = useParams()
  const navigate = useNavigate()
  const { member } = useAuth()
  const [post, setPost] = useState<ExchangePost | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [editor, setEditor] = useState(false)
  const [cards, setCards] = useState<CatalogCard[]>([])
  const [ownedCards, setOwnedCards] = useState<CardInstance[]>([])
  const [busy, setBusy] = useState(false)
  const [savedContact, setSavedContact] = useState(member?.contact_url ?? '')

  useEffect(() => { setSavedContact(member?.contact_url ?? '') }, [member?.contact_url])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    setPost(null)
    fetchExchangePost(postId).then(({ post: loaded }) => {
      if (!controller.signal.aborted) setPost(loaded)
    }, (err: unknown) => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : '無法讀取貼文')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [postId])

  async function openEditor() {
    if (!post) return
    setBusy(true)
    setError('')
    try {
      const [{ cards: catalog }, mine] = await Promise.all([fetchCatalog(), fetchMyCards()])
      setCards(catalog)
      setOwnedCards(mine.cards.filter((card) => card.current_owner_id === member?.id && card.original_owner_id === member?.id && card.exchange_status === 'Available' && !card.in_active_shipment))
      setEditor(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : '無法開啟編輯')
    } finally { setBusy(false) }
  }

  async function save(input: ExchangePostInput, id?: string) {
    const saved = await saveExchangePost(input, id)
    if (input.contact_mode === 'link' && input.contact_url) setSavedContact(input.contact_url)
    setPost(saved.post)
    setEditor(false)
    setMessage('貼文已更新')
  }

  async function remove() {
    if (!post || !window.confirm(`確定刪除「${post.title}」？此操作不影響實體卡片。`)) return
    setBusy(true)
    try {
      await deleteExchangePost(post.id)
      navigate('/exchange')
    } catch (err) {
      setError(err instanceof Error ? err.message : '刪除失敗，請重試')
      setBusy(false)
    }
  }

  return <section className="page-shell exchange-page exchange-detail-page">
    <p><Link className="btn soft" to="/exchange">← 返回交換廣場</Link></p>
    {loading && <p role="status">貼文載入中…</p>}
    {error && <div role="alert" className="exchange-error">{error}</div>}
    {message && <p role="status">{message}</p>}
    {post && <>
      <article className="post exchange-detail">
        <div className="post-head"><div className="avatar" aria-hidden><MemberIcon /></div><div className="post-author"><strong>{post.member_nickname}</strong><small>更新於 {new Date(post.updated_at).toLocaleString('zh-TW')}</small></div>
          <span className="tag">{postSeries(post)}</span></div>
        <h2>{post.title}</h2>
        <p className="exchange-description">{post.description || '沒有補充說明'}</p>
        <ContactBlock post={post} />
        <DetailCards label={<><Mark name="c" /> 想出</>} items={post.offer} />
        <DetailCards label={<><Mark name="d" /> 想求</>} items={post.want} wanted />
        <p className="note">貼文只是說明供給和需求，不會鎖卡。正式交換要另外發起申請，也可以私訊對方討論。</p>
        <div className="exchange-detail-actions">
          {member?.role === 'User' && post.member_id !== member.id && <Link className="btn primary" to={`/exchange/requests?recipient=${encodeURIComponent(post.member_id)}&post=${encodeURIComponent(post.id)}`}>發起交換 →</Link>}
          {post.member_id === member?.id && <>
            <button type="button" className="btn outline" disabled={busy} onClick={() => void openEditor()}>編輯</button>
            <button type="button" className="btn outline" disabled={busy} onClick={() => void remove()}>刪除</button>
          </>}
        </div>
      </article>
      {member && <ExchangePostComments postId={post.id} postAuthorId={post.member_id} viewerId={member.id} onCount={(comment_count) => {
        setPost((prev) => prev ? { ...prev, comment_count } : prev)
      }} />}
    </>}
    {editor && post && <ExchangePostEditor key={post.id} post={post} cards={cards} ownedCards={ownedCards} defaultContactUrl={savedContact} onSave={save} onClose={() => setEditor(false)} />}
  </section>
}
