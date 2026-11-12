import type { CardArtColor } from '../../mocks/cards'

interface CatalogCardProps {
  catalogId: string
  name: string
  emoji: string
  rarity: string
  color?: CardArtColor
  seriesNumber: number
  characterName?: string
  part?: string
}

/** 卡面圖鑑用：每種款式一張，不是實體卡 */
export function CatalogCard({
  catalogId,
  name,
  emoji,
  rarity,
  color = '',
  seriesNumber,
  characterName,
  part,
}: CatalogCardProps) {
  return (
    <article className="collection-card">
      <div className={`cardart ${color}`.trim()}>
        <span aria-hidden>{emoji}</span>
        <em>{rarity}</em>
      </div>
      <strong>{name}</strong>
      <small>
        卡面 {catalogId} · 第 {seriesNumber} 彈
        {characterName ? ` · ${characterName}` : ''}
        {part ? ` · ${part}` : ''}
      </small>
      <br />
      <span className="chip catalogchip">📖 圖鑑款式</span>
    </article>
  )
}
