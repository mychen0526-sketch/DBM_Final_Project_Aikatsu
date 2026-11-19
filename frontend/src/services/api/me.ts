import type { MeResponse, MemberShipmentListResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'
export function getMe() { return apiRequest<MeResponse>('/api/me') }
export function getMyShipments(signal?: AbortSignal) {
  return apiRequest<MemberShipmentListResponse>('/api/me/shipments', { signal })
}
