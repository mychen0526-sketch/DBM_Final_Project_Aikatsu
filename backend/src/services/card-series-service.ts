import type { CardSeriesListResponse } from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import { listCardSeries } from '../repositories/card-series-repository.js'

export async function getCardSeries(env: DbEnv): Promise<CardSeriesListResponse> {
  return { series: await listCardSeries(env) }
}
