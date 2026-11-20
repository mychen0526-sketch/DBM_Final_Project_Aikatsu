import type { AdminMember, MemberProfile, MemberStatsResponse } from '@yuto-aikatsu/shared'
import { withDb, type DbEnv, type Sql } from '../db/client.js'

export function memberStatsQuery(sql: Sql) {
  return sql<MemberStatsResponse[]>`
    SELECT COUNT(*)::int AS total_members,
      COUNT(*) FILTER (WHERE m.approval_status = 'Pending' AND m.role = 'User'
        AND EXISTS (SELECT 1 FROM member_credentials cr WHERE cr.member_id = m.member_id))::int AS pending_registrations
    FROM members m
  `
}

type AdminMemberRow = {
  id: string
  name: string
  nickname: string
  phone: string
  contact_url: string | null
  username: string | null
  role: AdminMember['role']
  approval_status: AdminMember['approval_status']
  account_status: AdminMember['account_status']
}

export async function listAdminMembers(env: DbEnv): Promise<AdminMember[]> {
  return withDb(env, async (sql) => {
    const rows = await sql`
      SELECT
        m.member_id::text AS id,
        m.name,
        m.nickname,
        m.phone,
        m.contact_url,
        m.role,
        m.approval_status,
        m.account_status,
        cr.username
      FROM members m
      LEFT JOIN member_credentials cr ON cr.member_id = m.member_id
      ORDER BY m.member_id ASC
    `

    return (rows as unknown as AdminMemberRow[]).map((row) => ({
      id: String(row.id),
      name: String(row.name),
      nickname: String(row.nickname),
      phone: String(row.phone),
      contact_url: row.contact_url == null ? null : String(row.contact_url),
      username: row.username == null ? null : String(row.username),
      role: row.role,
      approval_status: row.approval_status,
      account_status: row.account_status,
      avatar_emoji: row.role === 'Admin' ? '🛠️' : '🌸',
    }))
  })
}

export async function findMemberByLineUserId(
  env: DbEnv,
  lineUserId: string,
): Promise<MemberProfile | null> {
  return withDb(env, async (sql) => {
    const rows = await sql`
      SELECT member_id::text AS id, nickname, role, approval_status, account_status, contact_url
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
      contact_url: row.contact_url == null ? null : String(row.contact_url),
      avatar_emoji: row.role === 'Admin' ? '🛠️' : '🌸',
    }
  })
}
