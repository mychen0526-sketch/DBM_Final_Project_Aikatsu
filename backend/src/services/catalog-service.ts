import type { CatalogListResponse } from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import { listCatalog } from '../repositories/catalog-repository.js'

export async function getCatalog(env: DbEnv): Promise<CatalogListResponse> {
  const cards = await listCatalog(env)
  return { cards }
}
