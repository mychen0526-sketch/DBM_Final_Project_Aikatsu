import type { DrawBatch } from '@yuto-aikatsu/shared'
import { mockDrawBatches } from '../data/mocks/draw-batches.js'

/**
 * Phase 1：從 Mock 讀取。
 * 之後此層改為 SQL（建議 postgres.js），前端與 routes 不必大改。
 */
export async function listDrawBatches(): Promise<DrawBatch[]> {
  return mockDrawBatches
}

export async function listOpenDrawBatches(): Promise<DrawBatch[]> {
  const all = await listDrawBatches()
  return all.filter((b) => b.status === 'Open')
}
