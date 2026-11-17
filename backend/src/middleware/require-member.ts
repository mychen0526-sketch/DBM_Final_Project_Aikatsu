import { createMiddleware } from 'hono/factory'
import { sessionMember } from '../auth/session.js'
import type { AppEnv } from '../types/env.js'
import { fail } from '../utils/response.js'

export const requireMember = createMiddleware<AppEnv>(async (c, next) => {
  const member = await sessionMember(c)
  if (!member) return fail(c, 401, 'LOGIN_REQUIRED', '請先登入')
  if (member.approval_status !== 'Approved' || member.account_status !== 'Active') {
    return fail(c, 403, 'MEMBER_UNAVAILABLE', '會員尚未通過審核或帳號已停用')
  }
  c.set('member', member)
  await next()
})
