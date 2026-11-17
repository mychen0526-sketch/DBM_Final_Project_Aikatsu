import type { MeResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'
export function getMe() { return apiRequest<MeResponse>('/api/me') }
