import type { RegisterRequest, RegisterResponse, RegistrationListResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'

export function registerMember(input: RegisterRequest) {
  return apiRequest<RegisterResponse>('/api/auth/register', { method: 'POST', body: JSON.stringify(input) })
}
export function getPendingRegistrations() {
  return apiRequest<RegistrationListResponse>('/api/admin/registrations')
}
export function reviewRegistration(id: string, action: 'approve' | 'reject') {
  return apiRequest<{ reviewed: boolean }>(`/api/admin/registrations/${encodeURIComponent(id)}/${action}`, { method: 'POST' })
}
