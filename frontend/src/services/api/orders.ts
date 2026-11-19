import type { AdminOrderListResponse, OrderListResponse, ManualOrderCreateRequest, ManualOrderCreateResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function fetchMyOrders(signal?: AbortSignal) {
  return apiRequest<OrderListResponse>('/api/me/orders', { signal })
}
export function fetchAdminOrders(signal?: AbortSignal) {
  return apiRequest<AdminOrderListResponse>('/api/admin/orders', { signal })
}
export function createManualOrder(input: ManualOrderCreateRequest) {
  return apiRequest<ManualOrderCreateResponse>('/api/admin/orders', { method: 'POST', body: JSON.stringify(input) })
}
