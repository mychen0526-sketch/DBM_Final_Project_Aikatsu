import type {
  AdminDrawResultCreateRequest,
  AdminOrderCreateRequest,
} from '@yuto-aikatsu/shared'
import { Hono } from 'hono'
import { requireAdmin } from '../middleware/auth.js'
import {
  AdminOrderConflictError,
  AdminOrderNotFoundError,
  AdminOrderValidationError,
  createAdminOrder,
  getAdminDrawResults,
  getAdminOrders,
  publishDrawResult,
  recordAdminDrawResult,
} from '../services/admin-order-service.js'
import type { AppEnv } from '../types/env.js'
import { fail, ok } from '../utils/response.js'

export const adminOrderRoutes = new Hono<AppEnv>()
adminOrderRoutes.use('*', requireAdmin())

function handleError(c: Parameters<typeof fail>[0], error: unknown) {
  if (error instanceof AdminOrderValidationError) {
    return fail(c, 400, 'VALIDATION_ERROR', error.message)
  }
  if (error instanceof AdminOrderNotFoundError) {
    return fail(c, 404, 'NOT_FOUND', error.message)
  }
  if (error instanceof AdminOrderConflictError) {
    return fail(c, 409, 'CONFLICT', error.message)
  }
  if (error instanceof Error && error.message.includes('DATABASE_URL')) {
    return fail(c, 500, 'DB_NOT_CONFIGURED', '資料庫尚未設定')
  }
  throw error
}

adminOrderRoutes.get('/', async (c) => {
  try {
    return ok(c, await getAdminOrders(c.env))
  } catch (error) {
    return handleError(c, error)
  }
})

adminOrderRoutes.post('/', async (c) => {
  let body: AdminOrderCreateRequest
  try {
    body = (await c.req.json()) as AdminOrderCreateRequest
  } catch {
    return fail(c, 400, 'VALIDATION_ERROR', '請提供有效的 JSON 請求內容')
  }
  try {
    return ok(c, await createAdminOrder(c.env, body), 201)
  } catch (error) {
    return handleError(c, error)
  }
})

adminOrderRoutes.post('/:id/draw-results', async (c) => {
  let body: Omit<AdminDrawResultCreateRequest, 'order_id'>
  try {
    body = (await c.req.json()) as Omit<AdminDrawResultCreateRequest, 'order_id'>
  } catch {
    return fail(c, 400, 'VALIDATION_ERROR', '請提供有效的 JSON 請求內容')
  }
  try {
    return ok(
      c,
      await recordAdminDrawResult(c.env, {
        ...body,
        order_id: c.req.param('id'),
      }),
      201,
    )
  } catch (error) {
    return handleError(c, error)
  }
})

export const adminDrawResultRoutes = new Hono<AppEnv>()
adminDrawResultRoutes.use('*', requireAdmin())
adminDrawResultRoutes.get('/', async (c) => {
  try {
    return ok(c, await getAdminDrawResults(c.env))
  } catch (error) {
    return handleError(c, error)
  }
})

adminDrawResultRoutes.post('/:id/publish', async (c) => {
  try {
    return ok(c, await publishDrawResult(c.env, c.req.param('id')))
  } catch (error) {
    return handleError(c, error)
  }
})
