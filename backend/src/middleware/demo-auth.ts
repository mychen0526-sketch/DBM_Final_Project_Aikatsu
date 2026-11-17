import type { DemoRole, MemberProfile } from '@yuto-aikatsu/shared'
import { createMiddleware } from 'hono/factory'

export type AppVariables = {
  demoRole: DemoRole
  member: MemberProfile
}

/**
 * Phase 1 示範身分：透過 X-Demo-Role: user | admin
 * 非正式驗證，正式環境改為 LINE Login + 後端 session／JWT。
 */
export const demoAuth = createMiddleware<{ Variables: AppVariables }>(
  async (c, next) => {
    const header = (c.req.header('X-Demo-Role') ?? 'user').toLowerCase()
    const role: DemoRole = header === 'admin' ? 'admin' : 'user'
    c.set('demoRole', role)
    await next()
  },
)

export function requireAdmin() {
  return createMiddleware<{ Variables: AppVariables }>(async (c, next) => {
    if (c.get('demoRole') !== 'admin') {
      return c.json(
        {
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: '需要管理員權限（開發期請帶 X-Demo-Role: admin）',
          },
        },
        403,
      )
    }
    await next()
  })
}
