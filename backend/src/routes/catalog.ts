import { Hono } from 'hono'
import { hasDatabaseUrl } from '../db/client.js'
import { getCatalog } from '../services/catalog-service.js'
import type { AppEnv } from '../types/env.js'
import { fail, ok } from '../utils/response.js'

export const catalogRoutes = new Hono<AppEnv>()

/** GET /api/catalog：取得卡面圖鑑列表。 */
catalogRoutes.get('/', async (c) => {
  if (!hasDatabaseUrl(c.env)) {
    return fail(
      c,
      500,
      'DB_NOT_CONFIGURED',
      '資料庫尚未設定（請確認 backend/.dev.vars 的 DATABASE_URL）',
    )
  }

  const data = await getCatalog(c.env)
  return ok(c, data)
})
