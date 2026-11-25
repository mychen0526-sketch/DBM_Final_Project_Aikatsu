/** 代抽批次狀態（對齊 DB CHECK） */
export type DrawBatchStatus =
  | 'Scheduled'
  | 'Open'
  | 'Closed'
  | 'Cancelled'

/**
 * 代抽批次（API 回應）
 * DB 欄位 open_at／exchange_start_at 等在 repository 對應到此命名。
 *
 * 可下單期間＝申請開放期間（order_open_at～order_close_at）。
 * `status` 由期間推導寫入（Cancelled 除外）；判斷能否下單請用 isDrawBatchOrderOpen。
 */
export interface DrawBatch {
  id: string
  name: string
  /** 對應 card_series，格式 S001 */
  series_id: string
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

/** 新增代抽批次（status 可由期間自動推導，不必手動帶） */
export interface DrawBatchCreateRequest {
  name: string
  /** 已存在的系列。有帶時以這個為準。 */
  series_id?: string
  /** 未帶 series_id、也沒有 new_series_name 時必填，而且該彈數必須已經有系列。 */
  series_number?: number
  /** 有填時改為建立新系列，並用這個名稱當系列名稱。不會沿用批次名稱。 */
  new_series_name?: string
  unit_draw_count: number
  unit_price: number
  /** 若省略則依開放期間推導；僅 Cancelled 需明確指定 */
  status?: DrawBatchStatus
  order_open_at: string
  order_close_at?: string | null
  exchange_open_at?: string | null
  exchange_close_at?: string | null
  description?: string | null
}

/** 更新代抽批次（部分欄位） */
export interface DrawBatchUpdateRequest {
  name?: string
  series_id?: string
  series_number?: number
  unit_draw_count?: number
  unit_price?: number
  status?: DrawBatchStatus
  order_open_at?: string
  order_close_at?: string | null
  exchange_open_at?: string | null
  exchange_close_at?: string | null
  description?: string | null
}

export interface DrawBatchStatusUpdateRequest {
  status: DrawBatchStatus
}

/** 依開放期間推導營運狀態（不處理 Cancelled） */
export function deriveDrawBatchStatus(
  orderOpenAt: string | null | undefined,
  orderCloseAt: string | null | undefined,
  now: Date = new Date(),
): Exclude<DrawBatchStatus, 'Cancelled'> {
  if (!orderOpenAt) return 'Closed'
  const openMs = new Date(orderOpenAt).getTime()
  if (Number.isNaN(openMs)) return 'Closed'
  const nowMs = now.getTime()
  if (nowMs < openMs) return 'Scheduled'
  if (orderCloseAt) {
    const closeMs = new Date(orderCloseAt).getTime()
    if (!Number.isNaN(closeMs) && nowMs > closeMs) return 'Closed'
  }
  return 'Open'
}

/**
 * 是否允許會員下單：落在開放期間內，且非取消。
 * 開放期間＝允許下單期間（不以獨立 Open 開關為準）。
 */
export function isDrawBatchOrderOpen(
  batch: Pick<
    DrawBatch,
    'status' | 'order_open_at' | 'order_close_at'
  >,
  now: Date = new Date(),
): boolean {
  if (batch.status === 'Cancelled') return false
  return (
    deriveDrawBatchStatus(batch.order_open_at, batch.order_close_at, now) ===
    'Open'
  )
}

export function drawBatchOrderAvailabilityLabel(
  batch: Pick<
    DrawBatch,
    'status' | 'order_open_at' | 'order_close_at'
  >,
  now: Date = new Date(),
): string {
  if (batch.status === 'Cancelled') return '已取消'
  const derived = deriveDrawBatchStatus(
    batch.order_open_at,
    batch.order_close_at,
    now,
  )
  if (derived === 'Open') return '開放中'
  if (derived === 'Scheduled') return '尚未開始'
  return '已截止'
}
