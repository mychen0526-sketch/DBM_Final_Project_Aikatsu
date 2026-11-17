import type { MemberProfile } from '@yuto-aikatsu/shared'
import { withDb, type DbEnv } from '../db/client.js'

export async function findMemberByLineUserId(
  env: DbEnv,
  lineUserId: string,
): Promise<MemberProfile | null> {
  return withDb(env, async (sql) => {
    const rows = await sql`
      SELECT member_id::text AS id, nickname, role, approval_status, account_status
      FROM members WHERE line_user_id = ${lineUserId} LIMIT 1
    `
    const row = rows[0]
    if (!row) return null
    return {
      id: String(row.id),
      nickname: String(row.nickname),
      role: row.role as MemberProfile['role'],
      approval_status: row.approval_status as MemberProfile['approval_status'],
      account_status: row.account_status as MemberProfile['account_status'],
      avatar_emoji: row.role === 'Admin' ? '🛠️' : '🌸',
    }
  })
}
