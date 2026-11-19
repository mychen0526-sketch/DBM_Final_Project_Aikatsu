import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { AppEnv } from '../types/env.js'
import { requireMember } from '../middleware/require-member.js'
import { correctMyApplicationPayment, createOrderApplication, getMyOrderApplications } from '../services/order-application-service.js'
import { OrderApplicationError } from '../utils/order-application-error.js'
import { fail, ok } from '../utils/response.js'

export const orderApplicationRoutes = new Hono<AppEnv>()
orderApplicationRoutes.use('*', requireMember)
orderApplicationRoutes.use('*', bodyLimit({ maxSize: 4096,
  onError: c => fail(c, 400, 'VALIDATION_ERROR', '申請資料過長'),
}))

function handleError(c: Context<AppEnv>, error: unknown) {
  if (error instanceof OrderApplicationError) return fail(c, error.status, error.code, error.message)
  throw error
}

orderApplicationRoutes.post('/', async c => {
  let body: unknown
  try { body = await c.req.json() } catch { return fail(c, 400, 'VALIDATION_ERROR', '申請資料格式不正確') }
  try {
    return ok(c, await createOrderApplication(c.env, c.get('member').id, body), 201)
  } catch (error) { return handleError(c, error) }
})

orderApplicationRoutes.post('/:id/payment-corrections', async c => {
  let body: unknown
  try { body = await c.req.json() } catch { return fail(c, 400, 'VALIDATION_ERROR', '補正資料格式不正確') }
  try { return ok(c, await correctMyApplicationPayment(c.env, c.get('member').id, c.req.param('id'), body)) }
  catch (error) { return handleError(c, error) }
})

/** 由 meRoutes 的 requireMember 驗證身分。 */
export async function listMyOrderApplications(c: Context<AppEnv>) {
  try { return ok(c, await getMyOrderApplications(c.env, c.get('member').id)) }
  catch (error) { return handleError(c, error) }
}
