import type {
  AdminAvailableCardsResponse,
  AdminShipmentCancelRequest,
  AdminShipmentCreateRequest,
  AdminShipmentListResponse,
} from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function getAvailableShipmentCards(memberId: string) {
  const query = new URLSearchParams({ member_id: memberId })
  return apiRequest<AdminAvailableCardsResponse>(
    `/api/admin/shipping/available-cards?${query}`,
  )
}

export function getAdminShipments() {
  return apiRequest<AdminShipmentListResponse>('/api/admin/shipping/shipments')
}

export function createAdminShipment(body: AdminShipmentCreateRequest) {
  return apiRequest<{ id: string }>('/api/admin/shipping/shipments', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export function cancelAdminShipment(
  id: string,
  body: AdminShipmentCancelRequest,
) {
  return apiRequest<{ updated: boolean }>(
    `/api/admin/shipping/shipments/${encodeURIComponent(id)}/cancel`,
    { method: 'POST', body: JSON.stringify(body) },
  )
}

export function markAdminShipmentShipped(id: string) {
  return apiRequest<{ updated: boolean }>(
    `/api/admin/shipping/shipments/${encodeURIComponent(id)}/status`,
    { method: 'PATCH', body: JSON.stringify({ status: 'Shipped' }) },
  )
}