import type { AdminMember } from '@yuto-aikatsu/shared'

export const MEMBER_SEARCH_PLACEHOLDER = '搜尋帳號、暱稱、本名、編號、電話'

export function filterAdminMembers(members: AdminMember[], query: string) {
  const keyword = query.trim().toLowerCase()
  return members.filter((member) =>
    [member.id, member.username, member.name, member.nickname, member.phone]
      .join(' ')
      .toLowerCase()
      .includes(keyword),
  )
}
