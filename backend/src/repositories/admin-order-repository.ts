import type { AdminDrawResult, AdminOrder, AdminOrderCreateRequest } from '@yuto-aikatsu/shared'
import { withDb, type DbEnv } from '../db/client.js'

type OrderRow = {
  order_id: number | string
  member_id: number | string
  member_nickname: string
  batch_id: number | string
  draw_cnt: number
  drawn_count: number
  total_price: number
  status: AdminOrder['status']
}

export function formatOrderId(id: number | string) {
  return `O${String(id).padStart(3, '0')}`
}

export function parseOrderId(value: string): number | null {
  const match = /^O?0*(\d+)$/i.exec(value.trim())
  if (!match) return null
  const id = Number(match[1])
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

export function parseBatchId(value: string): number | null {
  const match = /^B?0*(\d+)$/i.exec(value.trim())
  if (!match) return null
  const id = Number(match[1])
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

export function parseCatalogId(value: string): number | null {
  const match = /^C?0*(\d+)$/i.exec(value.trim())
  if (!match) return null
  const id = Number(match[1])
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function mapOrder(row: OrderRow): AdminOrder {
  return {
    id: formatOrderId(row.order_id),
    member_id: String(row.member_id),
    member_nickname: row.member_nickname,
    batch_id: `B${String(row.batch_id).padStart(3, '0')}`,
    draw_count: Number(row.draw_cnt),
    drawn_count: Number(row.drawn_count),
    total_price: Number(row.total_price),
    status: row.status,
  }
}

export async function listAdminOrders(env: DbEnv): Promise<AdminOrder[]> {
  return withDb(env, async (sql) => {
    const rows = await sql`
      SELECT
        o.order_id,
        o.member_id,
        m.nickname AS member_nickname,
        o.batch_id,
        o.draw_cnt,
        COUNT(ci.instance_id)::int AS drawn_count,
        o.total_price,
        o.status
      FROM orders o
      JOIN members m ON m.member_id = o.member_id
      LEFT JOIN draw_results dr ON dr.order_id = o.order_id
      LEFT JOIN card_instances ci ON ci.result_id = dr.result_id
      GROUP BY o.order_id, m.nickname
      ORDER BY o.order_id DESC
    `
    return (rows as unknown as OrderRow[]).map(mapOrder)
  })
}

export async function listAdminDrawResults(env: DbEnv): Promise<AdminDrawResult[]> {
  return withDb(env, async (sql) => {
    const rows = await sql`
      SELECT
        dr.result_id,
        dr.order_id,
        dr.drawn_at,
        dr.status,
        COALESCE(
          JSON_AGG(JSON_BUILD_OBJECT(
            'catalog_id', 'C' || LPAD(card_counts.catalog_id::text, 3, '0'),
            'quantity', card_counts.quantity
          )) FILTER (WHERE card_counts.catalog_id IS NOT NULL),
          '[]'::json
        ) AS items
      FROM draw_results dr
      JOIN orders o ON o.order_id = dr.order_id
      LEFT JOIN (
        SELECT result_id, catalog_id, COUNT(*)::int AS quantity
        FROM card_instances
        GROUP BY result_id, catalog_id
      ) card_counts ON card_counts.result_id = dr.result_id
      GROUP BY dr.result_id, o.order_id
      ORDER BY dr.drawn_at DESC, dr.result_id DESC
    `
    return (rows as unknown as Array<{
      result_id: number | string
      order_id: number | string
      drawn_at: Date | string
      status: string
      items: Array<{ catalog_id: string; quantity: number }>
    }>).map((row) => ({
      id: `DR${String(row.result_id).padStart(3, '0')}`,
      order_id: formatOrderId(row.order_id),
      drawn_at: row.drawn_at instanceof Date
        ? row.drawn_at.toISOString().slice(0, 10)
        : String(row.drawn_at).slice(0, 10),
      items: row.items,
      published: row.status === 'Published',
    }))
  })
}

export async function createAdminOrder(
  env: DbEnv,
  memberId: number,
  batchId: number,
  drawCount: number,
  totalPrice: number,
): Promise<AdminOrder | 'member_unavailable' | 'batch_not_found'> {
  return withDb(env, async (sql) => {
    const result = await sql.begin(async (tx) => {
      const members = await tx`
        SELECT member_id
        FROM members
        WHERE member_id = ${memberId}
          AND approval_status = 'Approved'
          AND account_status = 'Active'
          AND role = 'User'
        FOR SHARE
      `
      if (!members.length) return 'member_unavailable' as const

      const batches = await tx`
        SELECT unit_price
        FROM draw_batches
        WHERE batch_id = ${batchId}
        FOR SHARE
      `
      if (!batches.length) return 'batch_not_found' as const

      const batch = batches[0] as { unit_price: number }
      const inserted = await tx`
        INSERT INTO orders (
          member_id, batch_id, draw_cnt, status,
          unit_price_snapshot, total_price
        ) VALUES (
          ${memberId}, ${batchId}, ${drawCount}, 'Pending_Draw',
          ${Number(batch.unit_price)}, ${totalPrice}
        )
        RETURNING order_id
      `
      return Number((inserted[0] as { order_id: number | string }).order_id)
    })

    if (result === 'member_unavailable' || result === 'batch_not_found') return result
    const rows = await sql`
      SELECT o.order_id, o.member_id, m.nickname AS member_nickname,
        o.batch_id, o.draw_cnt, 0::int AS drawn_count, o.total_price, o.status
      FROM orders o JOIN members m ON m.member_id = o.member_id
      WHERE o.order_id = ${result}
    `
    return mapOrder((rows as unknown as OrderRow[])[0])
  })
}

export interface DrawItemInput {
  catalog_id: number
  quantity: number
}

export async function createAdminDrawResult(
  env: DbEnv,
  orderId: number,
  drawnAt: string,
  items: DrawItemInput[],
): Promise<
  | { kind: 'created'; id: string; card_instance_ids: string[] }
  | { kind: 'order_not_found' | 'order_complete' | 'series_mismatch' }
> {
  return withDb(env, (sql) =>
    sql.begin(async (tx) => {
      const orderRows = await tx`
        SELECT o.member_id, o.batch_id, o.draw_cnt, b.series_id
        FROM orders o
        JOIN draw_batches b ON b.batch_id = o.batch_id
        WHERE o.order_id = ${orderId}
        FOR UPDATE OF o
      `
      const order = (orderRows as unknown as {
        member_id: number | string
        batch_id: number | string
        draw_cnt: number
        series_id: number | string
      }[])[0]
      if (!order) return { kind: 'order_not_found' as const }

      const countRows = await tx`
        SELECT COUNT(ci.instance_id)::int AS drawn_count
        FROM draw_results dr
        JOIN card_instances ci ON ci.result_id = dr.result_id
        WHERE dr.order_id = ${orderId}
      `
      const drawnCount = Number((countRows[0] as { drawn_count: number }).drawn_count)
      const total = items.reduce((sum, item) => sum + item.quantity, 0)
      if (drawnCount + total > Number(order.draw_cnt)) {
        return { kind: 'order_complete' as const }
      }

      for (const item of items) {
        const catalogRows = await tx`
          SELECT catalog_id
          FROM card_catalog
          WHERE catalog_id = ${item.catalog_id}
            AND series_id = ${Number(order.series_id)}
        `
        if (!catalogRows.length) return { kind: 'series_mismatch' as const }
      }

      const resultRows = await tx`
        INSERT INTO draw_results (order_id, drawn_at, status)
        VALUES (${orderId}, ${drawnAt}, 'Draft')
        RETURNING result_id
      `
      const resultId = Number((resultRows[0] as { result_id: number | string }).result_id)
      const cardIds: string[] = []

      for (const item of items) {
        const cardRows = await tx`
          INSERT INTO card_instances (
            catalog_id, result_id, current_owner_id, original_owner_id
          )
          SELECT ${item.catalog_id}, ${resultId}, ${Number(order.member_id)}, ${Number(order.member_id)}
          FROM generate_series(1, ${item.quantity})
          RETURNING instance_id
        `
        cardIds.push(...(cardRows as unknown as { instance_id: number | string }[])
          .map((row) => `I${String(row.instance_id).padStart(3, '0')}`))
      }

      const nextDrawn = drawnCount + total
      await tx`
        UPDATE orders
        SET status = ${nextDrawn >= Number(order.draw_cnt) ? 'Completed' : 'Drawing'}
        WHERE order_id = ${orderId}
      `

      return {
        kind: 'created' as const,
        id: `DR${String(resultId).padStart(3, '0')}`,
        card_instance_ids: cardIds,
      }
    }),
  )
}

export async function publishAdminDrawResult(
  env: DbEnv,
  resultId: number,
): Promise<boolean> {
  return withDb(env, async (sql) => {
    const rows = await sql`
      UPDATE draw_results
      SET status = 'Published', published_at = NOW()
      WHERE result_id = ${resultId} AND status = 'Draft'
      RETURNING result_id
    `
    return rows.length > 0
  })
}