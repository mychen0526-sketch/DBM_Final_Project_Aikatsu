import type { CardAttribute, CatalogCard, CatalogCardUpdateRequest } from '@yuto-aikatsu/shared'
import { withDb, type DbEnv } from '../db/client.js'

const ATTRIBUTES = new Set<CardAttribute>(['cute', 'cool', 'sexy', 'pop'])

function asAttribute(value: string | null): CardAttribute | null {
  if (value && ATTRIBUTES.has(value as CardAttribute)) return value as CardAttribute
  return null
}

type CatalogRow = {
  catalog_id: string
  card_code: string | null
  series_no: string
  character_name: string
  rarity: string
  outfit_name: string
  part: string
  attribute: string | null
  brand: string
  image_url: string | null
  source_url: string | null
}

function mapRow(row: CatalogRow): CatalogCard {
  return {
    catalog_id: `C${row.catalog_id.padStart(3, '0')}`,
    card_code: row.card_code,
    series_number: Number(row.series_no),
    character_name: row.character_name,
    rarity: row.rarity,
    outfit_name: row.outfit_name,
    part: row.part,
    attribute: asAttribute(row.attribute),
    brand: row.brand,
    image_url: row.image_url,
    source_url: row.source_url,
  }
}

const CARD_SQL = `
  SELECT
    c.catalog_id::text AS catalog_id,
    c.card_code,
    s.series_no,
    c.character_name,
    c.rarity,
    c.outfit_name,
    c.part,
    c.attribute,
    c.brand,
    c.image_url,
    c.source_url
  FROM card_catalog c
  JOIN card_series s ON s.series_id = c.series_id
`

export async function listCatalog(env: DbEnv): Promise<CatalogCard[]> {
  return withDb(env, async (sql) => {
    const rows = await sql<CatalogRow[]>`
      ${sql.unsafe(CARD_SQL)}
      ORDER BY c.series_id ASC, c.card_code ASC NULLS LAST, c.catalog_id ASC
    `
    return rows.map(mapRow)
  })
}

export async function updateCatalogCard(
  env: DbEnv,
  catalogId: number,
  input: CatalogCardUpdateRequest,
): Promise<CatalogCard | 'missing-series' | null> {
  return withDb(env, async (sql) => {
    const series = await sql<{ series_id: string }[]>`
      SELECT series_id::text AS series_id
      FROM card_series
      WHERE series_no = ${String(input.series_number)}
      ORDER BY series_id ASC
      LIMIT 1
    `
    const seriesId = Number(series[0]?.series_id)
    if (!Number.isSafeInteger(seriesId)) return 'missing-series'

    const updated = await sql`
      UPDATE card_catalog
      SET
        series_id = ${seriesId},
        character_name = ${input.character_name},
        rarity = ${input.rarity},
        outfit_name = ${input.outfit_name},
        part = ${input.part},
        attribute = ${input.attribute},
        brand = ${input.brand}
      WHERE catalog_id = ${catalogId}
      RETURNING catalog_id
    `
    if (!updated.length) return null

    const rows = await sql<CatalogRow[]>`
      ${sql.unsafe(CARD_SQL)}
      WHERE c.catalog_id = ${catalogId}
    `
    return rows[0] ? mapRow(rows[0]) : null
  })
}
