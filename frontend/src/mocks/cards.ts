/**
 * 我的卡片 Mock（CARD_INSTANCES 精簡版）
 * 之後改由 GET /api/me/cards 取得。
 */

export type CardExchangeStatus = 'Available' | 'Locked' | 'Exchanged'

export type CardArtColor = '' | 'purple' | 'blue' | 'green'

export interface CardInstanceMock {
  id: string
  catalog_id: string
  name: string
  emoji: string
  rarity: string
  color: CardArtColor
  series_number: number
  exchange_status: CardExchangeStatus
  /** 所屬原始批次（顯示用） */
  batch_id?: string
}

export const EXCHANGE_STATUS_LABEL: Record<CardExchangeStatus, string> = {
  Available: '✓ 可交換',
  Locked: '🔒 交換申請中',
  Exchanged: '✧ 已交換',
}

/** 沿用原型 mine 示範資料，並補上第 3 彈一例 */
export const mockMyCards: CardInstanceMock[] = [
  {
    id: 'I001',
    catalog_id: 'C001',
    name: '星宮莓・夢幻上衣',
    emoji: '🌸',
    rarity: 'PR',
    color: '',
    series_number: 1,
    exchange_status: 'Available',
    batch_id: 'B001',
  },
  {
    id: 'I002',
    catalog_id: 'C001',
    name: '星宮莓・夢幻上衣',
    emoji: '🌸',
    rarity: 'PR',
    color: '',
    series_number: 1,
    exchange_status: 'Available',
    batch_id: 'B001',
  },
  {
    id: 'I003',
    catalog_id: 'C002',
    name: '霧矢葵・天空鞋',
    emoji: '💎',
    rarity: 'R',
    color: 'blue',
    series_number: 1,
    exchange_status: 'Available',
    batch_id: 'B001',
  },
  {
    id: 'I004',
    catalog_id: 'C004',
    name: '有栖川乙女・甜心裙',
    emoji: '🍬',
    rarity: 'R',
    color: 'purple',
    series_number: 2,
    exchange_status: 'Available',
    batch_id: 'B002',
  },
  {
    id: 'I005',
    catalog_id: 'C005',
    name: '紫吹蘭・流星鞋',
    emoji: '⭐',
    rarity: 'PR',
    color: 'green',
    series_number: 2,
    exchange_status: 'Locked',
    batch_id: 'B002',
  },
  {
    id: 'I006',
    catalog_id: 'C006',
    name: '藤堂尤里卡・夜曲上衣',
    emoji: '🦇',
    rarity: 'R',
    color: 'purple',
    series_number: 2,
    exchange_status: 'Exchanged',
    batch_id: 'B002',
  },
  {
    id: 'I007',
    catalog_id: 'C009',
    name: '星宮莓・彩虹鞋',
    emoji: '🌈',
    rarity: 'PR',
    color: 'blue',
    series_number: 3,
    exchange_status: 'Available',
    batch_id: 'B003',
  },
]

export function countByCatalog(cards: CardInstanceMock[]) {
  const map = new Map<
    string,
    { catalog_id: string; name: string; count: number }
  >()
  for (const card of cards) {
    const prev = map.get(card.catalog_id)
    if (prev) prev.count += 1
    else {
      map.set(card.catalog_id, {
        catalog_id: card.catalog_id,
        name: card.name,
        count: 1,
      })
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count)
}
