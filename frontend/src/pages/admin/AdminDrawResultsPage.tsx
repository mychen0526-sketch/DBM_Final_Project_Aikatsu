import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { DRAW_RESULT_MAX_CARDS, parseDrawResultCsv, type AdminDrawResult, type AdminOrder, type CatalogCard, type DrawResultCreateRequest } from '@yuto-aikatsu/shared'
import { fetchAdminOrders } from '../../services/api/orders'
import { fetchCatalog } from '../../services/api/catalog'
import { createDrawResult, deleteDrawResult, fetchDrawResults, publishDrawResult } from '../../services/api/draw-results'
import { ApiError } from '../../services/api/client'
import { Modal } from '../../components/common/Modal'
import { CatalogCardSelect } from '../../components/admin/CatalogCardSelect'
import { OrderSelect } from '../../components/admin/OrderSelect'
import './admin.css'
import './draw-results.css'

function localTime() {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const cardName = (card: CatalogCard) => `${card.card_code ?? '未設定官方卡號'} · ${card.character_name}・${card.outfit_name}${card.part}`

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
  const [catalogId, setCatalogId] = useState<string | null>(null)
  const quantityRef = useRef<HTMLInputElement>(null)
  const [quantity, setQuantity] = useState('1')
  const [csv, setCsv] = useState('')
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
  const chosenCatalogId = catalogId ?? batchCatalog[0]?.catalog_id ?? ''
  const remaining = selected ? selected.draw_count - selected.recorded_count : 0
  const items = Object.entries(quantities).map(([catalog_id, quantity]) => ({ catalog_id, quantity }))
  const total = items.reduce((sum, item) => sum + item.quantity, 0)
  const shownResults = results.filter(result => result.order_id === orderId)
  const frozen = busy || !!pending

  function selectOrder(id: string) {
    setOrderQueryValid(true)
    if (id === orderId) return
    setOrderId(id); setQuantities({}); setCatalogId(null); setCsv(''); setError(''); setMessage(''); setKey(crypto.randomUUID())
  }

  function addCard() {
    if (!orderQueryValid || !selected) { setError('請先從選單確認正式訂單'); return }
    const id = chosenCatalogId
    const count = Number(quantity)
    if (!id || !Number.isInteger(count) || count < 1) { setError('請選擇卡面並填寫正整數數量'); return }
    if (total + count > Math.min(remaining, DRAW_RESULT_MAX_CARDS)) { setError('所選數量超過剩餘抽數或單次 1,000 張上限'); return }
    setQuantities(current => ({ ...current, [id]: (current[id] ?? 0) + count })); setError('')
  }
  function applyCsv() {
    try {
      if (!orderQueryValid || !selected) throw new Error('請先從選單確認正式訂單')
      const parsed = parseDrawResultCsv(csv, orderId, batchCatalog)
      if (parsed.reduce((sum, item) => sum + item.quantity, 0) > remaining) throw new Error('CSV 張數超過剩餘可登錄抽數')
      setQuantities(Object.fromEntries(parsed.map(item => [item.catalog_id, item.quantity]))); setError('')
      setMessage('CSV 已套用到選取清單，確認後再儲存草稿。')
    } catch (err) { setError(err instanceof Error ? err.message : 'CSV 格式不正確') }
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
      setPending(null); setQuantities({}); setCsv(''); setKey(crypto.randomUUID())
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
            <div className="draw-selection">
              <div className="draw-card-field"><label htmlFor="draw-catalog">卡面</label>
                <CatalogCardSelect key={orderId} id="draw-catalog" cards={batchCatalog} value={chosenCatalogId} disabled={frozen || !orderQueryValid}
                  onChange={setCatalogId} onConfirm={() => quantityRef.current?.focus()} />
              </div>
              <label htmlFor="draw-quantity">張數<input ref={quantityRef} id="draw-quantity" className="adm-input" type="number" min={1} max={DRAW_RESULT_MAX_CARDS} step={1} value={quantity} onChange={e => setQuantity(e.target.value)} /></label>
              <button type="button" className="adm-button" disabled={!chosenCatalogId || remaining <= 0} onClick={addCard}>加入清單</button>
            </div>
            {!batchCatalog.length && <p>此訂單系列尚無卡面，請先準備對應圖鑑。</p>}
            <div className="admin-table-scroll"><table className="admin-table"><thead><tr><th>已選卡面</th><th>數量</th><th>操作</th></tr></thead>
              <tbody>{items.length ? items.map(item => <tr key={item.catalog_id}><td>{catalog.find(card => card.catalog_id === item.catalog_id) ? cardName(catalog.find(card => card.catalog_id === item.catalog_id)!) : '找不到卡面，請重新選取'}</td><td>{item.quantity}</td>
                <td><button type="button" onClick={() => setQuantities(current => { const next = { ...current }; delete next[item.catalog_id]; return next })}>移除</button></td></tr>) : <tr><td colSpan={3}>尚未選取卡面</td></tr>}</tbody></table></div>
            <details><summary>以 CSV 載入選取清單</summary>
              <p>一次處理目前選取的訂單，卡面使用完整官方卡號；相同卡號會合併數量。套用後取代目前清單，不會立即儲存。</p>
              <pre className="draw-csv-example">{`order_id,card_code,quantity\n${orderId},${batchCatalog.find(card => card.card_code)?.card_code ?? 'E1-01_PR'},1`}</pre>
              <label htmlFor="draw-csv">CSV 內容<textarea id="draw-csv" className="adm-input" rows={5} maxLength={65536} value={csv} onChange={e => setCsv(e.target.value)} /></label>
              <label htmlFor="draw-csv-file">或讀取 CSV 檔<input id="draw-csv-file" type="file" accept=".csv,text/csv" onChange={async e => {
                const file = e.target.files?.[0]; if (!file) return
                try { if (file.size > 65536) throw new Error('CSV 超過 64 KiB'); setCsv(await file.text()); setError('') }
                catch (err) { setError(err instanceof Error ? err.message : '無法讀取檔案') }
              }} /></label>
              <button type="button" className="adm-button secondary" onClick={applyCsv} disabled={!csv || !selected}>套用 CSV</button>
            </details>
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
          <p>{result.items.map(item => `${item.card_code ? `${item.card_code} · ` : ''}${item.catalog_name} × ${item.quantity}`).join('；')}</p>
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
        <div className="adm-actions"><button type="button" disabled={busy} onClick={() => setDialog(null)}>取消</button>
          <button type="submit" className="adm-button" disabled={busy}>{busy ? '處理中…' : dialog.action === 'publish' ? '確認發布' : '確認刪除草稿'}</button></div>
      </form>}
    </Modal>
  </section>
}
