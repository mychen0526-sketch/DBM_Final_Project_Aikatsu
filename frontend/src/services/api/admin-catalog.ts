import type { CatalogCardUpdateRequest, CatalogCardUpdateResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function updateCatalogCard(id: string, body: CatalogCardUpdateRequest) {
  return apiRequest<CatalogCardUpdateResponse>(`/api/admin/catalog/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  })
}
