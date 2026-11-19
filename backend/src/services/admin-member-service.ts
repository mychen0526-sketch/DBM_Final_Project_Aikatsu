import type { AdminMemberListResponse } from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import { listAdminMembers } from '../repositories/member-repository.js'

export async function getAdminMembers(
  env: DbEnv,
): Promise<AdminMemberListResponse> {
  return { members: await listAdminMembers(env) }
}