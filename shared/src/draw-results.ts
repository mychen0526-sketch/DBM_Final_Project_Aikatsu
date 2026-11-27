import type { CardAttribute } from './catalog.js'

export const DRAW_RESULT_MAX_CARDS = 1000
export interface DrawResultItem { catalog_id: string; card_code: string | null; catalog_name: string; image_url: string | null; quantity: number }
export interface DrawResultCreateRequest {
  submission_key: string
  order_id: string
  drawn_at: string
  items: { catalog_id: string; quantity: number }[]
}
export interface AdminDrawResult {
  id: string
  order_id: string
  member_id: string
  member_nickname: string
  batch_name: string
  drawn_at: string
  published_at: string | null
  status: 'Draft' | 'Published'
  card_count: number
  items: DrawResultItem[]
}
export interface DrawResultListResponse { results: AdminDrawResult[] }
export interface DrawResultCreateResponse { result: AdminDrawResult }
export interface DrawResultPublishResponse {
  result_id: string; order_id: string; published: true; created_cards: number; already_published: boolean
}
export type CardExchangeStatus = 'Available' | 'Locked' | 'Exchanged'
export interface CardInstance {
  id: string; catalog_id: string; card_code: string | null; result_id: string
  name: string; character_name: string; rarity: string; part: string
  attribute: CardAttribute | null
  /** 品牌。沒有官方品牌時為「無品牌」。 */
  brand: string
  image_url: string | null
  series_number: number
  series_description: string | null
  batch_id: string; batch_name: string; exchange_status: CardExchangeStatus
  /** 這張卡有一筆狀態為已出貨的出貨單。待出貨與已取消不算。 */
  shipped: boolean
  original_owner_id: string; current_owner_id: string; acquired_at: string
  /** 已列入待出貨或已出貨的有效出貨單，不可再提供交換。 */
  in_active_shipment: boolean
}
export interface MyCardsResponse { cards: CardInstance[] }
