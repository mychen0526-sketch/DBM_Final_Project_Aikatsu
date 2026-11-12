/**
 * 出貨紀錄 Mock（SHIPMENTS + SHIPMENT_ITEMS 精簡版）
 * 之後改由 GET /api/me/shipments 取得。
 */

export type ShipmentStatus = 'Pending' | 'Shipped' | 'Cancelled'

export interface ShipmentItemMock {
  card_instance_id: string
  name: string
  emoji: string
  rarity: string
  series_number: number
}

export interface ShipmentMock {
  id: string
  status: ShipmentStatus
  created_at: string
  shipped_at: string | null
  cancelled_at: string | null
  cancellation_reason: string | null
  international_shipping_fee: number
  items: ShipmentItemMock[]
}

export const SHIPMENT_STATUS_LABEL: Record<ShipmentStatus, string> = {
  Pending: '待出貨',
  Shipped: '已出貨',
  Cancelled: '已取消',
}

export const mockMyShipments: ShipmentMock[] = [
  {
    id: 'S003',
    status: 'Pending',
    created_at: '2026-11-08T14:20:00+08:00',
    shipped_at: null,
    cancelled_at: null,
    cancellation_reason: null,
    international_shipping_fee: 120,
    items: [
      {
        card_instance_id: 'I007',
        name: '星宮莓・彩虹鞋',
        emoji: '🌈',
        rarity: 'PR',
        series_number: 3,
      },
      {
        card_instance_id: 'I003',
        name: '霧矢葵・天空鞋',
        emoji: '💎',
        rarity: 'R',
        series_number: 1,
      },
    ],
  },
  {
    id: 'S002',
    status: 'Shipped',
    created_at: '2026-10-20T11:05:00+08:00',
    shipped_at: '2026-10-22T16:40:00+08:00',
    cancelled_at: null,
    cancellation_reason: null,
    international_shipping_fee: 180,
    items: [
      {
        card_instance_id: 'I021',
        name: '星宮莓・夢幻上衣',
        emoji: '🌸',
        rarity: 'PR',
        series_number: 1,
      },
      {
        card_instance_id: 'I022',
        name: '有栖川乙女・甜心裙',
        emoji: '🍬',
        rarity: 'R',
        series_number: 2,
      },
      {
        card_instance_id: 'I023',
        name: '紫吹蘭・流星鞋',
        emoji: '⭐',
        rarity: 'PR',
        series_number: 2,
      },
    ],
  },
  {
    id: 'S001',
    status: 'Cancelled',
    created_at: '2026-10-14T09:30:00+08:00',
    shipped_at: null,
    cancelled_at: '2026-10-15T10:12:00+08:00',
    cancellation_reason: '出貨卡片選取有誤，已重新建立',
    international_shipping_fee: 80,
    items: [
      {
        card_instance_id: 'I021',
        name: '星宮莓・夢幻上衣',
        emoji: '🌸',
        rarity: 'PR',
        series_number: 1,
      },
      {
        card_instance_id: 'I022',
        name: '有栖川乙女・甜心裙',
        emoji: '🍬',
        rarity: 'R',
        series_number: 2,
      },
    ],
  },
]
