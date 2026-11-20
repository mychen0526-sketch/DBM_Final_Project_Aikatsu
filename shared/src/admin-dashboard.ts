import type { MemberStatsResponse } from './member.js'

export interface DashboardOrderProgress {
  id: string
  member_nickname: string
  draw_count: number
  drawn_count: number
}

export interface AdminDashboardResponse extends MemberStatsResponse {
  total_orders: number
  pending_exchange_review: number
  pending_payment_review: number
  incomplete_orders: number
  pending_shipments: number
  recent_orders: DashboardOrderProgress[]
}
