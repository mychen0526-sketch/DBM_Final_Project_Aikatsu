import { useState } from 'react'
import type { CardAttribute, CardExchangeStatus } from '@yuto-aikatsu/shared'
import type { CardArtColor } from '../../mocks/cards'
import { EXCHANGE_STATUS_LABEL } from '../../mocks/cards'
import { ATTRIBUTE_META } from '../../styles/siteTheme'

interface CollectionCardProps {
  id: string
  name: string
  emoji?: string
  imageUrl?: string | null
  cardCode?: string | null
  rarity: string
  attribute?: CardAttribute | null
  brand?: string
  color?: CardArtColor
  seriesNumber: number
  seriesLabel?: string | null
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
  attribute,
  brand,
  color = '',
  seriesNumber,
  seriesLabel,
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
  const seriesText = seriesLabel?.trim() || `第 ${seriesNumber} 彈`

  return (
    <article className="collection-card">
      <div className={`cardart owned-card-art${imageUrl && failedImage !== imageUrl ? ' has-image' : ''} ${color}`.trim()}>
        {imageUrl && failedImage !== imageUrl ? (
          <img
            className="owned-card-image"
            src={imageUrl}
            alt={name}
            loading="lazy"
            onError={() => setFailedImage(imageUrl)}
          />
        ) : (
          <span aria-hidden>{emoji}</span>
        )}
        <em>{rarity}</em>
      </div>
      <strong>{name}</strong>
      {cardCode ? <small>官方卡號 {cardCode}</small> : null}
      <small>
        實體編號 {id}
        {catalogId ? ` · 卡面 ${catalogId}` : ''} · {seriesText}
        {attribute ? ` · ${ATTRIBUTE_META[attribute].labelEn}` : ''}
        {brand ? ` · ${brand}` : ''}
      </small>
      <div className="catalog-card-footer">
        <span className={chipClass}>{EXCHANGE_STATUS_LABEL[exchangeStatus]}</span>
        {brand ? <span className="chip catalogchip">{brand}</span> : null}
        {attribute ? (
          <span className={`chip catalog-attr catalog-attr-${attribute}`}>
            {ATTRIBUTE_META[attribute].label}
          </span>
        ) : null}
      </div>
    </article>
  )
}
