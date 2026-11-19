import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { AppEnv } from '../types/env.js'
import { requireAdmin } from '../middleware/auth.js'
import { getAdminOrderApplications, reviewApplication } from '../services/order-review-service.js'
import { OrderApplicationError } from '../utils/order-application-error.js'
import { fail, ok } from '../utils/response.js'

export const adminOrderApplicationRoutes = new Hono<AppEnv>()
adminOrderApplicationRoutes.use('*', requireAdmin())
adminOrderApplicationRoutes.use('*', bodyLimit({ maxSize: 4096, onError: c => fail(c, 400, 'VALIDATION_ERROR', '審核資料過長') }))
adminOrderApplicationRoutes.get('/', async c => ok(c, await getAdminOrderApplications(c.env)))
for (const action of ['approve', 'reject', 'request-revision'] as const) {
  adminOrderApplicationRoutes.post(`/:id/${action}`, async c => {
    let body: unknown
    try { body = await c.req.json() } catch { return fail(c, 400, 'VALIDATION_ERROR', '審核資料格式不正確') }
    try { return ok(c, await reviewApplication(c.env, c.get('member').id, c.req.param('id'), action, body)) }
    catch (error) {
      if (error instanceof OrderApplicationError) return fail(c, error.status, error.code, error.message)
      throw error
    }
  })
}
