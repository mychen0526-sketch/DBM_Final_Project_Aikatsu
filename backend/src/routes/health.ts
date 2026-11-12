import { Hono } from 'hono'
import { ok } from '../utils/response.js'

export const healthRoutes = new Hono()

healthRoutes.get('/', (c) => {
  return ok(c, {
    status: 'ok',
    service: 'yuto-aikatsu-api',
    phase: 1,
    message: 'Workers API 運作中（目前使用 Mock Data）',
    timestamp: new Date().toISOString(),
  })
})
