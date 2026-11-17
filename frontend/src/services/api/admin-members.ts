import type { AdminMemberListResponse, MemberStatsResponse } from '@yuto-aikatsu/shared'
import { apiRequest } from './client'
export function getMemberStats() { return apiRequest<MemberStatsResponse>('/api/admin/members/stats') }
export function getAdminMembers() { return apiRequest<AdminMemberListResponse>('/api/admin/members') }
export function setMemberAccountStatus(id: string, account_status: 'Active' | 'Suspended') {
  return apiRequest<{ updated: boolean }>(`/api/admin/members/${encodeURIComponent(id)}/account-status`, {
    method: 'PATCH', body: JSON.stringify({ account_status }),
  })
}
