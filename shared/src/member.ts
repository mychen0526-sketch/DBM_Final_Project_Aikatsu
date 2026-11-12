/** Phase 1 開發期示範角色（非正式驗證） */
export type DemoRole = 'user' | 'admin'

export interface MemberSummary {
  id: string
  nickname: string
  role: 'User' | 'Admin'
  avatar_emoji: string
}
