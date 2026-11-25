import { Hono } from 'hono'
import type { NotificationMenu } from '@yuto-aikatsu/shared'
import { requireMember } from '../middleware/require-member.js'
import { getMyNotifications, readMyNotifications } from '../services/notification-service.js'
import type { AppEnv } from '../types/env.js'
import { ok } from '../utils/response.js'

const MENUS = new Set<NotificationMenu>([
  'order', 'orders', 'exchange', 'exchange-requests', 'shipments', 'admin-approvals',
])

export const notificationRoutes = new Hono<AppEnv>()
notificationRoutes.use('*', requireMember)

notificationRoutes.get('/', async (c) => ok(c, await getMyNotifications(c.env, c.get('member').id)))

notificationRoutes.post('/read', async (c) => {
  let body: unknown = {}
  try { body = await c.req.json() } catch { body = {} }
  const value = body && typeof body === 'object' && !Array.isArray(body) ? body as Record<string, unknown> : {}
  const menu = typeof value.menu === 'string' && MENUS.has(value.menu as NotificationMenu)
    ? value.menu as NotificationMenu
    : undefined
  const ids = Array.isArray(value.ids) ? value.ids.filter((id): id is string => typeof id === 'string') : undefined
  return ok(c, await readMyNotifications(c.env, c.get('member').id, { ids, menu }))
})
