import type { DbEnv } from '../db/client.js'
import { notifyDrawPublished } from './notification-service.js'
import { createDraft, deleteDraft, listDrawResults, publishResult } from '../repositories/draw-result-repository.js'
import { parseDraftInput, parseDrawEntityId } from '../utils/draw-result-validation.js'

export async function getAdminDrawResults(env: DbEnv) { return { results: await listDrawResults(env) } }
export async function createAdminDrawResult(env: DbEnv, adminId: string, body: unknown) { return { result: await createDraft(env, adminId, parseDraftInput(body)) } }
export async function publishAdminDrawResult(env: DbEnv, id: string) {
  const result = await publishResult(env, parseDrawEntityId(id, 'DR'))
  if (!result.already_published) await notifyDrawPublished(env, result.order_id)
  return result
}
export function deleteAdminDrawResult(env: DbEnv, id: string) { return deleteDraft(env, parseDrawEntityId(id, 'DR')) }
