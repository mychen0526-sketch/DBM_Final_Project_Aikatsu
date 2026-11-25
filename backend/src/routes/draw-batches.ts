import { Hono } from 'hono'
import { getDrawBatches } from '../services/draw-batch-service.js'
import type { AppEnv } from '../types/env.js'
import { ok } from '../utils/response.js'

export const drawBatchRoutes = new Hono<AppEnv>()

/**
 * GET /api/draw-batches
 * Query: open_only=true 只回傳開放中的批次
 */
drawBatchRoutes.get('/', async (c) => {
  const openOnly = c.req.query('open_only') === 'true'
  const data = await getDrawBatches(c.env, { openOnly })
  return ok(c, {
    batches: data.batches.filter((batch) => batch.status !== 'Cancelled'),
  })
})
