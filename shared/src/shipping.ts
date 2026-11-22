export type ShipmentStatus = 'Pending' | 'Shipped' | 'Cancelled'

export const MAX_SHIPPING_FEE = 2147483647

export const SHIPMENT_STATUS_LABEL: Record<ShipmentStatus, string> = {
  Pending: '待出貨',
  Shipped: '已出貨',
  Cancelled: '已取消',
}

export interface ShippingSettings {
  fee_per_card: number
}

export interface MemberShipmentItem {
  card_instance_id: string
  name: string
  rarity: string
  series_number: number
  image_url: string | null
}

export interface MemberShipment {
  id: string
  status: ShipmentStatus
  created_at: string
  shipped_at: string | null
  cancelled_at: string | null
  cancellation_reason: string | null
  international_shipping_fee: number
  items: MemberShipmentItem[]
}

export interface MemberShipmentListResponse {
  shipments: MemberShipment[]
}

export interface AdminAvailableCard {
  id: string
  member_id: string
  name: string
  rarity: string
  image_url: string | null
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
  expected_fee_per_card: number
}

export interface AdminShipmentCancelRequest {
  cancellation_reason: string
}

export interface AdminShipmentStatusRequest {
  status: 'Shipped'
}
