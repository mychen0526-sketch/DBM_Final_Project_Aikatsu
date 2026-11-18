import type { DbEnv } from '../db/client.js'
import { createDraft, deleteDraft, listDrawResults, publishResult } from '../repositories/draw-result-repository.js'
import { parseDraftInput, parseDrawEntityId } from '../utils/draw-result-validation.js'

export async function getAdminDrawResults(env: DbEnv) { return { results: await listDrawResults(env) } }
export async function createAdminDrawResult(env: DbEnv, adminId: string, body: unknown) { return { result: await createDraft(env, adminId, parseDraftInput(body)) } }
export function publishAdminDrawResult(env: DbEnv, id: string) { return publishResult(env, parseDrawEntityId(id, 'DR')) }
export function deleteAdminDrawResult(env: DbEnv, id: string) { return deleteDraft(env, parseDrawEntityId(id, 'DR')) }
