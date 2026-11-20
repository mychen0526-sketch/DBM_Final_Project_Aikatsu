import { Hono } from 'hono'
import { requireAdmin } from '../middleware/auth.js'
import { requireMember } from '../middleware/require-member.js'
import { SiteSettingsError, getSiteSettings, saveSiteSettings } from '../services/site-settings-service.js'
import type { AppEnv } from '../types/env.js'
import { fail, ok } from '../utils/response.js'

function handleError(c: Parameters<typeof fail>[0], error: unknown) {
  if (error instanceof SiteSettingsError) return fail(c, error.status, error.code, error.message)
  if (error instanceof Error && error.message.includes('DATABASE_URL')) {
    return fail(c, 500, 'DB_NOT_CONFIGURED', '資料庫尚未設定')
  }
  throw error
}

export const siteSettingsRoutes = new Hono<AppEnv>()
siteSettingsRoutes.use('*', requireMember)
siteSettingsRoutes.get('/', async (c) => {
  try {
    return ok(c, await getSiteSettings(c.env))
  } catch (error) {
    return handleError(c, error)
  }
})

export const adminSiteSettingsRoutes = new Hono<AppEnv>()
adminSiteSettingsRoutes.use('*', requireAdmin())
adminSiteSettingsRoutes.get('/', async (c) => {
  try {
    return ok(c, await getSiteSettings(c.env))
  } catch (error) {
    return handleError(c, error)
  }
})
adminSiteSettingsRoutes.patch('/', async (c) => {
  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return fail(c, 400, 'VALIDATION_ERROR', '請提供有效的 JSON 請求內容')
  }
  try {
    return ok(c, await saveSiteSettings(c.env, body))
  } catch (error) {
    return handleError(c, error)
  }
})
