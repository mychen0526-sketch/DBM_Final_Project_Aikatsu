export type ShipmentStatus = 'Pending' | 'Shipped' | 'Cancelled'

export interface AdminAvailableCard {
  id: string
  member_id: string
  name: string
  rarity: string
  series_number: number
  batch_id: string
  order_id: string
}

export interface AdminAvailableCardsResponse {
  cards: AdminAvailableCard[]
}

export interface AdminShipment {
  id: string
  member_id: string
  member_nickname: string
  card_ids: string[]
  fee: number
  status: ShipmentStatus
  created_at: string
  shipped_at: string | null
  cancelled_at: string | null
  cancellation_reason: string | null
}

export interface AdminShipmentListResponse {
  shipments: AdminShipment[]
}

export interface AdminShipmentCreateRequest {
  member_id: string
  card_instance_ids: string[]
  international_shipping_fee: number
}

export interface AdminShipmentCancelRequest {
  cancellation_reason: string
}

export interface AdminShipmentStatusRequest {
  status: 'Shipped'
}

export interface AdminOrder {
  id: string
  member_id: string
  member_nickname: string
  batch_id: string
  draw_count: number
  drawn_count: number
  total_price: number
  status: 'Pending_Draw' | 'Drawing' | 'Completed'
}

export interface AdminOrderListResponse {
  orders: AdminOrder[]
}

export interface AdminOrderCreateRequest {
  member_id: string
  batch_id: string
  draw_count: number
  total_price: number
}

export interface AdminDrawResultCreateRequest {
  order_id: string
  drawn_at: string
  items: Array<{ catalog_id: string; quantity: number }>
}

export interface AdminDrawResultCreateResponse {
  id: string
  card_instance_ids: string[]
  published: boolean
}

export interface AdminDrawResult {
  id: string
  order_id: string
  drawn_at: string
  items: Array<{ catalog_id: string; quantity: number }>
  published: boolean
}

export interface AdminDrawResultListResponse {
  results: AdminDrawResult[]
}