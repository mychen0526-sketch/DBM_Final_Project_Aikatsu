/**
 * 我的訂單 Mock（與未來 API 欄位對齊的精簡版）
 * 之後改由 services/api 取得，勿在元件內另寫死資料。
 */

export type ApplicationStatus =
  | 'Pending'
  | 'Approved'
  | 'Rejected'
  | 'Revision_Required'

export type OrderStatus = 'Pending_Draw' | 'Drawing' | 'Completed'

export interface OrderApplicationMock {
  id: string
  batch_id: string
  batch_name: string
  draw_count: number
  amount: number
  actual_amount: number
  transfer_last_five: string
  status: ApplicationStatus
  applied_at: string
  rejection_reason?: string
}

export interface DrawResultItemMock {
  catalog_id: string
  catalog_name: string
  quantity: number
}

export interface DrawResultMock {
  id: string
  drawn_at: string
  published: boolean
  items: DrawResultItemMock[]
}

export interface FormalOrderMock {
  id: string
  batch_id: string
  batch_name: string
  draw_count: number
  drawn_count: number
  total_price: number
  status: OrderStatus
  created_at: string
  source_application_id: string | null
  results: DrawResultMock[]
}

export const APPLICATION_STATUS_LABEL: Record<ApplicationStatus, string> = {
  Pending: '待審核',
  Approved: '已通過',
  Rejected: '已拒絕',
  Revision_Required: '待補正',
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  Pending_Draw: '待抽',
  Drawing: '抽取中',
  Completed: '抽取完成',
}

/** 示範：目前登入會員的代抽申請 */
export const mockMyApplications: OrderApplicationMock[] = [
  {
    id: 'APP001',
    batch_id: 'B001',
    batch_name: '第 1 彈｜星光收藏',
    draw_count: 20,
    amount: 600,
    actual_amount: 600,
    transfer_last_five: '12345',
    status: 'Approved',
    applied_at: '2026-10-08T14:20:00+08:00',
  },
  {
    id: 'APP002',
    batch_id: 'B002',
    batch_name: '第 2 彈｜夢幻舞台',
    draw_count: 10,
    amount: 350,
    actual_amount: 350,
    transfer_last_five: '67890',
    status: 'Pending',
    applied_at: '2026-11-10T19:05:00+08:00',
  },
  {
    id: 'APP003',
    batch_id: 'B001',
    batch_name: '第 1 彈｜星光收藏',
    draw_count: 10,
    amount: 300,
    actual_amount: 280,
    transfer_last_five: '11111',
    status: 'Revision_Required',
    applied_at: '2026-10-05T11:00:00+08:00',
    rejection_reason: '匯款金額與應付不符，請補正後五碼或金額說明。',
  },
  {
    id: 'APP004',
    batch_id: 'B002',
    batch_name: '第 2 彈｜夢幻舞台',
    draw_count: 10,
    amount: 350,
    actual_amount: 100,
    transfer_last_five: '00000',
    status: 'Rejected',
    applied_at: '2026-09-20T09:30:00+08:00',
    rejection_reason: '無法核對匯款資料。',
  },
]

/** 示範：已成立正式訂單（含抽卡進度／結果） */
export const mockMyOrders: FormalOrderMock[] = [
  {
    id: 'O003',
    batch_id: 'B001',
    batch_name: '第 1 彈｜星光收藏',
    draw_count: 20,
    drawn_count: 0,
    total_price: 600,
    status: 'Pending_Draw',
    created_at: '2026-10-09T10:00:00+08:00',
    source_application_id: 'APP001',
    results: [],
  },
  {
    id: 'O010',
    batch_id: 'B002',
    batch_name: '第 2 彈｜夢幻舞台',
    draw_count: 20,
    drawn_count: 10,
    total_price: 700,
    status: 'Drawing',
    created_at: '2026-09-15T16:40:00+08:00',
    source_application_id: null,
    results: [
      {
        id: 'DR010',
        drawn_at: '2026-10-01',
        published: true,
        items: [
          {
            catalog_id: 'C004',
            catalog_name: '有栖川乙女・甜心裙',
            quantity: 6,
          },
          {
            catalog_id: 'C005',
            catalog_name: '紫吹蘭・流星鞋',
            quantity: 4,
          },
        ],
      },
    ],
  },
  {
    id: 'O002',
    batch_id: 'B002',
    batch_name: '第 2 彈｜夢幻舞台',
    draw_count: 10,
    drawn_count: 10,
    total_price: 350,
    status: 'Completed',
    created_at: '2026-08-01T12:00:00+08:00',
    source_application_id: null,
    results: [
      {
        id: 'DR002',
        drawn_at: '2026-08-12',
        published: true,
        items: [
          {
            catalog_id: 'C004',
            catalog_name: '有栖川乙女・甜心裙',
            quantity: 10,
          },
        ],
      },
    ],
  },
]
