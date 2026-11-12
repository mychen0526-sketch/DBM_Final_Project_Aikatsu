import type { DrawBatchListResponse } from '@yuto-aikatsu/shared'
import {
  listDrawBatches,
  listOpenDrawBatches,
} from '../repositories/draw-batch-repository.js'

export async function getDrawBatches(options?: {
  openOnly?: boolean
}): Promise<DrawBatchListResponse> {
  const batches = options?.openOnly
    ? await listOpenDrawBatches()
    : await listDrawBatches()

  return { batches }
}
