/** 偶像學園四屬性（對應官方カードタイプ） */
export type CardAttribute = 'cute' | 'cool' | 'sexy' | 'pop'

/** 一種卡面款式 */
export interface CatalogCard {
  catalog_id: string
  /** 官方卡號；手動建立且尚未對照來源的卡面可為 null。 */
  card_code: string | null
  series_number: number
  character_name: string
  rarity: string
  outfit_name: string
  part: string
  /** 屬性；尚未回填的舊資料可為 null。 */
  attribute: CardAttribute | null
  /** 品牌。沒有官方品牌時為「無品牌」，不可為空。 */
  brand: string
  image_url: string | null
  source_url: string | null
}

/** 圖鑑列表的回傳資料 */
export interface CatalogListResponse {
  cards: CatalogCard[]
}

/** 臨時校正頁可改的卡面欄位。官方卡號與圖片網址不在此更新。 */
export interface CatalogCardUpdateRequest {
  series_number: number
  character_name: string
  rarity: string
  outfit_name: string
  part: string
  attribute: CardAttribute | null
  brand: string
}

export interface CatalogCardUpdateResponse {
  card: CatalogCard
}
