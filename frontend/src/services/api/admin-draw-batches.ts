import type {
  DrawBatch,
  DrawBatchCreateRequest,
  DrawBatchListResponse,
  DrawBatchStatus,
  DrawBatchUpdateRequest,
} from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function fetchAdminDrawBatches() {
  return apiRequest<DrawBatchListResponse>('/api/admin/draw-batches')
}

export function createAdminDrawBatch(body: DrawBatchCreateRequest) {
  return apiRequest<DrawBatch>('/api/admin/draw-batches', {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

export function updateAdminDrawBatch(id: string, body: DrawBatchUpdateRequest) {
  return apiRequest<DrawBatch>(`/api/admin/draw-batches/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
}

export function updateAdminDrawBatchStatus(id: string, status: DrawBatchStatus) {
  return apiRequest<DrawBatch>(`/api/admin/draw-batches/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  })
}
