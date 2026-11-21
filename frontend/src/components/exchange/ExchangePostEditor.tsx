import { useEffect, useState, type FormEvent } from 'react'
import type { CatalogCard, CardInstance, ExchangePost, ExchangePostInput, ExchangePostInputItem } from '@yuto-aikatsu/shared'
import { ContactUrlError, normalizeContactUrl } from '@yuto-aikatsu/shared'
import { Modal } from '../common/Modal'
import {ExchangeCardSelect} from './ExchangeCardSelect'

export function ExchangePostEditor({ post, cards, ownedCards, defaultContactUrl, onSave, onClose }: {
  post?: ExchangePost; cards: CatalogCard[]; ownedCards: CardInstance[]; defaultContactUrl: string
  onSave: (input: ExchangePostInput, id?: string) => Promise<void>; onClose: () => void
}) {
  const [title, setTitle] = useState(post?.title ?? '')
  const [description, setDescription] = useState(post?.description ?? '')
  const [shareContact, setShareContact] = useState(post?.contact_mode === 'link')
  const [contactUrl, setContactUrl] = useState(post?.contact_mode === 'link' ? post.contact_url ?? '' : defaultContactUrl)
  const [privateMode, setPrivateMode] = useState<'comment' | 'request'>(post?.contact_mode === 'comment' ? 'comment' : 'request')
  const [offer, setOffer] = useState<ExchangePostInputItem[]>(() => post?.offer.map(({ catalog_id, quantity }) => ({ catalog_id, quantity })) ?? [])
  const [want, setWant] = useState<ExchangePostInputItem[]>(() => post?.want.map(({ catalog_id, quantity }) => ({ catalog_id, quantity })) ?? [])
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
    if ([...offer, ...want].some((item) => !item.catalog_id)) { setError('有卡片還沒選好，請選取或移除那一列'); return }
    if (want.some(item=>!cards.some(card=>card.catalog_id===item.catalog_id))) { setError('請從想求選單選取有效的卡面'); return }
    if (!validOffer) { setError('請從持有卡片選擇想出卡面，數量不能超過可提供張數'); return }
    if ([offer, want].some((items) => new Set(items.map((item) => item.catalog_id)).size !== items.length)) {
      setError('同一側不能重複選擇卡面，請改用數量欄位'); return
    }
    let contact_url: string | null = null
    if (shareContact) {
      try { contact_url = normalizeContactUrl(contactUrl, true) }
      catch (err) { setError(err instanceof ContactUrlError ? err.message : '聯絡連結格式不正確'); return }
    }
    setBusy(true)
    try { await onSave({
      title: title.trim(), description: description.trim(), offer, want,
      contact_mode: shareContact ? 'link' : privateMode, contact_url,
    }, post?.id) }
    catch (err) { setError(err instanceof Error ? err.message : '儲存失敗，請重試') }
    finally { setBusy(false) }
  }
  function renderItems(label: string, items: ExchangePostInputItem[], setItems: (items: ExchangePostInputItem[]) => void, isOffer = false) {
    const source = isOffer ? cards.filter((card) => counts.has(card.catalog_id)) : cards
    return <fieldset className="exchange-item-fieldset" disabled={busy}>
      <legend>{label}</legend>
      <p className="note exchange-item-hint">{isOffer ? '可不選。要標的話，從自己原始抽得、未鎖定且未列入有效出貨單的卡片選。' : '可不選。要標的話，從圖鑑選你想找的款式。'}</p>
      {items.map((item, index) => <div className="exchange-item-row" key={index}>
        <div className="exchange-item-card-field"><span className="exchange-item-label">卡面</span>
          <ExchangeCardSelect label={`${label}卡面 ${index + 1}`} disabled={busy} value={item.catalog_id}
            cards={source.filter(card=>card.catalog_id===item.catalog_id||!items.some((row,i)=>i!==index&&row.catalog_id===card.catalog_id))}
            counts={isOffer?counts:undefined}
            onChange={catalogId=>setItems(items.map((row,i)=>i===index?{...row,catalog_id:catalogId,quantity:isOffer?Math.max(1,Math.min(row.quantity,counts.get(catalogId)??1)):row.quantity}:row))}/>
        </div>
        <label>數量<input className="field" aria-label={`${label}數量 ${index + 1}`} type="number" required min={1} max={isOffer && item.catalog_id ? Math.min(999, counts.get(item.catalog_id) ?? 0) : 999} step={1}
          value={item.quantity || ''} onChange={(e) => setItems(items.map((row, i) => i === index ? { ...row, quantity: Number(e.target.value) } : row))} /></label>
        <button type="button" className="btn outline" aria-label={`移除${label} ${index + 1}`}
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
      <p className="note">選卡可以不填。選了只是讓大家看懂你有什麼、想要什麼，其他條件寫在說明裡就好。刊登不會鎖定卡片。</p>
      <label>標題<input className="field" autoFocus required maxLength={200} value={title} disabled={busy} onChange={(e) => setTitle(e.target.value)} /></label>
      <label>說明<textarea className="field" maxLength={1000} rows={3} value={description} disabled={busy} onChange={(e) => setDescription(e.target.value)} /></label>
      {renderItems('想出', offer, setOffer, true)}
      {renderItems('想求', want, setWant)}
      <fieldset className="exchange-item-fieldset" disabled={busy}>
        <legend>聯絡方式</legend>
        <label className="exchange-contact-choice"><input type="checkbox" checked={shareContact} onChange={(e) => setShareContact(e.target.checked)} /> 願意把聯絡連結提供給其他會員</label>
        {shareContact ? <>
          <label>聯絡連結<input className="field" type="text" inputMode="url" required maxLength={500} value={contactUrl} placeholder="例如 Facebook 個人頁網址" onChange={(e) => setContactUrl(e.target.value)} /></label>
          <p className="note">預設是註冊時填寫的連結，這則貼文可以改成要公開的網址。</p>
        </> : <>
          <label className="exchange-contact-choice"><input type="radio" name="exchange-contact-mode" checked={privateMode === 'comment'} onChange={() => setPrivateMode('comment')} /> 請留言</label>
          <label className="exchange-contact-choice"><input type="radio" name="exchange-contact-mode" checked={privateMode === 'request'} onChange={() => setPrivateMode('request')} /> 請直接發起交換申請</label>
          <p className="note">選擇「請留言」時，其他會員可以在這則貼文底下留言。正式交換仍要另外發起申請。</p>
        </>}
      </fieldset>
      {ownedCards.length === 0 && <p className="info">目前沒有可標成「想出」的持有卡片，仍可以直接發布，把想交換的內容寫在說明裡。</p>}
      {error && <p role="alert" className="exchange-error">{error}</p>}
      <div className="actions"><button type="button" className="btn outline" disabled={busy} onClick={onClose}>取消</button>
        <button type="submit" className="btn primary" disabled={busy}>{busy ? '儲存中…' : post ? '儲存修改' : '發布貼文'}</button></div>
    </form>
  </Modal>
}
