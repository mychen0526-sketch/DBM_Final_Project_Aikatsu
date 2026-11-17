/** 一種卡面款式 */
export interface CatalogCard {
  catalog_id: string
  series_number: number
  character_name: string
  rarity: string
  outfit_name: string
  part: string
  image_url: string | null
}

/** 圖鑑列表的回傳資料 */
export interface CatalogListResponse {
  cards: CatalogCard[]
}
