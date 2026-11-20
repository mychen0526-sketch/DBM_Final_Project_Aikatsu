import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { requireMember } from '../middleware/require-member.js'
import { ExchangePostError, listPosts, getPost, getPostStats, savePost, removePost, listComments, addComment, removeComment } from '../services/exchange-post-service.js'
import type { AppEnv } from '../types/env.js'
import { fail, ok } from '../utils/response.js'

export const exchangePostRoutes = new Hono<AppEnv>()
exchangePostRoutes.use('*', requireMember)
exchangePostRoutes.use('*', bodyLimit({ maxSize: 32768, onError: (c) => fail(c, 400, 'VALIDATION_ERROR', '貼文資料過長') }))
exchangePostRoutes.onError((error, c) => {
  if (error instanceof ExchangePostError) return fail(c, error.status, error.code, error.message)
  throw error
})
exchangePostRoutes.get('/', async (c) => ok(c, await listPosts(c.env, c.get('member').id, c.req.query())))
exchangePostRoutes.get('/stats', async (c) => ok(c, await getPostStats(c.env, c.get('member').id)))
exchangePostRoutes.get('/:id/comments', async (c) => ok(c, await listComments(c.env, c.req.param('id'))))
exchangePostRoutes.post('/:id/comments', async (c) => {
  let body: unknown
  try { body = await c.req.json() } catch { return fail(c, 400, 'VALIDATION_ERROR', '留言格式不正確') }
  return ok(c, await addComment(c.env, c.get('member').id, c.req.param('id'), body), 201)
})
exchangePostRoutes.delete('/:id/comments/:commentId', async (c) => {
  const comment_count = await removeComment(c.env, c.get('member').id, c.req.param('id'), c.req.param('commentId'))
  return ok(c, { deleted: true, comment_count })
})
exchangePostRoutes.get('/:id', async (c) => ok(c, { post: await getPost(c.env, c.req.param('id')) }))
for (const method of ['post', 'patch'] as const) {
  exchangePostRoutes[method](method === 'post' ? '/' : '/:id', async (c) => {
    let body: unknown
    try { body = await c.req.json() } catch { return fail(c, 400, 'VALIDATION_ERROR', '貼文資料格式不正確') }
    const id = method === 'patch' ? c.req.param('id')! : undefined
    const post = await savePost(c.env, c.get('member').id, body, id)
    return ok(c, { post }, method === 'post' ? 201 : 200)
  })
}
exchangePostRoutes.delete('/:id', async (c) => {
  await removePost(c.env, c.get('member').id, c.req.param('id'))
  return ok(c, { deleted: true })
})
