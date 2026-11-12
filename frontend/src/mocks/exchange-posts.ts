/**
 * 交換廣場 Mock（EXCHANGE_POSTS / ITEMS 精簡版）
 * 公開貼文不鎖卡；正式申請另走 EXCHANGE_REQUESTS。
 */

export interface ExchangePostItemMock {
  emoji: string
  label: string
  catalog_id?: string
  quantity: number
}

export interface ExchangePostMock {
  id: number
  member_nickname: string
  avatar: string
  title: string
  series_number: number
  offer: ExchangePostItemMock[]
  want: ExchangePostItemMock[]
  relative_time: string
}

export const mockExchangePosts: ExchangePostMock[] = [
  {
    id: 1,
    member_nickname: '小葵的星光',
    avatar: '💙',
    title: '想換到草莓的 PR 卡！',
    series_number: 1,
    offer: [
      {
        emoji: '💎',
        label: '霧矢葵・天空鞋 ×1',
        catalog_id: 'C002',
        quantity: 1,
      },
    ],
    want: [
      {
        emoji: '🌸',
        label: '星宮莓・夢幻上衣 ×1',
        catalog_id: 'C001',
        quantity: 1,
      },
    ],
    relative_time: '12 分鐘前',
  },
  {
    id: 2,
    member_nickname: '蘭蘭推し',
    avatar: '🌹',
    title: '第 2 彈交換募集 ♡',
    series_number: 2,
    offer: [
      {
        emoji: '⭐',
        label: '紫吹蘭・流星鞋 ×1',
        catalog_id: 'C005',
        quantity: 1,
      },
      {
        emoji: '🎀',
        label: '霧矢葵・學園裙 ×1',
        catalog_id: 'C007',
        quantity: 1,
      },
    ],
    want: [
      {
        emoji: '🍬',
        label: '有栖川乙女・甜心裙 ×1',
        catalog_id: 'C004',
        quantity: 1,
      },
    ],
    relative_time: '35 分鐘前',
  },
  {
    id: 3,
    member_nickname: '愛心甜點屋',
    avatar: '🍮',
    title: '找星光鞋！多款可交換',
    series_number: 1,
    offer: [
      {
        emoji: '🍬',
        label: '有栖川乙女・甜心裙 ×2',
        catalog_id: 'C004',
        quantity: 2,
      },
    ],
    want: [
      {
        emoji: '✨',
        label: '星宮莓・星光鞋 ×1',
        catalog_id: 'C003',
        quantity: 1,
      },
    ],
    relative_time: '1 小時前',
  },
  {
    id: 4,
    member_nickname: '晴空交換所',
    avatar: '🌈',
    title: '葵／蘭卡片交換',
    series_number: 2,
    offer: [
      {
        emoji: '🌹',
        label: '紫吹蘭・薔薇上衣 ×1',
        catalog_id: 'C008',
        quantity: 1,
      },
    ],
    want: [
      {
        emoji: '💎',
        label: '霧矢葵・天空鞋 ×1',
        catalog_id: 'C002',
        quantity: 1,
      },
    ],
    relative_time: '2 小時前',
  },
]
