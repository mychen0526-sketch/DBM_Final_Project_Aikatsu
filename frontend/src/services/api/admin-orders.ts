import type {
  AdminDrawResultCreateRequest,
  AdminDrawResultCreateResponse,
  AdminDrawResultListResponse,
  AdminOrder,
  AdminOrderCreateRequest,
  AdminOrderListResponse,
} from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function getAdminOrders() {
  return apiRequest<AdminOrderListResponse>('/api/admin/orders')
}

export function getAdminDrawResults() {
  return apiRequest<AdminDrawResultListResponse>('/api/admin/draw-results')
}

export function createAdminOrder(body: AdminOrderCreateRequest) {
  return apiRequest<AdminOrder>('/api/admin/orders', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export function recordAdminDrawResult(
  orderId: string,
  body: Omit<AdminDrawResultCreateRequest, 'order_id'>,
) {
  return apiRequest<AdminDrawResultCreateResponse>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/draw-results`,
    { method: 'POST', body: JSON.stringify(body) },
  )
}

export function publishAdminDrawResult(id: string) {
  return apiRequest<{ published: boolean }>(
    `/api/admin/draw-results/${encodeURIComponent(id)}/publish`,
    { method: 'POST' },
  )
}
