import type { CardExchangeStatus } from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import { listMemberCards } from '../repositories/card-instance-repository.js'
import { DrawResultError } from '../utils/draw-result-validation.js'

export async function getMyCards(env: DbEnv, memberId: string, status?: string) {
  if (status !== undefined && !['Available', 'Locked', 'Exchanged'].includes(status)) throw new DrawResultError(400, 'VALIDATION_ERROR', '卡片狀態不正確')
  return { cards: await listMemberCards(env, memberId, status as CardExchangeStatus | undefined) }
}
