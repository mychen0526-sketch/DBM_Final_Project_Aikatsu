import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { AppEnv } from '../types/env.js'
import { requireAdmin } from '../middleware/auth.js'
import { createAdminDrawResult, deleteAdminDrawResult, getAdminDrawResults, publishAdminDrawResult } from '../services/draw-result-service.js'
import { DrawResultError } from '../utils/draw-result-validation.js'
import { fail, ok } from '../utils/response.js'

export const adminDrawResultRoutes = new Hono<AppEnv>()
adminDrawResultRoutes.use('*', requireAdmin())
adminDrawResultRoutes.use('*', bodyLimit({ maxSize: 65536, onError: c => fail(c, 400, 'VALIDATION_ERROR', '抽卡資料超過 64 KiB') }))
async function handle(c: Context<AppEnv>, operation: () => Promise<unknown>, created = false) {
  try { return ok(c, await operation(), created ? 201 : 200) }
  catch (error) {
    if (error instanceof DrawResultError) return fail(c, error.status, error.code, error.message)
    throw error
  }
}
adminDrawResultRoutes.get('/', c => handle(c, () => getAdminDrawResults(c.env)))
adminDrawResultRoutes.post('/', async c => {
  let body: unknown
  try { body = await c.req.json() } catch { return fail(c, 400, 'VALIDATION_ERROR', '抽卡資料格式不正確') }
  return handle(c, () => createAdminDrawResult(c.env, c.get('member').id, body), true)
})
adminDrawResultRoutes.post('/:id/publish', c => handle(c, () => publishAdminDrawResult(c.env, c.req.param('id'))))
adminDrawResultRoutes.delete('/:id', c => handle(c, () => deleteAdminDrawResult(c.env, c.req.param('id'))))
