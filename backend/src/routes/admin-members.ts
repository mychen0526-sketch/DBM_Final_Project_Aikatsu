import { Hono } from 'hono'
import type { AdminMember, AdminMemberListResponse, MemberStatsResponse } from '@yuto-aikatsu/shared'
import { withDb } from '../db/client.js'
import { requireAdmin } from '../middleware/auth.js'
import type { AppEnv } from '../types/env.js'
import { fail, ok } from '../utils/response.js'

export const adminMemberRoutes = new Hono<AppEnv>()
adminMemberRoutes.use('*', requireAdmin())
adminMemberRoutes.get('/stats', async (c) => {
  const stats = await withDb(c.env, async (sql) => {
    const [row] = await sql`
      SELECT COUNT(*)::int AS total_members,
        COUNT(*) FILTER (WHERE m.approval_status = 'Pending' AND m.role = 'User'
          AND EXISTS (SELECT 1 FROM member_credentials cr WHERE cr.member_id = m.member_id))::int AS pending_registrations
      FROM members m
    `
    return { total_members: Number(row.total_members), pending_registrations: Number(row.pending_registrations) }
  })
  return ok<MemberStatsResponse>(c, stats)
})
adminMemberRoutes.get('/', async (c) => {
  const members = await withDb(c.env, async (sql) => {
    const rows = await sql`
      SELECT m.member_id::text AS id, m.name, m.nickname, m.phone,
        m.role, m.approval_status, m.account_status, cr.username
      FROM members m LEFT JOIN member_credentials cr ON cr.member_id = m.member_id
      ORDER BY m.member_id
    `
    return rows.map((row): AdminMember => ({
      id: String(row.id), name: String(row.name), nickname: String(row.nickname), phone: String(row.phone),
      username: row.username == null ? null : String(row.username),
      role: row.role as AdminMember['role'], approval_status: row.approval_status as AdminMember['approval_status'],
      account_status: row.account_status as AdminMember['account_status'],
      avatar_emoji: row.role === 'Admin' ? '🛠️' : '🌸',
    }))
  })
  return ok<AdminMemberListResponse>(c, { members })
})
adminMemberRoutes.patch('/:id/account-status', async (c) => {
  const id = c.req.param('id')
  if (!/^[1-9][0-9]{0,17}$/.test(id)) return fail(c, 400, 'VALIDATION_ERROR', '會員編號不正確')
  let body: unknown
  try { body = await c.req.json() } catch { return fail(c, 400, 'VALIDATION_ERROR', '資料格式不正確') }
  const status = (body as { account_status?: unknown } | null)?.account_status
  if (status !== 'Active' && status !== 'Suspended') return fail(c, 400, 'VALIDATION_ERROR', '帳號狀態不正確')
  const updated = await withDb(c.env, (sql) => sql.begin(async (tx) => {
    const rows = await tx`UPDATE members SET account_status = ${status}
      WHERE member_id = ${id} AND role = 'User' AND account_status IN ('Active', 'Suspended') RETURNING member_id`
    if (rows.length && status === 'Suspended') await tx`DELETE FROM member_sessions WHERE member_id = ${id}`
    return rows.length > 0
  }))
  if (!updated) return fail(c, 409, 'MEMBER_NOT_EDITABLE', '會員不存在或無法變更此帳號狀態')
  return ok(c, { updated: true })
})
