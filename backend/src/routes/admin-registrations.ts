import { Hono } from 'hono'
import { requireAdmin } from '../middleware/auth.js'
import { pendingRegistrations, reviewRegistration } from '../services/registration-service.js'
import type { AppEnv } from '../types/env.js'
import { fail, ok } from '../utils/response.js'

export const adminRegistrationRoutes = new Hono<AppEnv>()
adminRegistrationRoutes.use('*', requireAdmin())
adminRegistrationRoutes.get('/', async (c) => ok(c, await pendingRegistrations(c.env)))
for (const action of ['approve', 'reject'] as const) {
  adminRegistrationRoutes.post(`/:id/${action}`, async (c) => {
    const id = c.req.param('id')
    if (!/^[1-9][0-9]{0,17}$/.test(id)) return fail(c, 400, 'VALIDATION_ERROR', '會員編號不正確')
    const updated = await reviewRegistration(c.env, id, action === 'approve' ? 'Approved' : 'Rejected')
    if (!updated) return fail(c, 409, 'REGISTRATION_NOT_PENDING', '會員不存在或已完成審核，請重新整理')
    return ok(c, { reviewed: true })
  })
}
