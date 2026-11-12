import { Hono } from 'hono'
import { hasDatabaseUrl } from '../db/client.js'
import type { AppEnv } from '../types/env.js'
import { ok } from '../utils/response.js'

export const healthRoutes = new Hono<AppEnv>()

healthRoutes.get('/', (c) => {
  const dbReady = hasDatabaseUrl(c.env)
  return ok(c, {
    status: 'ok',
    service: 'yuto-aikatsu-api',
    phase: 1,
    database: dbReady ? 'configured' : 'mock',
    message: dbReady
      ? 'Workers API 運作中（已設定 DATABASE_URL）'
      : 'Workers API 運作中（尚未設定 DATABASE_URL，讀取走 Mock）',
    timestamp: new Date().toISOString(),
  })
})
