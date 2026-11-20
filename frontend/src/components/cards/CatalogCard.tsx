import { useState } from 'react'
import type { CardAttribute } from '@yuto-aikatsu/shared'
import { ATTRIBUTE_META } from '../../styles/siteTheme'
import { Mark, type MarkName } from '../common/Mark'

interface CatalogCardProps {
  cardCode?: string | null
  name: string
  rarity: string
  attribute?: CardAttribute | null
  brand?: string
  imageUrl?: string | null
  sourceUrl?: string | null
  seriesNumber: number
  seriesLabel?: string
  characterName?: string
  part?: string
}

/** 卡面圖鑑用：每種款式一張，不是實體卡 */
export function CatalogCard({
  cardCode,
  name,
  rarity,
  attribute,
  brand,
  imageUrl,
  sourceUrl,
  seriesNumber,
  seriesLabel,
  characterName,
  part,
}: CatalogCardProps) {
  const [failedImageUrl, setFailedImageUrl] = useState<string | null>(null)
  const showImage = !!imageUrl && imageUrl !== failedImageUrl
  const attributeLabel = attribute ? ATTRIBUTE_META[attribute].labelEn : null
  const seriesText = seriesLabel?.trim() || `第 ${seriesNumber} 彈`
  const mark: MarkName = attribute === 'cool' ? 'b' : attribute === 'sexy' ? 'c' : attribute === 'pop' ? 'd' : 'a'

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
            <span aria-hidden><Mark name={mark} /></span>
            <small>暫無圖片</small>
          </div>
        )}
        <em>{rarity}</em>
      </div>
      <strong>{name}</strong>
      <div className="catalog-card-code">{cardCode ? `官方卡號 ${cardCode}` : '官方卡號尚未設定'}</div>
      <small>
        {seriesText}
        {attributeLabel ? ` · ${attributeLabel}` : ''}
        {brand ? ` · ${brand}` : ''}
        {characterName ? ` · ${characterName}` : ''}
        {part ? ` · ${part}` : ''}
      </small>
      <div className="catalog-card-footer">
        <span className="chip catalogchip"><Mark name="b" /> 圖鑑款式</span>
        {brand ? <span className="chip catalogchip">{brand}</span> : null}
        {attribute ? (
          <span className={`chip catalog-attr catalog-attr-${attribute}`}>
            {ATTRIBUTE_META[attribute].label}
          </span>
        ) : null}
        {sourceUrl ? (
          <a className="catalog-source-link" href={sourceUrl} target="_blank" rel="noreferrer">
            官方來源 ↗
          </a>
        ) : null}
      </div>
    </article>
  )
}
