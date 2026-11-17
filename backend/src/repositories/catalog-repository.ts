import type { CatalogCard } from '@yuto-aikatsu/shared'
import { withDb, type DbEnv } from '../db/client.js'

type CatalogRow = {
  catalog_id: string
  card_code: string | null
  series_no: string
  character_name: string
  rarity: string
  outfit_name: string
  part: string
  image_url: string | null
  source_url: string | null
}

export async function listCatalog(env: DbEnv): Promise<CatalogCard[]> {
  return withDb(env, async (sql) => {
    const rows = await sql<CatalogRow[]>`
      SELECT
        c.catalog_id::text AS catalog_id,
        c.card_code,
        s.series_no,
        c.character_name,
        c.rarity,
        c.outfit_name,
        c.part,
        c.image_url,
        c.source_url
      FROM card_catalog c
      JOIN card_series s ON s.series_id = c.series_id
      ORDER BY c.series_id ASC, c.card_code ASC NULLS LAST, c.catalog_id ASC
    `

    return rows.map((row) => ({
      catalog_id: `C${row.catalog_id.padStart(3, '0')}`,
      card_code: row.card_code,
      series_number: Number(row.series_no),
      character_name: row.character_name,
      rarity: row.rarity,
      outfit_name: row.outfit_name,
      part: row.part,
      image_url: row.image_url,
      source_url: row.source_url,
    }))
  })
}
