import type { CatalogListResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function fetchCatalog(signal?: AbortSignal) {
  return apiRequest<CatalogListResponse>('/api/catalog', { signal })
}
