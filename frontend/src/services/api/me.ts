import type { MeResponse, MemberShipmentListResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'
export function getMe(signal?: AbortSignal) { return apiRequest<MeResponse>('/api/me', { signal }) }
export function getMyShipments(signal?: AbortSignal) {
  return apiRequest<MemberShipmentListResponse>('/api/me/shipments', { signal })
}
