/**
 * 卡面圖鑑 Mock（CARD_CATALOG 精簡版）
 * 之後改由 GET /api/catalog 取得；圖片可接官方圖鑑或自管 R2。
 */

import type { CardArtColor } from './cards'

export interface CatalogCardMock {
  catalog_id: string
  name: string
  emoji: string
  rarity: string
  color: CardArtColor
  series_number: number
  character_name: string
  outfit_name: string
  part: string
}

/** 沿用原型示範卡面（每種款式一筆） */
export const mockCatalog: CatalogCardMock[] = [
  {
    catalog_id: 'C001',
    name: '星宮莓・夢幻上衣',
    emoji: '🌸',
    rarity: 'PR',
    color: '',
    series_number: 1,
    character_name: '星宮莓',
    outfit_name: '夢幻',
    part: '上衣',
  },
  {
    catalog_id: 'C002',
    name: '霧矢葵・天空鞋',
    emoji: '💎',
    rarity: 'R',
    color: 'blue',
    series_number: 1,
    character_name: '霧矢葵',
    outfit_name: '天空',
    part: '鞋子',
  },
  {
    catalog_id: 'C003',
    name: '星宮莓・星光鞋',
    emoji: '✨',
    rarity: 'R',
    color: '',
    series_number: 1,
    character_name: '星宮莓',
    outfit_name: '星光',
    part: '鞋子',
  },
  {
    catalog_id: 'C004',
    name: '有栖川乙女・甜心裙',
    emoji: '🍬',
    rarity: 'R',
    color: 'purple',
    series_number: 2,
    character_name: '有栖川乙女',
    outfit_name: '甜心',
    part: '裙子',
  },
  {
    catalog_id: 'C005',
    name: '紫吹蘭・流星鞋',
    emoji: '⭐',
    rarity: 'PR',
    color: 'green',
    series_number: 2,
    character_name: '紫吹蘭',
    outfit_name: '流星',
    part: '鞋子',
  },
  {
    catalog_id: 'C006',
    name: '藤堂尤里卡・夜曲上衣',
    emoji: '🦇',
    rarity: 'R',
    color: 'purple',
    series_number: 2,
    character_name: '藤堂尤里卡',
    outfit_name: '夜曲',
    part: '上衣',
  },
  {
    catalog_id: 'C007',
    name: '霧矢葵・學園裙',
    emoji: '🎀',
    rarity: 'N',
    color: 'blue',
    series_number: 2,
    character_name: '霧矢葵',
    outfit_name: '學園',
    part: '裙子',
  },
  {
    catalog_id: 'C008',
    name: '紫吹蘭・薔薇上衣',
    emoji: '🌹',
    rarity: 'PR',
    color: '',
    series_number: 1,
    character_name: '紫吹蘭',
    outfit_name: '薔薇',
    part: '上衣',
  },
  {
    catalog_id: 'C009',
    name: '星宮莓・彩虹鞋',
    emoji: '🌈',
    rarity: 'PR',
    color: 'blue',
    series_number: 3,
    character_name: '星宮莓',
    outfit_name: '彩虹',
    part: '鞋子',
  },
  {
    catalog_id: 'C010',
    name: '大空明・飛行上衣',
    emoji: '✈️',
    rarity: 'R',
    color: 'green',
    series_number: 4,
    character_name: '大空明',
    outfit_name: '飛行',
    part: '上衣',
  },
]
