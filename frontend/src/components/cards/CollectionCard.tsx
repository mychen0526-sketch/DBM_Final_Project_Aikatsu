import { useState } from 'react'
import type { CardArtColor } from '../../mocks/cards'
import type { CardExchangeStatus } from '@yuto-aikatsu/shared'
import { EXCHANGE_STATUS_LABEL } from '../../mocks/cards'

interface CollectionCardProps {
  id: string
  name: string
  emoji?: string
  imageUrl?: string | null
  cardCode?: string | null
  rarity: string
  color?: CardArtColor
  seriesNumber: number
  exchangeStatus: CardExchangeStatus
  catalogId?: string
}

export function CollectionCard({
  id,
  name,
  emoji = '🃏',
  imageUrl,
  cardCode,
  rarity,
  color = '',
  seriesNumber,
  exchangeStatus,
  catalogId,
}: CollectionCardProps) {
  const [failedImage, setFailedImage] = useState<string | null>(null)
  const chipClass =
    exchangeStatus === 'Locked'
      ? 'chip locked'
      : exchangeStatus === 'Exchanged'
        ? 'chip exchanged'
        : 'chip'

  return (
    <article className="collection-card">
      <div className={`cardart owned-card-art ${color}`.trim()}>
        {imageUrl && failedImage !== imageUrl ? <img className="owned-card-image" src={imageUrl} alt={name} loading="lazy" onError={() => setFailedImage(imageUrl)} /> : <span aria-hidden>{emoji}</span>}
        <em>{rarity}</em>
      </div>
      <strong>{name}</strong>
      {cardCode && <small>官方卡號 {cardCode}</small>}
      <small>
        實體編號 {id}
        {catalogId ? ` · 卡面 ${catalogId}` : ''} · 第 {seriesNumber} 彈
      </small>
      <br />
      <span className={chipClass}>{EXCHANGE_STATUS_LABEL[exchangeStatus]}</span>
    </article>
  )
}
