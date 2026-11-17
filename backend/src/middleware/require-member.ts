import { createMiddleware } from 'hono/factory'
import { hasDatabaseUrl } from '../db/client.js'
import { findMemberByLineUserId } from '../repositories/member-repository.js'
import type { AppEnv } from '../types/env.js'
import { fail } from '../utils/response.js'

// 只接受固定示範帳號，不把任意前端會員 ID 當作登入身分。
const demoAccounts: Record<string, string> = {
  sakura: 'demo:sakura',
  aoi: 'demo:aoi',
  admin: 'demo:admin',
}

/** 後續交換 routes 可共用此 middleware，從 context 取得目前會員。 */
export const requireMember = createMiddleware<AppEnv>(async (c, next) => {
  if (c.env.APP_ENV !== 'development') {
    return fail(c, 401, 'LOGIN_REQUIRED', '請先登入；示範會員僅供開發環境使用')
  }
  if (!hasDatabaseUrl(c.env)) {
    return fail(c, 500, 'DATABASE_REQUIRED', '會員功能需要設定 DATABASE_URL')
  }
  const account = c.req.header('X-Demo-Account') ??
    (c.get('demoRole') === 'admin' ? 'admin' : 'sakura')
  if (!Object.hasOwn(demoAccounts, account)) {
    return fail(c, 401, 'INVALID_DEMO_ACCOUNT', '未知的示範帳號')
  }
  const member = await findMemberByLineUserId(c.env, demoAccounts[account])
  if (!member) return fail(c, 401, 'MEMBER_NOT_FOUND', '找不到會員，請先匯入示範會員資料')
  if (member.approval_status !== 'Approved' || member.account_status !== 'Active') {
    return fail(c, 403, 'MEMBER_UNAVAILABLE', '會員尚未通過審核或帳號已停用')
  }
  c.set('member', member)
  // 此會員路由以資料庫角色為準。
  c.set('demoRole', member.role === 'Admin' ? 'admin' : 'user')
  await next()
})
