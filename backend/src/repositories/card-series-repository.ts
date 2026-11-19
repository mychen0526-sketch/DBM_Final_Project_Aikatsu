import type { CardSeries } from '@yuto-aikatsu/shared'
import { withDb, type DbEnv } from '../db/client.js'

type SeriesRow = {
  series_id: string
  series_no: string
  is_active: boolean
  description: string | null
  card_count: number
}

export async function listCardSeries(env: DbEnv): Promise<CardSeries[]> {
  return withDb(env, async sql => {
    const rows = await sql<SeriesRow[]>`
      SELECT s.series_id::text, s.series_no, s.is_active, s.description,
        COUNT(c.catalog_id)::int AS card_count
      FROM card_series s
      LEFT JOIN card_catalog c ON c.series_id = s.series_id
      GROUP BY s.series_id
      ORDER BY s.series_id
    `
    return rows.map(row => ({
      id: `S${row.series_id.padStart(3, '0')}`,
      series_number: Number(row.series_no),
      is_active: row.is_active,
      description: row.description,
      card_count: row.card_count,
    })).sort((a, b) => a.series_number - b.series_number)
  })
}
