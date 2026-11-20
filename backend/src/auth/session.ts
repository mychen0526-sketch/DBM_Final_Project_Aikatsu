import { getCookie } from 'hono/cookie'
import type { Context } from 'hono'
import { withDb } from '../db/client.js'
import type { AppEnv } from '../types/env.js'
import type { MemberProfile } from '@yuto-aikatsu/shared'
import { hashToken } from './password.js'

export const SESSION_COOKIE = 'yuto_session'
export const SESSION_SECONDS = 60 * 60 * 8

export async function sessionMember(c: Context<AppEnv>): Promise<MemberProfile | null> {
  const token = getCookie(c, SESSION_COOKIE)
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null
  const tokenHash = await hashToken(token)
  return withDb(c.env, async (sql) => {
    const [row] = await sql`
      SELECT m.member_id::text AS id, m.nickname, m.role, m.approval_status, m.account_status, m.contact_url
      FROM member_sessions s JOIN members m ON m.member_id = s.member_id
      WHERE s.token_hash = ${tokenHash} AND s.expires_at > NOW()
    `
    if (!row) return null
    return { id: String(row.id), nickname: String(row.nickname),
      role: row.role as MemberProfile['role'],
      approval_status: row.approval_status as MemberProfile['approval_status'],
      account_status: row.account_status as MemberProfile['account_status'],
      contact_url: row.contact_url == null ? null : String(row.contact_url),
      avatar_emoji: row.role === 'Admin' ? '🛠️' : '🌸' }
  })
}
