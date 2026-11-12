/** 代抽批次開放狀態（Phase 1 簡化版） */
export type DrawBatchStatus = 'Open' | 'Closed' | 'Cancelled'

/**
 * 代抽批次（與未來 DRAW_BATCHES 欄位對齊的精簡型別）
 * 正式 Schema 可能再補充；此處供 API / Mock 共用。
 */
export interface DrawBatch {
  id: string
  name: string
  /** 對應卡片系列（第幾彈） */
  series_number: number
  /** 每個計價單位的抽數，例如 10 */
  unit_draw_count: number
  /** 每個計價單位價格（NT$） */
  unit_price: number
  status: DrawBatchStatus
  order_open_at: string | null
  order_close_at: string | null
  /** 交換開放期間直接放在批次上（不另建 EXCHANGE_WINDOWS） */
  exchange_open_at: string | null
  exchange_close_at: string | null
  description: string | null
}

export interface DrawBatchListResponse {
  batches: DrawBatch[]
}
