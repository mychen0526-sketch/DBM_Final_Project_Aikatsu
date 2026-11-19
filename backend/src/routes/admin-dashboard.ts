import { Hono } from 'hono'
import { requireAdmin } from '../middleware/auth.js'
import { getAdminDashboard } from '../repositories/admin-dashboard-repository.js'
import type { AppEnv } from '../types/env.js'
import { ok } from '../utils/response.js'

export const adminDashboardRoutes = new Hono<AppEnv>()
adminDashboardRoutes.use('*', requireAdmin())
adminDashboardRoutes.get('/', async (c) => ok(c, await getAdminDashboard(c.env)))
