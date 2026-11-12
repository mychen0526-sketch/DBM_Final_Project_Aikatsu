import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { demoAuth, type AppVariables } from './middleware/demo-auth.js'
import { drawBatchRoutes } from './routes/draw-batches.js'
import { healthRoutes } from './routes/health.js'
import { fail } from './utils/response.js'

const app = new Hono<{ Variables: AppVariables }>()

app.use(
  '*',
  cors({
    origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
    allowHeaders: ['Content-Type', 'X-Demo-Role'],
    allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  }),
)

app.use('*', demoAuth)

app.route('/api/health', healthRoutes)
app.route('/api/draw-batches', drawBatchRoutes)

app.notFound((c) =>
  fail(c, 404, 'NOT_FOUND', `找不到路徑：${c.req.path}`),
)

app.onError((err, c) => {
  console.error(err)
  return fail(c, 500, 'INTERNAL_ERROR', '伺服器發生未預期錯誤')
})

export default app
