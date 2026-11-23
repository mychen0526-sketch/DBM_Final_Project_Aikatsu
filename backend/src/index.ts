import { Hono } from 'hono'
import { exchangeRequestRoutes, adminExchangeRequestRoutes } from './routes/exchange-requests.js'
import { expireExchangeRequests } from './services/exchange-request-service.js'
import type { Bindings } from './types/env.js'
import { cors } from 'hono/cors'
import { authRoutes } from './routes/auth.js'
import { adminRegistrationRoutes } from './routes/admin-registrations.js'
import { adminMemberRoutes } from './routes/admin-members.js'
import { adminShippingRoutes } from './routes/admin-shipments.js'
import { adminDashboardRoutes } from './routes/admin-dashboard.js'
import { adminCatalogRoutes } from './routes/admin-catalog.js'
import { adminSiteSettingsRoutes, siteSettingsRoutes } from './routes/site-settings.js'
import { adminDrawBatchRoutes } from './routes/admin-draw-batches.js'
import { catalogRoutes } from './routes/catalog.js'
import { exchangePostRoutes } from './routes/exchange-posts.js'
import { cardSeriesRoutes } from './routes/card-series.js'
import { drawBatchRoutes } from './routes/draw-batches.js'
import { healthRoutes } from './routes/health.js'
import { notificationRoutes } from './routes/notifications.js'
import { meRoutes } from './routes/me.js'
import { orderApplicationRoutes } from './routes/order-applications.js'
import { adminOrderApplicationRoutes } from './routes/admin-order-applications.js'
import { adminOrderRoutes } from './routes/orders.js'
import { adminDrawResultRoutes } from './routes/admin-draw-results.js'
import type { AppEnv } from './types/env.js'
import { fail } from './utils/response.js'

const app = new Hono<AppEnv>()

app.use(
  '*',
  cors({
    origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
    allowHeaders: ['Content-Type', 'X-Requested-With'],
    credentials: true,
    allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  }),
)

// JSON mutation requests require a custom header, which cross-origin forms cannot send.
app.use('/api/*', async (c, next) => {
  c.header('Cache-Control', 'no-store')
  if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
    if (c.req.header('X-Requested-With') !== 'YutoApp') {
      return fail(c, 403, 'INVALID_REQUEST', '請從網站操作')
    }
    const origin = c.req.header('Origin')
    const ownOrigin = new URL(c.req.url).origin
    const localOrigins = ['http://127.0.0.1:5173', 'http://localhost:5173']
    if (origin && origin !== ownOrigin &&
      !(c.env.APP_ENV === 'development' && localOrigins.includes(origin))) {
      return fail(c, 403, 'INVALID_ORIGIN', '不允許的請求來源')
    }
  }
  await next()
})
app.route('/api/auth', authRoutes)
app.route('/api/admin/registrations', adminRegistrationRoutes)
app.route('/api/admin/members', adminMemberRoutes)
app.route('/api/admin/shipping', adminShippingRoutes)
app.route('/api/admin/dashboard', adminDashboardRoutes)
app.route('/api/health', healthRoutes)
app.route('/api/notifications', notificationRoutes)
app.route('/api/me', meRoutes)
app.route('/api/order-applications', orderApplicationRoutes)
app.route('/api/admin/order-applications', adminOrderApplicationRoutes)
app.route('/api/admin/orders', adminOrderRoutes)
app.route('/api/admin/draw-results', adminDrawResultRoutes)
app.route('/api/draw-batches', drawBatchRoutes)
app.route('/api/catalog', catalogRoutes)
app.route('/api/exchange-posts', exchangePostRoutes)
app.route('/api/exchange-requests', exchangeRequestRoutes)
app.route('/api/admin/exchange-requests', adminExchangeRequestRoutes)
app.route('/api/card-series', cardSeriesRoutes)
app.route('/api/admin/draw-batches', adminDrawBatchRoutes)
app.route('/api/admin/catalog', adminCatalogRoutes)
app.route('/api/site-settings', siteSettingsRoutes)
app.route('/api/admin/settings', adminSiteSettingsRoutes)

app.notFound((c) =>
  fail(c, 404, 'NOT_FOUND', `找不到路徑：${c.req.path}`),
)

app.onError((err, c) => {
  console.error(err)
  const message = err instanceof Error ? err.message : String(err)
  if (
    message.includes('password authentication') ||
    message.includes('ECONNREFUSED') ||
    message.includes('connect_timeout')
  ) {
    return fail(
      c,
      500,
      'DB_CONNECTION_ERROR',
      '資料庫連線失敗，請確認 npm run db:up 與 backend/.dev.vars 的 DATABASE_URL（埠 5433）',
    )
  }
  return fail(c, 500, 'INTERNAL_ERROR', '伺服器發生未預期錯誤')
})

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Bindings) {
    for (let i = 0; i < 10; i++) if (await expireExchangeRequests(env) < 100) break
  },
}
