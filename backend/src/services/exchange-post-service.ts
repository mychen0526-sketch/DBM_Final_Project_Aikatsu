import type { ExchangePostInput } from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import { listExchangePosts, getExchangePost, saveExchangePost, deleteExchangePost, listPostComments, addPostComment, deletePostComment } from '../repositories/exchange-post-repository.js'
import { notifyPostComment } from './notification-service.js'
import { parseExchangePost, parseCommentBody, parsePostId, parsePostQuery } from '../utils/exchange-post-validation.js'
export { ExchangePostError } from '../utils/exchange-post-validation.js'
export { exchangePostStats as getPostStats } from '../repositories/exchange-post-repository.js'

export function listPosts(env: DbEnv, memberId: string, query: Record<string, string>) {
  return listExchangePosts(env, parsePostQuery(query, memberId))
}
export function getPost(env: DbEnv, id: string) {
  return getExchangePost(env, parsePostId(id))
}
export function savePost(env: DbEnv, memberId: string, body: unknown, id?: string) {
  const input: ExchangePostInput = parseExchangePost(body)
  return saveExchangePost(env, memberId, input, id === undefined ? undefined : parsePostId(id))
}
export function removePost(env: DbEnv, memberId: string, id: string) {
  return deleteExchangePost(env, memberId, parsePostId(id))
}
export function listComments(env: DbEnv, postId: string) {
  return listPostComments(env, parsePostId(postId))
}
export async function addComment(env: DbEnv, memberId: string, postId: string, body: unknown) {
  const parsedId = parsePostId(postId)
  const result = await addPostComment(env, memberId, parsedId, parseCommentBody(body))
  await notifyPostComment(env, memberId, parsedId)
  return result
}
export function removeComment(env: DbEnv, memberId: string, postId: string, commentId: string) {
  return deletePostComment(env, memberId, parsePostId(postId), parsePostId(commentId))
}
