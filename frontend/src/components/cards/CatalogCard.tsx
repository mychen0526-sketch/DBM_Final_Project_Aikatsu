import { useState } from 'react'

interface CatalogCardProps {
  catalogId: string
  cardCode?: string | null
  name: string
  rarity: string
  imageUrl?: string | null
  sourceUrl?: string | null
  seriesNumber: number
  characterName?: string
  part?: string
}

/** 卡面圖鑑用：每種款式一張，不是實體卡 */
export function CatalogCard({
  catalogId,
  cardCode,
  name,
  rarity,
  imageUrl,
  sourceUrl,
  seriesNumber,
  characterName,
  part,
}: CatalogCardProps) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null)
  const showImage = !!imageUrl && imageUrl !== failedImageUrl

  return (
    <article className="collection-card">
      <div className={`cardart catalog-card-art${showImage ? ' has-image' : ''}`}>
        {imageUrl && showImage ? (
          <img
            className="catalog-card-image"
            src={imageUrl}
            alt={name}
            loading="lazy"
            onError={() => setFailedImageUrl(imageUrl)}
          />
        ) : (
          <div className="catalog-image-placeholder">
            <span aria-hidden>🃏</span>
            <small>暫無圖片</small>
          </div>
        )}
        <em>{rarity}</em>
      </div>
      <strong>{name}</strong>
      {cardCode ? <div className="catalog-card-code">官方卡號 {cardCode}</div> : null}
      <small>
        卡面 {catalogId} · 第 {seriesNumber} 彈
        {characterName ? ` · ${characterName}` : ''}
        {part ? ` · ${part}` : ''}
      </small>
      <div className="catalog-card-footer">
        <span className="chip catalogchip">📖 圖鑑款式</span>
        {sourceUrl ? (
          <a className="catalog-source-link" href={sourceUrl} target="_blank" rel="noreferrer">
            官方來源 ↗
          </a>
        ) : null}
      </div>
    </article>
  )
}
