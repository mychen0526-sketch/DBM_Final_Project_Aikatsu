import type { DrawBatchListResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function fetchDrawBatches(options?: { openOnly?: boolean }, signal?: AbortSignal) {
  const query = options?.openOnly ? '?open_only=true' : ''
  return apiRequest<DrawBatchListResponse>(`/api/draw-batches${query}`, { signal })
}
