import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { ExchangePostComment } from '@yuto-aikatsu/shared'
import { createExchangePostComment, deleteExchangePostComment, fetchExchangePostComments } from '../../services/api/exchange-posts'

export function ExchangePostComments({ postId, postAuthorId, viewerId, onCount }: {
  postId: string
  postAuthorId: string
  viewerId: string
  onCount: (count: number) => void
}) {
  const [comments, setComments] = useState<ExchangePostComment[]>([])
  const [count, setCount] = useState(0)
  const [body, setBody] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const onCountRef = useRef(onCount)
  onCountRef.current = onCount

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetchExchangePostComments(postId, controller.signal).then((data) => {
      if (controller.signal.aborted) return
      setComments(data.comments)
      setCount(data.comment_count)
      onCountRef.current(data.comment_count)
    }, (err: unknown) => {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : '留言載入失敗')
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [postId])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy || !body.trim()) return
    setBusy(true)
    setError('')
    try {
      const saved = await createExchangePostComment(postId, body.trim())
      setComments((prev) => prev.some((item) => item.id === saved.comment.id) ? prev : [...prev, saved.comment])
      setCount(saved.comment_count)
      onCount(saved.comment_count)
      setBody('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '留言失敗，請重試')
    } finally { setBusy(false) }
  }

  async function remove(comment: ExchangePostComment) {
    if (!window.confirm('確定刪除這則留言？')) return
    setBusy(true)
    setError('')
    try {
      const result = await deleteExchangePostComment(postId, comment.id)
      setComments((prev) => prev.filter((item) => item.id !== comment.id))
      setCount(result.comment_count)
      onCount(result.comment_count)
    } catch (err) {
      setError(err instanceof Error ? err.message : '刪除留言失敗')
    } finally { setBusy(false) }
  }

  return <section className="exchange-comments" aria-label="貼文留言">
    <h3>留言 {loading ? '' : count}</h3>
    {loading ? <p role="status">留言載入中…</p> : comments.length === 0 ? <p className="note">還沒有留言。想問條件或補充想換的內容，可以直接留在下面。</p> : <ol className="exchange-comment-list">
      {comments.map((comment) => <li className="exchange-comment" key={comment.id}>
        <header>
          <strong>{comment.member_nickname}{comment.member_id === postAuthorId ? ' · 貼文者' : ''}</strong>
          <time dateTime={comment.created_at}>{new Date(comment.created_at).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
        </header>
        <p>{comment.body}</p>
        {(comment.member_id === viewerId || postAuthorId === viewerId) && <button type="button" className="btn outline" disabled={busy} onClick={() => remove(comment)}>刪除</button>}
      </li>)}
    </ol>}
    {count > comments.length && <p className="note">還有較早的留言沒有顯示。</p>}
    <form onSubmit={submit}>
      <label className="exchange-comment-field"><span>寫留言</span><textarea className="field" maxLength={1000} rows={3} value={body} disabled={busy} placeholder="例如：這組可以 1:2，再私訊我細節" onChange={(event) => setBody(event.target.value)} /></label>
      {error && <p role="alert" className="exchange-error">{error}</p>}
      <button type="submit" className="btn primary" disabled={busy || !body.trim()}>{busy ? '送出中…' : '送出留言'}</button>
    </form>
  </section>
}
