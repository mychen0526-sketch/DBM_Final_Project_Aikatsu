/** Phase 1 開發期示範角色（非正式驗證） */
export type DemoRole = 'user' | 'admin'

export interface MemberSummary {
  id: string
  nickname: string
  role: 'User' | 'Admin'
  avatar_emoji: string
}

/** 對外會員資料；id 為資料庫 bigint 的字串表示。 */
export interface MemberProfile extends MemberSummary {
  approval_status: 'Pending' | 'Approved' | 'Rejected'
  account_status: 'Active' | 'Suspended' | 'Blacklisted'
  contact_url: string | null
}

export interface MeResponse {
  member: MemberProfile
}

export interface AdminMember extends MemberProfile {
  name: string
  phone: string
  username: string | null
}
export interface AdminMemberListResponse { members: AdminMember[] }
export interface MemberStatsResponse { total_members: number; pending_registrations: number }
