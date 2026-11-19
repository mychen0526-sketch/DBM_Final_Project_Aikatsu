export type OrderApplicationStatus = 'Pending' | 'Approved' | 'Rejected' | 'Revision_Required'

export interface OrderApplicationCreateRequest {
  /** 每次新申請產生 UUID；同一份資料重試時沿用，避免重複送單。 */
  submission_key: string
  batch_id: string
  /** 計價單位數；實際抽數、單價與應付金額由後端計算。 */
  units: number
  transfer_last_five: string
  transfer_amount: number
  /** 含時區的 ISO 8601 時間。 */
  transfer_at: string
}

export interface OrderApplication {
  id: string
  payment_id: string
  batch_id: string
  batch_name: string
  draw_count: number
  unit_draw_count: number
  unit_price_snapshot: number
  amount: number
  actual_amount: number
  transfer_last_five: string
  transfer_at: string
  status: OrderApplicationStatus
  applied_at: string
  rejection_reason: string | null
}

export interface OrderApplicationCreateResponse { application: OrderApplication }
export interface OrderApplicationListResponse { applications: OrderApplication[] }

export interface AdminOrderApplication extends OrderApplication {
  member_id: string
  member_nickname: string
  member_approval_status: string
  member_account_status: string
  reviewed_by_admin_id: string | null
  reviewed_at: string | null
}
export interface AdminOrderApplicationListResponse { applications: AdminOrderApplication[] }
export interface OrderApplicationReviewRequest { payment_id: string; reason?: string }
export type OrderApplicationReviewAction = 'approve' | 'reject' | 'request-revision'
export interface OrderApplicationReviewResponse {
  application_id: string
  status: 'Approved' | 'Rejected' | 'Revision_Required'
  order_id: string | null
}

export interface PaymentCorrectionRequest {
  submission_key: string
  /** 會員目前看到的最後一筆付款編號，避免覆蓋較新的回報。 */
  payment_id: string
  transfer_last_five: string
  transfer_amount: number
  transfer_at: string
}
export interface PaymentCorrectionResponse {
  application: OrderApplication
  already_submitted: boolean
}

export const ORDER_APPLICATION_STATUS_LABEL: Record<OrderApplicationStatus, string> = {
  Pending: '待審核', Approved: '已通過', Rejected: '已拒絕', Revision_Required: '待補正',
}
