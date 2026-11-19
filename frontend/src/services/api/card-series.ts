import type { CardSeriesListResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function fetchCardSeries(signal?: AbortSignal) {
  return apiRequest<CardSeriesListResponse>('/api/card-series', { signal })
}
