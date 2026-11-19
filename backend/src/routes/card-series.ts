import { Hono } from 'hono'
import { hasDatabaseUrl } from '../db/client.js'
import { getCardSeries } from '../services/card-series-service.js'
import type { AppEnv } from '../types/env.js'
import { fail, ok } from '../utils/response.js'

export const cardSeriesRoutes = new Hono<AppEnv>()

cardSeriesRoutes.get('/', async c => {
  if (!hasDatabaseUrl(c.env)) {
    return fail(c, 500, 'DB_NOT_CONFIGURED', '資料庫尚未設定（請確認 backend/.dev.vars 的 DATABASE_URL）')
  }
  return ok(c, await getCardSeries(c.env))
})
