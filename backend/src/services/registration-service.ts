import { ContactUrlError, normalizeContactUrl, type RegisterRequest, type RegistrationListResponse } from '@yuto-aikatsu/shared'
import { notifyRegistration } from './notification-service.js'
import { hashPassword } from '../auth/password.js'
import { withDb, type DbEnv } from '../db/client.js'

export function parseRegistration(body: unknown): RegisterRequest | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const fields = body as Record<string, unknown>
  if (['username', 'password', 'name', 'nickname', 'phone'].some((key) => typeof fields[key] !== 'string')) return null
  const username = (fields.username as string).trim().toLowerCase()
  const password = fields.password as string
  const name = (fields.name as string).trim()
  const nickname = (fields.nickname as string).trim()
  const phone = (fields.phone as string).trim()
  if (!/^[a-z0-9_]{3,32}$/.test(username) || password.length < 8 || password.length > 128 ||
    !name || name.length > 100 || !nickname || nickname.length > 100 ||
    !/^09[0-9]{8}$/.test(phone)) return null
  if (fields.contact_url !== undefined && fields.contact_url !== null && typeof fields.contact_url !== 'string') return null
  let contact_url: string | null
  try { contact_url = normalizeContactUrl(fields.contact_url) }
  catch (error) { if (error instanceof ContactUrlError) return null; throw error }
  return { username, password, name, nickname, phone, contact_url }
}

export async function registerMember(env: DbEnv, input: RegisterRequest): Promise<void> {
  const passwordHash = hashPassword(input.password)
  const memberId = await withDb(env, (sql) => sql.begin(async (tx) => {
    const [member] = await tx`
      INSERT INTO members (name, nickname, phone, contact_url, role, approval_status, account_status)
      VALUES (${input.name}, ${input.nickname}, ${input.phone}, ${input.contact_url ?? null}, 'User', 'Pending', 'Active')
      RETURNING member_id
    `
    await tx`
      INSERT INTO member_credentials (member_id, username, password_hash)
      VALUES (${member.member_id}, ${input.username}, ${passwordHash})
    `
    return String(member.member_id)
  }))
  await notifyRegistration(env, memberId, input.nickname)
}

export async function pendingRegistrations(env: DbEnv): Promise<RegistrationListResponse> {
  return withDb(env, async (sql) => {
    const rows = await sql`
      SELECT m.member_id::text AS id, c.username, m.name, m.nickname, m.phone, m.contact_url
      FROM members m JOIN member_credentials c ON c.member_id = m.member_id
      WHERE m.approval_status = 'Pending' AND m.role = 'User'
      ORDER BY m.member_id
    `
    return { members: rows.map((row) => ({ id: String(row.id), username: String(row.username),
      name: String(row.name), nickname: String(row.nickname), phone: String(row.phone),
      contact_url: row.contact_url == null ? null : String(row.contact_url) })) }
  })
}

export async function reviewRegistration(env: DbEnv, id: string, status: 'Approved' | 'Rejected'): Promise<boolean> {
  return withDb(env, (sql) => sql.begin(async (tx) => {
    const rows = await tx`
      UPDATE members SET approval_status = ${status}
      WHERE member_id = ${id} AND approval_status = 'Pending' AND role = 'User'
      RETURNING member_id
    `
    if (!rows.length) return false
    if (status === 'Rejected') {
      await tx`UPDATE member_credentials SET registration_rejected = TRUE WHERE member_id = ${id}`
    }
    return true
  }))
}
