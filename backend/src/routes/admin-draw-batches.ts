import type {
  DrawBatchCreateRequest,
  DrawBatchStatusUpdateRequest,
  DrawBatchUpdateRequest,
} from '@yuto-aikatsu/shared'
import { Hono } from 'hono'
import { requireAdmin } from '../middleware/demo-auth.js'
import {
  NotFoundError,
  ValidationError,
  createAdminDrawBatch,
  getDrawBatches,
  setAdminDrawBatchStatus,
  updateAdminDrawBatch,
} from '../services/draw-batch-service.js'
import type { AppEnv } from '../types/env.js'
import { fail, ok } from '../utils/response.js'

export const adminDrawBatchRoutes = new Hono<AppEnv>()

adminDrawBatchRoutes.use('*', requireAdmin())

function handleServiceError(c: Parameters<typeof fail>[0], err: unknown) {
  if (err instanceof ValidationError) {
    return fail(c, 400, 'VALIDATION_ERROR', err.message)
  }
  if (err instanceof NotFoundError) {
    return fail(c, 404, 'NOT_FOUND', err.message)
  }
  if (err instanceof Error && err.message.includes('DATABASE_URL')) {
    return fail(
      c,
      500,
      'DB_NOT_CONFIGURED',
      '資料庫尚未設定（請確認 backend/.dev.vars 的 DATABASE_URL）',
    )
  }
  throw err
}

/** GET /api/admin/draw-batches */
adminDrawBatchRoutes.get('/', async (c) => {
  try {
    const data = await getDrawBatches(c.env)
    return ok(c, data)
  } catch (err) {
    return handleServiceError(c, err)
  }
})

/** POST /api/admin/draw-batches */
adminDrawBatchRoutes.post('/', async (c) => {
  try {
    const body = (await c.req.json()) as DrawBatchCreateRequest
    const data = await createAdminDrawBatch(c.env, body)
    return ok(c, data, 201)
  } catch (err) {
    return handleServiceError(c, err)
  }
})

/** PATCH /api/admin/draw-batches/:id */
adminDrawBatchRoutes.patch('/:id', async (c) => {
  try {
    const id = c.req.param('id')
    const body = (await c.req.json()) as DrawBatchUpdateRequest
    const data = await updateAdminDrawBatch(c.env, id, body)
    return ok(c, data)
  } catch (err) {
    return handleServiceError(c, err)
  }
})

/** PATCH /api/admin/draw-batches/:id/status */
adminDrawBatchRoutes.patch('/:id/status', async (c) => {
  try {
    const id = c.req.param('id')
    const body = (await c.req.json()) as DrawBatchStatusUpdateRequest
    const data = await setAdminDrawBatchStatus(c.env, id, body.status)
    return ok(c, data)
  } catch (err) {
    return handleServiceError(c, err)
  }
})
