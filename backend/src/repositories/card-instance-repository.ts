import type { CardAttribute, CardExchangeStatus, CardInstance } from '@yuto-aikatsu/shared'
import { withDb, type DbEnv } from '../db/client.js'

const ATTRIBUTES = new Set<CardAttribute>(['cute', 'cool', 'sexy', 'pop'])

function asAttribute(value: string | null): CardAttribute | null {
  if (value && ATTRIBUTES.has(value as CardAttribute)) return value as CardAttribute
  return null
}

export async function listMemberCards(env: DbEnv, memberId: string, status?: CardExchangeStatus): Promise<CardInstance[]> {
  return withDb(env, async sql => {
    const rows = await sql`
      SELECT i.instance_id::text, i.catalog_id::text, i.result_id::text, i.current_owner_id::text,
        i.original_owner_id::text, i.exchange_status, i.acquired_at, c.card_code, c.character_name,
        c.rarity, c.part, c.attribute, c.brand, c.image_url, c.outfit_name, s.series_no, s.description AS series_description,
        b.batch_id::text, b.batch_name,
        EXISTS (
          SELECT 1 FROM shipment_items si
          JOIN shipments sh ON sh.shipment_id = si.shipment_id
          WHERE si.card_instance_id = i.instance_id AND sh.status = 'Shipped'
        ) AS shipped,
        EXISTS (SELECT 1 FROM shipment_items si JOIN shipments sh ON sh.shipment_id = si.shipment_id
          WHERE si.card_instance_id = i.instance_id AND sh.status <> 'Cancelled') AS in_active_shipment
      FROM card_instances i JOIN card_catalog c ON c.catalog_id = i.catalog_id JOIN card_series s ON s.series_id = c.series_id
      JOIN draw_results r ON r.result_id = i.result_id JOIN orders o ON o.order_id = r.order_id
      JOIN draw_batches b ON b.batch_id = o.batch_id
      WHERE i.current_owner_id = ${memberId} AND r.status = 'Published'
        ${status ? sql`AND i.exchange_status = ${status}` : sql``}
      ORDER BY i.acquired_at DESC, i.instance_id DESC
    `
    return rows.map(row => ({
      id: `I${row.instance_id.padStart(3, '0')}`, catalog_id: `C${row.catalog_id.padStart(3, '0')}`,
      result_id: `DR${row.result_id.padStart(3, '0')}`, name: `${row.character_name}・${row.outfit_name}${row.part}`,
      card_code: row.card_code, character_name: row.character_name, rarity: row.rarity, part: row.part,
      attribute: asAttribute(row.attribute ?? null),
      brand: row.brand,
      image_url: row.image_url,
      series_number: Number(row.series_no),
      series_description: row.series_description ?? null,
      batch_id: `B${row.batch_id.padStart(3, '0')}`, batch_name: row.batch_name,
      current_owner_id: row.current_owner_id, original_owner_id: row.original_owner_id,
      exchange_status: row.exchange_status,
      shipped: Boolean(row.shipped),
      in_active_shipment: Boolean(row.in_active_shipment),
      acquired_at: new Date(row.acquired_at).toISOString(),
    }))
  })
}
