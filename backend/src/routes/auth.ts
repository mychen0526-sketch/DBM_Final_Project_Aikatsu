import { Hono } from 'hono'
import type { LoginResponse, LogoutResponse, MeResponse, RegisterResponse } from '@yuto-aikatsu/shared'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { bodyLimit } from 'hono/body-limit'
import { createToken, hashToken, verifyPassword } from '../auth/password.js'
import { SESSION_COOKIE, SESSION_SECONDS } from '../auth/session.js'
import { withDb } from '../db/client.js'
import { requireMember } from '../middleware/require-member.js'
import type { AppEnv } from '../types/env.js'
import { fail, ok } from '../utils/response.js'
import { parseRegistration, registerMember } from '../services/registration-service.js'

export const authRoutes = new Hono<AppEnv>()
authRoutes.use('/login', bodyLimit({ maxSize: 4096,
  onError: (c) => fail(c, 400, 'VALIDATION_ERROR', '登入資料過長'),
}))
authRoutes.use('/register', bodyLimit({ maxSize: 4096,
  onError: (c) => fail(c, 400, 'VALIDATION_ERROR', '註冊資料過長'),
}))

authRoutes.post('/register', async (c) => {
  let body: unknown
  try { body = await c.req.json() } catch {
    return fail(c, 400, 'VALIDATION_ERROR', '註冊資料格式不正確')
  }
  const input = parseRegistration(body)
  if (!input) return fail(c, 400, 'VALIDATION_ERROR', '請檢查註冊欄位：帳號 3–32 個英文、數字或底線，密碼 12–128 字元，電話 8–15 碼數字（可加國碼 +）。聯絡連結可留空，有填時需為網站網址')
  try {
    await registerMember(c.env, input)
  } catch (error) {
    if ((error as { code?: string }).code === '23505') {
      return fail(c, 409, 'REGISTRATION_CONFLICT', '帳號、暱稱或電話已被使用，請修改後再試')
    }
    throw error
  }
  return ok<RegisterResponse>(c, { approval_status: 'Pending' }, 201)
})
// Same work is performed for unknown usernames to avoid an obvious timing distinction.
const dummyHash = `pbkdf2-sha256$600000$${'0'.repeat(32)}$${'0'.repeat(64)}`

authRoutes.post('/login', async (c) => {
  let body: unknown
  try { body = await c.req.json() } catch {
    return fail(c, 400, 'VALIDATION_ERROR', '請輸入帳號與密碼')
  }
  const { username, password } = (body ?? {}) as Record<string, unknown>
  if (typeof username !== 'string' || typeof password !== 'string' ||
    !username.trim() || username.length > 100 || !password || password.length > 256) {
    return fail(c, 400, 'VALIDATION_ERROR', '請輸入有效的帳號與密碼')
  }
  const token = createToken()
  const tokenHash = await hashToken(token)
  const oldToken = getCookie(c, SESSION_COOKIE)
  const oldHash = oldToken ? await hashToken(oldToken) : null
  const result = await withDb(c.env, async (sql) => sql.begin(async (tx) => {
    const [credential] = await tx`
      SELECT cr.*, m.approval_status, m.account_status FROM member_credentials cr
      JOIN members m ON m.member_id = cr.member_id
      WHERE cr.username = ${username.trim().toLowerCase()} FOR UPDATE OF cr, m
    `
    const valid = verifyPassword(password, credential?.password_hash ?? dummyHash)
    if (!credential) return 'invalid'
    if (credential.locked_until && new Date(credential.locked_until).getTime() > Date.now()) return 'invalid'
    if (!valid) {
      await tx`
        UPDATE member_credentials SET
          failed_attempts = CASE WHEN locked_until <= NOW() THEN 1 ELSE failed_attempts + 1 END,
          locked_until = CASE WHEN locked_until <= NOW() THEN NULL
            WHEN failed_attempts + 1 >= 5 THEN NOW() + INTERVAL '15 minutes' ELSE NULL END
        WHERE member_id = ${credential.member_id}
      `
      return 'invalid'
    }
    if (credential.approval_status !== 'Approved' || credential.account_status !== 'Active') return 'unavailable'
    await tx`UPDATE member_credentials SET failed_attempts = 0, locked_until = NULL WHERE member_id = ${credential.member_id}`
    if (oldHash) await tx`DELETE FROM member_sessions WHERE token_hash = ${oldHash}`
    await tx`DELETE FROM member_sessions WHERE expires_at <= NOW()`
    await tx`
      INSERT INTO member_sessions (token_hash, member_id, expires_at)
      VALUES (${tokenHash}, ${credential.member_id}, NOW() + INTERVAL '8 hours')
    `
    return 'ok'
  }))
  if (result === 'invalid') return fail(c, 401, 'INVALID_CREDENTIALS', '帳號或密碼錯誤，或帳號暫時鎖定')
  if (result === 'unavailable') return fail(c, 403, 'MEMBER_UNAVAILABLE', '會員尚未通過審核或帳號已停用')
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true, sameSite: 'Strict',
    secure: new URL(c.req.url).protocol === 'https:' || c.env.APP_ENV !== 'development',
    path: '/', maxAge: SESSION_SECONDS,
  })
  return ok<LoginResponse>(c, { logged_in: true })
})

authRoutes.post('/logout', async (c) => {
  const token = getCookie(c, SESSION_COOKIE)
  if (token) {
    const hash = await hashToken(token)
    await withDb(c.env, (sql) => sql`DELETE FROM member_sessions WHERE token_hash = ${hash}`)
  }
  deleteCookie(c, SESSION_COOKIE, { path: '/' })
  return ok<LogoutResponse>(c, { logged_out: true })
})

authRoutes.get('/session', requireMember, (c) => ok<MeResponse>(c, { member: c.get('member') }))
