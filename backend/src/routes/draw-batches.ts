import { Hono } from 'hono'
import { getDrawBatches } from '../services/draw-batch-service.js'
import { ok } from '../utils/response.js'

export const drawBatchRoutes = new Hono()

/**
 * GET /api/draw-batches
 * Query: open_only=true 只回傳開放中的批次
 */
drawBatchRoutes.get('/', async (c) => {
  const openOnly = c.req.query('open_only') === 'true'
  const data = await getDrawBatches({ openOnly })
  return ok(c, data)
})
