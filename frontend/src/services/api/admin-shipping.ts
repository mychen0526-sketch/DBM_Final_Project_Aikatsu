import type {
  AdminAvailableCardsResponse,
  AdminShipmentCancelRequest,
  AdminShipmentCreateRequest,
  AdminShipmentListResponse,
  ShippingSettings,
} from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function getAvailableShipmentCards(memberId: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ member_id: memberId })
  return apiRequest<AdminAvailableCardsResponse>(
    `/api/admin/shipping/available-cards?${query}`,
    { signal },
  )
}

export function getAdminShipments() {
  return apiRequest<AdminShipmentListResponse>('/api/admin/shipping/shipments')
}

export function getShippingSettings(signal?: AbortSignal) {
  return apiRequest<ShippingSettings>('/api/admin/shipping/settings', { signal })
}

export function updateShippingSettings(feePerCard: number) {
  return apiRequest<ShippingSettings>('/api/admin/shipping/settings', {
    method: 'PATCH',
    body: JSON.stringify({ fee_per_card: feePerCard }),
  })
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
