import { useEffect, useState, type FormEvent } from 'react'
import type { CatalogCard, CardInstance, ExchangePost, ExchangePostInput, ExchangePostInputItem } from '@yuto-aikatsu/shared'
import { Modal } from '../common/Modal'

export function ExchangePostEditor({ post, cards, ownedCards, onSave, onClose }: {
  post?: ExchangePost; cards: CatalogCard[]; ownedCards: CardInstance[]
  onSave: (input: ExchangePostInput, id?: string) => Promise<void>; onClose: () => void
}) {
  const [title, setTitle] = useState(post?.title ?? '')
  const [description, setDescription] = useState(post?.description ?? '')
  const [offer, setOffer] = useState<ExchangePostInputItem[]>(() => post?.offer.map(({ catalog_id, quantity }) => ({ catalog_id, quantity })) ?? [{ catalog_id: '', quantity: 1 }])
  const [want, setWant] = useState<ExchangePostInputItem[]>(() => post?.want.map(({ catalog_id, quantity }) => ({ catalog_id, quantity })) ?? [{ catalog_id: '', quantity: 1 }])
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const counts = new Map<string, number>()
  for (const card of ownedCards) counts.set(card.catalog_id, (counts.get(card.catalog_id) ?? 0) + 1)
  const validOffer = offer.every((item) => item.quantity >= 1 && item.quantity <= Math.min(999, counts.get(item.catalog_id) ?? 0))
  useEffect(() => {
    const handler = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [busy, onClose])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setError('')
    if (!title.trim()) { setError('請輸入貼文標題'); return }
    if (!validOffer) { setError('請從持有卡片選擇想出卡面，數量不能超過可提供張數'); return }
    if ([offer, want].some((items) => new Set(items.map((item) => item.catalog_id)).size !== items.length)) {
      setError('同一側不能重複選擇卡面，請改用數量欄位'); return
    }
    setBusy(true)
    try { await onSave({ title: title.trim(), description: description.trim(), offer, want }, post?.id) }
    catch (err) { setError(err instanceof Error ? err.message : '儲存失敗，請重試') }
    finally { setBusy(false) }
  }
  function renderItems(label: string, items: ExchangePostInputItem[], setItems: (items: ExchangePostInputItem[]) => void, isOffer = false) {
    const q = search.trim().toLowerCase()
    const source = isOffer ? cards.filter((card) => counts.has(card.catalog_id)) : cards
    return <fieldset className="exchange-item-fieldset" disabled={busy}>
      <legend>{label}</legend>
      <p className="note exchange-item-hint">{isOffer ? '從我的持有卡片選擇，只顯示原始抽得且未鎖定的卡片。' : '從卡面圖鑑選擇想要的款式。'}</p>
      {items.map((item, index) => <div className="exchange-item-row" key={index}>
        <label>卡面
          <select className="field" required aria-label={`${label}卡面 ${index + 1}`} value={item.catalog_id}
            onChange={(e) => setItems(items.map((row, i) => i === index ? { ...row, catalog_id: e.target.value, quantity: isOffer ? Math.max(1, Math.min(row.quantity, counts.get(e.target.value) ?? 1)) : row.quantity } : row))}>
            <option value="">{isOffer ? '請選擇持有卡片' : '請選擇圖鑑卡面'}</option>
            {isOffer && item.catalog_id && !counts.has(item.catalog_id) && <option value={item.catalog_id} disabled>原卡片已無可提供數量，請重新選擇</option>}
            {source.filter((card) => card.catalog_id === item.catalog_id || !q ||
              `${card.card_code} ${card.character_name} ${card.outfit_name} ${card.part}`.toLowerCase().includes(q)).map((card) =>
              <option key={card.catalog_id} value={card.catalog_id} disabled={items.some((row, i) => i !== index && row.catalog_id === card.catalog_id)}>
                第 {card.series_number} 彈 · {card.card_code ?? card.catalog_id} · {card.character_name}・{card.outfit_name} {card.part} ({card.rarity}){isOffer ? ` · 可提供 ${counts.get(card.catalog_id)} 張` : ''}
              </option>)}
          </select>
        </label>
        <label>數量<input className="field" aria-label={`${label}數量 ${index + 1}`} type="number" required min={1} max={isOffer ? Math.min(999, counts.get(item.catalog_id) ?? 0) : 999} step={1}
          value={item.quantity || ''} onChange={(e) => setItems(items.map((row, i) => i === index ? { ...row, quantity: Number(e.target.value) } : row))} /></label>
        <button type="button" className="btn outline" disabled={items.length === 1} aria-label={`移除${label} ${index + 1}`}
          onClick={() => setItems(items.filter((_, i) => i !== index))}>移除</button>
      </div>)}
      <button type="button" className="btn soft" disabled={items.length >= 20 || (isOffer && items.length >= source.length)}
        onClick={() => setItems([...items, { catalog_id: '', quantity: 1 }])}>＋ 新增{label}卡片</button>
    </fieldset>
  }
  return <Modal open onClose={() => { if (!busy) onClose() }}>
    <form onSubmit={submit} className="exchange-post-editor" aria-label={post ? '編輯交換貼文' : '刊登交換貼文'}>
      <div className="modalhead"><h2>{post ? '編輯交換貼文' : '刊登交換貼文'}</h2>
        <button type="button" className="close" disabled={busy} onClick={onClose} aria-label="關閉">×</button></div>
      <p className="note">想出從持有卡片選擇，想求從圖鑑選擇。刊登不會鎖定卡片。</p>
      <label>標題<input className="field" autoFocus required maxLength={200} value={title} disabled={busy} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>說明<textarea className="field" maxLength={1000} rows={3} value={description} disabled={busy} onChange={(e) => setDescription(e.target.value)} /></label>
      <label>搜尋卡片<input className="field" type="search" value={search} disabled={busy} placeholder="輸入卡號、角色或服裝名稱" onChange={(e) => setSearch(e.target.value)} /></label>
      {renderItems('想出', offer, setOffer, true)}
      {renderItems('想求', want, setWant)}
      {ownedCards.length === 0 && <p className="info">目前沒有可提供的持有卡片，取得卡片後再來刊登吧。</p>}
      {error && <p role="alert" className="exchange-error">{error}</p>}
      <div className="actions"><button type="button" className="btn outline" disabled={busy} onClick={onClose}>取消</button>
        <button type="submit" className="btn primary" disabled={busy || cards.length === 0 || ownedCards.length === 0}>{busy ? '儲存中…' : post ? '儲存修改' : '發布貼文'}</button></div>
    </form>
  </Modal>
}
