export type OrderStatus = 'Pending_Draw' | 'Drawing' | 'Completed'

export interface OrderDrawResult {
  id: string
  drawn_at: string
  published: boolean
  items: { catalog_id: string; card_code: string | null; catalog_name: string; image_url: string | null; quantity: number }[]
}

export interface FormalOrder {
  id: string
  batch_id: string
  batch_name: string
  series_number: number
  draw_count: number
  drawn_count: number
  total_price: number
  unit_price_snapshot: number
  status: OrderStatus
  created_at: string
  source_application_id: string | null
  /** 只回傳已發布的結果。 */
  results: OrderDrawResult[]
}

export interface AdminOrder extends FormalOrder {
  member_id: string; member_nickname: string
  /** 含未發布草稿的已登錄張數，用於計算剩餘可登錄抽數。 */
  recorded_count: number
  created_by_admin_id: string | null
}
export interface ManualOrderCreateResponse { order: AdminOrder; already_created: boolean }
export interface OrderListResponse { orders: FormalOrder[] }
export interface AdminOrderListResponse { orders: AdminOrder[] }

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  Pending_Draw: '待抽', Drawing: '抽取中', Completed: '抽取完成',
}
