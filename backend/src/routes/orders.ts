import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { AppEnv } from '../types/env.js'
import { requireAdmin } from '../middleware/auth.js'
import { createManualOrder, getAdminOrders, getMyOrders } from '../services/orders-service.js'
import { ManualOrderError } from '../utils/manual-order-validation.js'
import { fail, ok } from '../utils/response.js'

export const adminOrderRoutes = new Hono<AppEnv>()
adminOrderRoutes.use('*', requireAdmin())
adminOrderRoutes.use('*', bodyLimit({ maxSize: 4096, onError: c => fail(c, 400, 'VALIDATION_ERROR', '建單資料過長') }))
adminOrderRoutes.get('/', async c => ok(c, await getAdminOrders(c.env)))
adminOrderRoutes.post('/', async c => {
  let body: unknown
  try { body = await c.req.json() } catch { return fail(c, 400, 'VALIDATION_ERROR', '建單資料格式不正確') }
  try {
    const data = await createManualOrder(c.env, c.get('member').id, body)
    return ok(c, data, data.already_created ? 200 : 201)
  } catch (error) {
    if (error instanceof ManualOrderError) return fail(c, error.status, error.code, error.message)
    throw error
  }
})

/** 身分驗證由 meRoutes 處理；只回傳當前會員的正式訂單。 */
export async function listMyOrders(c: Context<AppEnv>) {
  return ok(c, await getMyOrders(c.env, c.get('member').id))
}
