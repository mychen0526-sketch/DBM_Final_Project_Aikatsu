/**
 * 管理員後台共用 Mock
 * 之後改由 /api/admin/* 取得。
 */

export type AdminApprovalStatus = 'Pending' | 'Approved' | 'Rejected'
export type AdminAccountStatus = 'Active' | 'Suspended' | 'Blacklisted'
export type AdminRole = 'Admin' | 'User'

export type AdminApplicationStatus =
  | 'Pending'
  | 'Approved'
  | 'Rejected'
  | 'Revision_Required'

export type AdminOrderStatus = 'Pending_Draw' | 'Drawing' | 'Completed'

export type AdminExchangeStatus =
  | 'Pending_Recipient'
  | 'Pending_Initiator'
  | 'Pending_Admin'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled'

export interface AdminMemberMock {
  id: string
  name: string
  nickname: string
  phone: string
  contact: string
  approval: AdminApprovalStatus
  account: AdminAccountStatus
  role: AdminRole
}

export interface AdminApplicationMock {
  id: string
  member_id: string
  member_nickname: string
  batch_id: string
  batch_name: string
  draw_count: number
  amount: number
  actual_amount: number
  transfer_last_five: string
  status: AdminApplicationStatus
  reason?: string
}

export interface AdminOrderMock {
  id: string
  member_id: string
  member_nickname: string
  batch_id: string
  draw_count: number
  drawn_count: number
  total_price: number
  status: AdminOrderStatus
  source: string
}

export interface AdminExchangeMock {
  id: string
  parties: string
  description: string
  status: AdminExchangeStatus
}

export type AdminShipmentStatus = 'Pending' | 'Shipped' | 'Cancelled'

export interface AdminShippingCardMock {
  id: string
  member_id: string
  catalog_id: string
  name: string
  emoji: string
  batch_id: string
  order_id: string
  locked: boolean
}

export interface AdminShipmentMock {
  id: string
  member_id: string
  member_nickname: string
  card_ids: string[]
  fee: number
  status: AdminShipmentStatus
  created_at: string
  cancellation_reason: string
}

/** 代抽批次（含申請／交換窗口；交換期間正式放在 DRAW_BATCHES） */
export interface AdminBatchMock {
  id: string
  name: string
  series_number: number
  unit_draw_count: number
  unit_price: number
  open: boolean
  open_at: string
  close_at: string
  exchange_start_at: string
  exchange_end_at: string
  detail: string
}

export interface AdminDrawItemMock {
  catalog_id: string
  quantity: number
}

export interface AdminDrawResultMock {
  id: string
  order_id: string
  drawn_at: string
  items: AdminDrawItemMock[]
  published: boolean
}

export const APPROVAL_LABEL: Record<AdminApprovalStatus, string> = {
  Pending: '待審核',
  Approved: '已通過',
  Rejected: '已拒絕',
}

export const ACCOUNT_LABEL: Record<AdminAccountStatus, string> = {
  Active: '正常',
  Suspended: '停權',
  Blacklisted: '黑名單',
}

export const APPLICATION_LABEL: Record<AdminApplicationStatus, string> = {
  Pending: '待審核',
  Approved: '已通過',
  Rejected: '已拒絕',
  Revision_Required: '待補正',
}

export const ORDER_LABEL: Record<AdminOrderStatus, string> = {
  Pending_Draw: '待抽',
  Drawing: '抽取中',
  Completed: '抽取完成',
}

export const mockAdminMembers: AdminMemberMock[] = [
  {
    id: 'M001',
    name: '林小櫻',
    nickname: '小櫻',
    phone: '0912-000-001',
    contact: 'https://example.com/a',
    approval: 'Approved',
    account: 'Active',
    role: 'Admin',
  },
  {
    id: 'M002',
    name: '陳小葵',
    nickname: '小葵的星光',
    phone: '0912-000-002',
    contact: '',
    approval: 'Approved',
    account: 'Active',
    role: 'User',
  },
  {
    id: 'M003',
    name: '王小蘭',
    nickname: '蘭蘭推し',
    phone: '0912-000-003',
    contact: '',
    approval: 'Pending',
    account: 'Active',
    role: 'User',
  },
  {
    id: 'M004',
    name: '李甜甜',
    nickname: '愛心甜點屋',
    phone: '0912-000-004',
    contact: '',
    approval: 'Approved',
    account: 'Active',
    role: 'User',
  },
  {
    id: 'M005',
    name: '張星光',
    nickname: '星光小熊',
    phone: '0912-000-005',
    contact: '',
    approval: 'Pending',
    account: 'Active',
    role: 'User',
  },
]

export const mockAdminApplications: AdminApplicationMock[] = [
  {
    id: 'APP002',
    member_id: 'M001',
    member_nickname: '小櫻',
    batch_id: 'B002',
    batch_name: '第 2 彈｜夢幻舞台',
    draw_count: 10,
    amount: 350,
    actual_amount: 350,
    transfer_last_five: '67890',
    status: 'Pending',
  },
  {
    id: 'APP003',
    member_id: 'M001',
    member_nickname: '小櫻',
    batch_id: 'B001',
    batch_name: '第 1 彈｜星光收藏',
    draw_count: 10,
    amount: 300,
    actual_amount: 280,
    transfer_last_five: '11111',
    status: 'Revision_Required',
    reason: '匯款金額與應付不符，請補正後五碼或金額說明。',
  },
]

export const mockAdminOrders: AdminOrderMock[] = [
  {
    id: 'O001',
    member_id: 'M002',
    member_nickname: '小葵的星光',
    batch_id: 'B001',
    draw_count: 20,
    drawn_count: 10,
    total_price: 600,
    status: 'Drawing',
    source: '示範歷史訂單',
  },
  {
    id: 'O002',
    member_id: 'M004',
    member_nickname: '愛心甜點屋',
    batch_id: 'B002',
    draw_count: 10,
    drawn_count: 10,
    total_price: 350,
    status: 'Completed',
    source: '示範歷史訂單',
  },
  {
    id: 'O003',
    member_id: 'M001',
    member_nickname: '小櫻',
    batch_id: 'B001',
    draw_count: 20,
    drawn_count: 0,
    total_price: 600,
    status: 'Pending_Draw',
    source: '示範歷史訂單',
  },
]

export const mockAdminExchanges: AdminExchangeMock[] = [
  {
    id: 'R001',
    parties: '小櫻 ↔ 蘭蘭推し',
    description: '紫吹蘭・流星鞋 ×1（等待對方選卡）',
    status: 'Pending_Recipient',
  },
  {
    id: 'R002',
    parties: '小櫻 ↔ 愛心甜點屋',
    description: '草莓夢幻上衣 ×1 ↔ 草莓星光鞋 ×1',
    status: 'Pending_Admin',
  },
]

export const SHIPMENT_STATUS_LABEL_ADMIN: Record<AdminShipmentStatus, string> =
  {
    Pending: '待出貨',
    Shipped: '已出貨',
    Cancelled: '已取消',
  }

/** 管理員可勾選的實體卡（示範） */
export const mockAdminShippingCards: AdminShippingCardMock[] = [
  {
    id: 'I021',
    member_id: 'M002',
    catalog_id: 'C001',
    name: '星宮莓・夢幻上衣',
    emoji: '🌸',
    batch_id: 'B001',
    order_id: 'O001',
    locked: false,
  },
  {
    id: 'I022',
    member_id: 'M002',
    catalog_id: 'C002',
    name: '霧矢葵・天空鞋',
    emoji: '💎',
    batch_id: 'B001',
    order_id: 'O001',
    locked: false,
  },
  {
    id: 'I023',
    member_id: 'M002',
    catalog_id: 'C001',
    name: '星宮莓・夢幻上衣',
    emoji: '🌸',
    batch_id: 'B001',
    order_id: 'O001',
    locked: false,
  },
  {
    id: 'I024',
    member_id: 'M002',
    catalog_id: 'C004',
    name: '有栖川乙女・甜心裙',
    emoji: '🍬',
    batch_id: 'B002',
    order_id: 'O002',
    locked: true,
  },
  {
    id: 'I031',
    member_id: 'M004',
    catalog_id: 'C005',
    name: '紫吹蘭・流星鞋',
    emoji: '⭐',
    batch_id: 'B002',
    order_id: 'O002',
    locked: false,
  },
  {
    id: 'I032',
    member_id: 'M004',
    catalog_id: 'C004',
    name: '有栖川乙女・甜心裙',
    emoji: '🍬',
    batch_id: 'B002',
    order_id: 'O002',
    locked: false,
  },
  {
    id: 'I041',
    member_id: 'M001',
    catalog_id: 'C003',
    name: '星宮莓・星光鞋',
    emoji: '✨',
    batch_id: 'B001',
    order_id: 'O003',
    locked: false,
  },
  {
    id: 'I042',
    member_id: 'M001',
    catalog_id: 'C008',
    name: '紫吹蘭・薔薇上衣',
    emoji: '🌹',
    batch_id: 'B001',
    order_id: 'O003',
    locked: false,
  },
]

export const mockAdminShipments: AdminShipmentMock[] = [
  {
    id: 'S001',
    member_id: 'M002',
    member_nickname: '小葵的星光',
    card_ids: ['I021', 'I022'],
    fee: 80,
    status: 'Pending',
    created_at: '2026-10-14',
    cancellation_reason: '',
  },
]

export const mockAdminBatches: AdminBatchMock[] = [
  {
    id: 'B001',
    name: '第 1 彈｜星光收藏',
    series_number: 1,
    unit_draw_count: 10,
    unit_price: 300,
    open: true,
    open_at: '2026-10-01T10:00',
    close_at: '2026-10-20T23:59',
    exchange_start_at: '2026-10-16T10:00',
    exchange_end_at: '2026-10-25T23:59',
    detail: '每 10 抽 NT$300 · 示範開放批次',
  },
  {
    id: 'B002',
    name: '第 2 彈｜夢幻舞台',
    series_number: 2,
    unit_draw_count: 10,
    unit_price: 350,
    open: true,
    open_at: '2026-10-05T10:00',
    close_at: '2026-10-28T23:59',
    exchange_start_at: '2026-10-18T10:00',
    exchange_end_at: '2026-10-30T23:59',
    detail: '每 10 抽 NT$350 · 示範開放批次',
  },
  {
    id: 'B003',
    name: '第 3 彈｜彩虹之約',
    series_number: 3,
    unit_draw_count: 10,
    unit_price: 320,
    open: false,
    open_at: '',
    close_at: '',
    exchange_start_at: '',
    exchange_end_at: '',
    detail: '尚未開放申請',
  },
]

export const mockAdminDrawResults: AdminDrawResultMock[] = [
  {
    id: 'DR001',
    order_id: 'O001',
    drawn_at: '2026-10-13',
    items: [
      { catalog_id: 'C001', quantity: 5 },
      { catalog_id: 'C002', quantity: 5 },
    ],
    published: false,
  },
  {
    id: 'DR002',
    order_id: 'O002',
    drawn_at: '2026-10-12',
    items: [{ catalog_id: 'C004', quantity: 10 }],
    published: true,
  },
]

export function cloneAdminMembers() {
  return mockAdminMembers.map((m) => ({ ...m }))
}

export function cloneAdminApplications() {
  return mockAdminApplications.map((a) => ({ ...a }))
}

export function cloneAdminOrders() {
  return mockAdminOrders.map((o) => ({ ...o }))
}

export function cloneAdminExchanges() {
  return mockAdminExchanges.map((e) => ({ ...e }))
}

export function cloneAdminBatches() {
  return mockAdminBatches.map((b) => ({ ...b }))
}

export function cloneAdminDrawResults() {
  return mockAdminDrawResults.map((d) => ({
    ...d,
    items: d.items.map((i) => ({ ...i })),
  }))
}

export function cloneAdminShippingCards() {
  return mockAdminShippingCards.map((c) => ({ ...c }))
}

export function cloneAdminShipments() {
  return mockAdminShipments.map((s) => ({
    ...s,
    card_ids: [...s.card_ids],
  }))
}
