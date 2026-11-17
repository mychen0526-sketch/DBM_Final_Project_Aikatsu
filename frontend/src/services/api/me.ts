import type { MeResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function getMe(account?: 'sakura' | 'aoi' | 'admin') {
  return apiRequest<MeResponse>('/api/me', {
    headers: account ? { 'X-Demo-Account': account } : undefined,
  })
}
