import type { CardArtColor, CardExchangeStatus } from '../../mocks/cards'
import { EXCHANGE_STATUS_LABEL } from '../../mocks/cards'

interface CollectionCardProps {
  id: string
  name: string
  emoji: string
  rarity: string
  color?: CardArtColor
  seriesNumber: number
  exchangeStatus: CardExchangeStatus
  catalogId?: string
}

export function CollectionCard({
  id,
  name,
  emoji,
  rarity,
  color = '',
  seriesNumber,
  exchangeStatus,
  catalogId,
}: CollectionCardProps) {
  const chipClass =
    exchangeStatus === 'Locked'
      ? 'chip locked'
      : exchangeStatus === 'Exchanged'
        ? 'chip exchanged'
        : 'chip'

  return (
    <article className="collection-card">
      <div className={`cardart ${color}`.trim()}>
        <span aria-hidden>{emoji}</span>
        <em>{rarity}</em>
      </div>
      <strong>{name}</strong>
      <small>
        實體編號 {id}
        {catalogId ? ` · 卡面 ${catalogId}` : ''} · 第 {seriesNumber} 彈
      </small>
      <br />
      <span className={chipClass}>{EXCHANGE_STATUS_LABEL[exchangeStatus]}</span>
    </article>
  )
}
