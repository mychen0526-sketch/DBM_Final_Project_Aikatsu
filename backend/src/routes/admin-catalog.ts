import { Hono } from 'hono'
import { requireAdmin } from '../middleware/auth.js'
import {
  CatalogEditError,
  parseCatalogId,
  parseCatalogUpdate,
  saveCatalogCard,
} from '../services/catalog-edit-service.js'
import type { AppEnv } from '../types/env.js'
import { fail, ok } from '../utils/response.js'

export const adminCatalogRoutes = new Hono<AppEnv>()

adminCatalogRoutes.use('*', requireAdmin())

/** PATCH /api/admin/catalog/:id：臨時校正卡面顯示資料。 */
adminCatalogRoutes.patch('/:id', async (c) => {
  try {
    const catalogId = parseCatalogId(c.req.param('id'))
    const input = parseCatalogUpdate(await c.req.json())
    const card = await saveCatalogCard(c.env, catalogId, input)
    return ok(c, { card })
  } catch (err) {
    if (err instanceof CatalogEditError) {
      return fail(c, err.status as 400 | 404 | 409, err.code, err.message)
    }
    if (err instanceof Error && err.message.includes('DATABASE_URL')) {
      return fail(c, 500, 'DB_NOT_CONFIGURED', '資料庫尚未設定（請確認 backend/.dev.vars 的 DATABASE_URL）')
    }
    throw err
  }
})
