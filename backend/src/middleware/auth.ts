import type { MemberProfile } from '@yuto-aikatsu/shared'
import { createMiddleware } from 'hono/factory'
import type { AppEnv } from '../types/env.js'
import { requireMember } from './require-member.js'
import { fail } from '../utils/response.js'

export type AppVariables = { member: MemberProfile }

/** 管理員權限由有效 session 對應的資料庫會員決定。 */
export function requireAdmin() {
  return createMiddleware<AppEnv>(async (c, next) => {
    return requireMember(c, async () => {
      if (c.get('member').role !== 'Admin') {
        c.res = fail(c, 403, 'FORBIDDEN', '需要管理員權限')
        return
      }
      await next()
    })
  })
}
