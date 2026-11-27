import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { DRAW_RESULT_MAX_CARDS, type AdminDrawResult, type AdminOrder, type CatalogCard, type DrawResultCreateRequest } from '@yuto-aikatsu/shared'
import { fetchAdminOrders } from '../../services/api/orders'
import { fetchCatalog } from '../../services/api/catalog'
import { createDrawResult, deleteDrawResult, fetchDrawResults, publishDrawResult } from '../../services/api/draw-results'
import { ApiError } from '../../services/api/client'
import { Modal } from '../../components/common/Modal'
import { OrderSelect } from '../../components/admin/OrderSelect'
import './admin.css'
import './draw-results.css'

function localTime() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const cardName = (card: CatalogCard) => `${card.card_code ?? '未設定官方卡號'} · ${card.character_name}・${card.outfit_name}${card.part}`

function ResultCard({ item }: { item: AdminDrawResult['items'][number] }) {
  const [failed, setFailed] = useState(false)
  const showImage = Boolean(item.image_url) && !failed
  return (
    <article className="order-result-card">
      <div className="order-result-art">
        {showImage ? (
          <img src={item.image_url!} alt={item.catalog_name} loading="lazy" onError={() => setFailed(true)} />
        ) : (
          <span className="order-result-fallback" aria-hidden="true" />
        )}
        <b>× {item.quantity}</b>
      </div>
      <strong>{item.catalog_name}</strong>
      {item.card_code ? <small>{item.card_code}</small> : null}
    </article>
  )
}

export function AdminDrawResultsPage() {
  const [params] = useSearchParams()
  const preset = params.get('order') ?? ''
  const [orders, setOrders] = useState<AdminOrder[]>([])
  const [catalog, setCatalog] = useState<CatalogCard[]>([])
  const [results, setResults] = useState<AdminDrawResult[]>([])
  const [orderId, setOrderId] = useState(preset)
  const [orderQueryValid, setOrderQueryValid] = useState(true)
  const drawnAtRef = useRef<HTMLInputElement>(null)
  const [drawnAt, setDrawnAt] = useState(localTime)
  const [quantities, setQuantities] = useState<Record<string, number>>({})
  const [cardQuery, setCardQuery] = useState('')
  const [key, setKey] = useState(() => crypto.randomUUID())
  const [pending, setPending] = useState<DrawResultCreateRequest | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const loadVersion = useRef(0)
  const [dialog, setDialog] = useState<{ result: AdminDrawResult; action: 'publish' | 'delete' } | null>(null)
  const load = useCallback(async () => {
    const version = ++loadVersion.current
    setLoading(true); setLoadError('')
    try {
      const [orderData, catalogData, resultData] = await Promise.all([fetchAdminOrders(), fetchCatalog(), fetchDrawResults()])
      // 重複載入時，只接受最新請求，避免舊回應重設正在輸入的訂單。
      if (version !== loadVersion.current) return
      setOrders(orderData.orders); setCatalog(catalogData.cards); setResults(resultData.results)
      setOrderQueryValid(true)
      setOrderId(current => orderData.orders.some(order => order.id === current) ? current :
        orderData.orders.find(order => order.draw_count > order.recorded_count)?.id ?? orderData.orders[0]?.id ?? '')
    } catch (err) { if (version === loadVersion.current) setLoadError(err instanceof Error ? err.message : '無法讀取抽卡資料') }
    finally { if (version === loadVersion.current) setLoading(false) }
  }, [])
  useEffect(() => { void load(); return () => { loadVersion.current++ } }, [load])
  const selected = orders.find(order => order.id === orderId)
  const batchCatalog = useMemo(() => catalog.filter(card => card.series_number === selected?.series_number), [catalog, selected?.series_number])
  const cardTerm = cardQuery.normalize('NFKC').trim().toUpperCase().replace(/\s|_/g, '')
  const visibleCatalog = useMemo(() => batchCatalog.filter(card => {
    if (!cardTerm) return true
    const text = [card.card_code, card.character_name, card.outfit_name, card.part, card.rarity, card.brand]
      .filter(Boolean).join(' ').normalize('NFKC').toUpperCase().replace(/\s|_/g, '')
    return text.includes(cardTerm)
  }), [batchCatalog, cardTerm])
  const remaining = selected ? selected.draw_count - selected.recorded_count : 0
  const items = Object.entries(quantities).map(([catalog_id, quantity]) => ({ catalog_id, quantity }))
  const total = items.reduce((sum, item) => sum + item.quantity, 0)
  const shownResults = results.filter(result => result.order_id === orderId)
  const frozen = busy || !!pending

  function selectOrder(id: string) {
    setOrderQueryValid(true)
    if (id === orderId) return
    setOrderId(id); setQuantities({}); setCardQuery(''); setError(''); setMessage(''); setKey(crypto.randomUUID())
  }

  function setCardQuantity(id: string, next: number) {
    if (!orderQueryValid || !selected) { setError('請先從選單確認正式訂單'); return }
    const current = quantities[id] ?? 0
    const others = total - current
    const cap = Math.max(0, Math.min(remaining, DRAW_RESULT_MAX_CARDS) - others)
    const requested = Number.isFinite(next) ? Math.trunc(next) : current
    const clamped = Math.max(0, Math.min(cap, requested))
    setError(requested > cap ? '所選數量超過剩餘抽數或單次 1,000 張上限' : '')
    setQuantities(prev => {
      const copy = { ...prev }
      if (clamped <= 0) delete copy[id]
      else copy[id] = clamped
      return copy
    })
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busyRef.current || !selected) return
    if (!orderQueryValid) { setError('請先從選單確認正式訂單'); return }
    const date = new Date(drawnAt)
    if (!pending && (!Number.isFinite(date.getTime()) || !total || total > remaining)) { setError('請確認抽卡時間與選取張數'); return }
    const input = pending ?? { submission_key: key, order_id: selected.id, drawn_at: date.toISOString(), items }
    setPending(input); busyRef.current = true; setBusy(true); setError(''); setMessage('')
    try {
      const response = await createDrawResult(input)
      setPending(null); setQuantities({}); setKey(crypto.randomUUID())
      setMessage(`已儲存 ${response.result.id}；發布後會員才能看到卡片。`)
      await load()
    } catch (err) {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.code !== 'SUBMISSION_CONFLICT') { setPending(null); setKey(crypto.randomUUID()) }
      setError(err instanceof ApiError ? err.message : '無法確認儲存結果，請重試相同資料或重新整理確認')
    } finally { busyRef.current = false; setBusy(false) }
  }
  async function perform(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dialog || busyRef.current) return
    busyRef.current = true; setBusy(true); setError('')
    try {
      if (dialog.action === 'publish') {
        const response = await publishDrawResult(dialog.result.id)
        setMessage(response.already_published ? `${dialog.result.id} 已經發布，不會重複建立卡片` : `已發布 ${dialog.result.id}，共 ${dialog.result.card_count} 張實體卡片`)
      } else { await deleteDrawResult(dialog.result.id); setMessage('草稿已刪除，登錄抽數已釋出') }
      setDialog(null); await load()
    } catch (err) { setError(err instanceof Error ? err.message : '操作結果未確認，請重新整理') }
    finally { busyRef.current = false; setBusy(false) }
  }

  return <section className="page-shell">
    <div className="admin-head"><div><h2>抽卡結果登錄與發布</h2><p>先儲存草稿，確認後發布；會員只會看到已發布結果。</p></div>
      <button type="button" className="adm-button secondary" disabled={busy || loading} onClick={() => void load()}>重新整理資料</button></div>
    {message && <p role="status">{message}</p>}
    {error && !dialog && <p role="alert">{error}</p>}
    {loading ? <div className="admin-panel" role="status">載入資料中…</div> : loadError ? <div className="admin-panel" role="alert">{loadError}</div> : <>
      <form className="admin-panel" onSubmit={save}>
        <h3>登錄抽卡草稿</h3>
        {!orders.length ? <p>目前沒有正式訂單，請先核准一筆代抽申請。</p> : <>
          <fieldset className="draw-fields" disabled={frozen}>
            <div className="draw-card-field"><label htmlFor="draw-order">正式訂單</label>
              <OrderSelect id="draw-order" orders={orders} value={orderId} disabled={frozen}
                onChange={selectOrder} onValidityChange={setOrderQueryValid} onConfirm={() => drawnAtRef.current?.focus()} />
            </div>
            <fieldset className="draw-order-details" disabled={!orderQueryValid}>
            {orderQueryValid && selected && <p className="draw-remaining">總抽數 {selected.draw_count} · 已發布 {selected.drawn_count} · 草稿 {selected.recorded_count - selected.drawn_count} · 剩餘可登錄 <b>{remaining}</b></p>}
            <label htmlFor="drawn-at">實際抽卡時間<input ref={drawnAtRef} id="drawn-at" className="adm-input" type="datetime-local" required value={drawnAt} onChange={e => setDrawnAt(e.target.value)} /></label>
            <label htmlFor="draw-card-search">搜尋這個系列的卡面
              <input id="draw-card-search" className="adm-input" type="search" value={cardQuery} placeholder="卡號、角色、服裝、部位、品牌" onChange={e => setCardQuery(e.target.value)} />
            </label>
            {!batchCatalog.length ? <p>此訂單系列尚無卡面，請先準備對應圖鑑。</p> : <>
              <p className="draw-remaining">顯示 {visibleCatalog.length} / {batchCatalog.length} 張{items.length ? ` · 已填數量 ${items.length} 種` : ''}</p>
              {visibleCatalog.length ? <div className="draw-qty-list" role="list" aria-label="批次卡面數量">
                {visibleCatalog.map(card => {
                  const qty = quantities[card.catalog_id] ?? 0
                  const cap = Math.max(0, Math.min(remaining, DRAW_RESULT_MAX_CARDS) - (total - qty))
                  return <div className={`draw-qty-row${qty ? ' has-qty' : ''}`} role="listitem" key={card.catalog_id}>
                    <span className="draw-qty-card">
                      {card.image_url ? <img className="draw-qty-thumb" src={card.image_url} alt="" loading="lazy" onError={event => { event.currentTarget.style.visibility = 'hidden' }} /> : <span className="draw-qty-thumb" aria-hidden="true" />}
                      <span>{cardName(card)}</span>
                    </span>
                    <div className="draw-qty-stepper">
                      <button type="button" aria-label={`減少 ${cardName(card)}`} disabled={frozen || !orderQueryValid || qty <= 0} onClick={() => setCardQuantity(card.catalog_id, qty - 1)}>－</button>
                      <input aria-label={`${cardName(card)} 數量`} inputMode="numeric" min={0} max={cap} value={qty} disabled={frozen || !orderQueryValid}
                        onChange={e => setCardQuantity(card.catalog_id, e.target.value === '' ? 0 : Number(e.target.value))} />
                      <button type="button" aria-label={`增加 ${cardName(card)}`} disabled={frozen || !orderQueryValid || qty >= cap} onClick={() => setCardQuantity(card.catalog_id, qty + 1)}>＋</button>
                    </div>
                  </div>
                })}
              </div> : <p>沒有符合搜尋的卡面。</p>}
            </>}
          </fieldset>
          </fieldset>
          <div className="adm-actions"><strong>本次共 {total} 張（單次最多 1,000 張）</strong>
            <button type="submit" className="adm-button" disabled={busy || !orderQueryValid || (!pending && (!total || total > remaining || total > DRAW_RESULT_MAX_CARDS))}>{busy ? '處理中…' : pending ? '重試相同草稿' : '儲存未發布草稿'}</button>
          </div>
        </>}
      </form>
      <div className="admin-panel"><h3>目前訂單的抽卡結果</h3>
        {!orderQueryValid ? <p>請從選單確認正式訂單後查看結果。</p> : !shownResults.length ? <p>目前沒有抽卡結果</p> : shownResults.map(result => <article className="draw-result-entry" key={result.id} data-result-id={result.id}>
          <div><b>{result.id} · {result.card_count} 張</b> <span className={`adm-badge ${result.status === 'Published' ? 'ok' : 'wait'}`}>{result.status === 'Published' ? '已發布' : '未發布草稿'}</span></div>
          <p>抽卡時間 {new Date(result.drawn_at).toLocaleString('zh-TW')}{result.published_at && ` · 發布 ${new Date(result.published_at).toLocaleString('zh-TW')}`}</p>
          <div className="result-items">
            {result.items.map((item) => <ResultCard key={`${result.id}-${item.catalog_id}`} item={item} />)}
          </div>
          {result.status === 'Draft' && <div className="adm-actions">
            <button type="button" className="adm-button" disabled={frozen} onClick={() => { setError(''); setDialog({ result, action: 'publish' }) }}>發布結果</button>
            <button type="button" className="adm-button secondary" disabled={frozen} onClick={() => { setError(''); setDialog({ result, action: 'delete' }) }}>刪除草稿</button>
          </div>}
        </article>)}
      </div>
    </>}
    <Modal open={dialog !== null} onClose={() => { if (!busyRef.current) setDialog(null) }}>
      {dialog && <form onSubmit={perform}><div className="modalhead"><h2>{dialog.action === 'publish' ? '確認發布抽卡結果' : '刪除未發布草稿'}</h2>
        <button type="button" className="close" aria-label="關閉" disabled={busy} onClick={() => setDialog(null)}>×</button></div>
        <p>{dialog.result.id} · {dialog.result.card_count} 張</p>
        <p>{dialog.action === 'publish' ? '發布後會建立實體卡片，會員即可在「我的卡片」與訂單結果中查看。' : '刪除後會釋出占用的登錄抽數，可以重新填寫。'}</p>
        {error && <p role="alert">{error}</p>}
        <div className="adm-actions"><button type="button" className="adm-button alt" disabled={busy} onClick={() => setDialog(null)}>取消</button>
          <button type="submit" className="adm-button" disabled={busy}>{busy ? '處理中…' : dialog.action === 'publish' ? '確認發布' : '確認刪除草稿'}</button></div>
      </form>}
    </Modal>
  </section>
}
