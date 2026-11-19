import type { DrawResultCreateRequest, DrawResultCreateResponse, DrawResultListResponse, DrawResultPublishResponse, MyCardsResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function fetchDrawResults(signal?: AbortSignal) { return apiRequest<DrawResultListResponse>('/api/admin/draw-results', { signal }) }
export function createDrawResult(body: DrawResultCreateRequest) {
  return apiRequest<DrawResultCreateResponse>('/api/admin/draw-results', { method: 'POST', body: JSON.stringify(body) })
}
export function publishDrawResult(id: string) {
  return apiRequest<DrawResultPublishResponse>(`/api/admin/draw-results/${encodeURIComponent(id)}/publish`, { method: 'POST' })
}
export function deleteDrawResult(id: string) {
  return apiRequest<{ deleted: true }>(`/api/admin/draw-results/${encodeURIComponent(id)}`, { method: 'DELETE' })
}
export function fetchMyCards(signal?: AbortSignal) { return apiRequest<MyCardsResponse>('/api/me/cards', { signal }) }
