import { calculateManualOrderTotal, type AdminOrder, type ManualOrderCreateRequest, type ManualOrderCreateResponse } from '@yuto-aikatsu/shared'
import type postgres from 'postgres'
import { withDb, type DbEnv } from '../db/client.js'
import { ManualOrderError } from '../utils/manual-order-validation.js'

async function readOrders(sql: postgres.Sql | postgres.TransactionSql, memberId?: string, orderId?: string): Promise<AdminOrder[]> {
    const rows = await sql`
      SELECT o.order_id::text, o.member_id::text, m.nickname, o.batch_id::text, b.batch_name, s.series_no,
        o.application_id::text, o.draw_cnt, o.unit_price_snapshot, o.total_price, o.status, o.created_at, o.created_by_admin_id::text,
        (SELECT COALESCE(sum(r.card_count), 0)::int FROM draw_results r WHERE r.order_id = o.order_id) AS recorded_count,
        COALESCE((SELECT jsonb_agg(published_result ORDER BY published_result.drawn_at, published_result.id) FROM (
          SELECT r.result_id::text AS id, r.drawn_at, TRUE AS published,
            COALESCE((SELECT jsonb_agg(jsonb_build_object('catalog_id', c.catalog_id::text,
              'card_code', c.card_code, 'catalog_name', c.character_name || '・' || c.outfit_name || c.part,
              'image_url', c.image_url, 'quantity', q.quantity) ORDER BY c.catalog_id)
              FROM (SELECT i.catalog_id, count(*)::int AS quantity FROM card_instances i WHERE i.result_id = r.result_id GROUP BY i.catalog_id) q
              JOIN card_catalog c ON c.catalog_id = q.catalog_id), '[]'::jsonb) AS items
          FROM draw_results r WHERE r.order_id = o.order_id AND r.status = 'Published'
        ) published_result), '[]'::jsonb) AS results
      FROM orders o JOIN draw_batches b ON b.batch_id = o.batch_id JOIN members m ON m.member_id = o.member_id
      JOIN card_series s ON s.series_id = b.series_id
      WHERE TRUE ${memberId === undefined ? sql`` : sql`AND o.member_id = ${memberId}`}
        ${orderId === undefined ? sql`` : sql`AND o.order_id = ${orderId}`}
      ORDER BY o.created_at DESC, o.order_id DESC
    `
    return rows.map(row => {
      const results = row.results.map((result: { id: string; drawn_at: string; published: boolean; items: { catalog_id: string; card_code: string | null; catalog_name: string; image_url: string | null; quantity: number }[] }) => ({
        ...result, id: `DR${result.id.padStart(3, '0')}`, drawn_at: new Date(result.drawn_at).toISOString(),
        items: result.items.map(item => ({ ...item, catalog_id: `C${item.catalog_id.padStart(3, '0')}` })),
      }))
      return {
      id: `O${row.order_id.padStart(3, '0')}`, member_id: row.member_id, member_nickname: row.nickname,
      batch_id: `B${row.batch_id.padStart(3, '0')}`, batch_name: row.batch_name,
      series_number: Number(row.series_no), recorded_count: row.recorded_count,
      created_by_admin_id: row.created_by_admin_id,
      source_application_id: row.application_id === null ? null : `APP${row.application_id.padStart(3, '0')}`,
      draw_count: row.draw_cnt, unit_price_snapshot: row.unit_price_snapshot, total_price: row.total_price,
      status: row.status, created_at: new Date(row.created_at).toISOString(),
      drawn_count: results.reduce((sum: number, result: { items: { quantity: number }[] }) => sum + result.items.reduce((count, item) => count + item.quantity, 0), 0), results,
      }
    })
}

export function listOrders(env: DbEnv, memberId?: string) { return withDb(env, sql => readOrders(sql, memberId)) }

export async function insertManualOrder(env: DbEnv, adminId: string, input: ManualOrderCreateRequest): Promise<ManualOrderCreateResponse> {
  return withDb(env, sql => sql.begin(async tx => {
    await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`manual-order:${adminId}:${input.submission_key}`}, 0))`
    const [existing] = await tx`
      SELECT o.order_id::text, o.member_id::text, o.batch_id::text, o.draw_cnt, o.unit_price_snapshot, b.unit_draw_cnt
      FROM orders o JOIN draw_batches b ON b.batch_id = o.batch_id
      WHERE o.created_by_admin_id = ${adminId} AND o.manual_submission_key = ${input.submission_key}
    `
    if (existing) {
      if (existing.member_id !== input.member_id || existing.batch_id !== BigInt(input.batch_id.slice(1)).toString() ||
          existing.draw_cnt !== input.draw_count || existing.unit_price_snapshot !== input.expected_unit_price ||
          existing.unit_draw_cnt !== input.expected_unit_draw_count) {
        throw new ManualOrderError(409, 'SUBMISSION_CONFLICT', '這份資料已建立訂單，請重新整理確認；新訂單請重新開啟建單表單')
      }
      return { order: (await readOrders(tx, undefined, existing.order_id))[0], already_created: true }
    }
    const [batch] = await tx`SELECT * FROM draw_batches WHERE batch_id = ${input.batch_id.slice(1)} FOR SHARE`
    if (!batch) throw new ManualOrderError(404, 'BATCH_NOT_FOUND', '找不到這個代抽批次')
    if (batch.status === 'Cancelled') throw new ManualOrderError(409, 'BATCH_CANCELLED', '已取消的批次不能建立訂單')
    const [member] = await tx`SELECT approval_status, account_status FROM members WHERE member_id = ${input.member_id} FOR SHARE`
    if (!member) throw new ManualOrderError(404, 'MEMBER_NOT_FOUND', '找不到這位會員')
    if (member.approval_status !== 'Approved' || member.account_status !== 'Active') {
      throw new ManualOrderError(409, 'MEMBER_UNAVAILABLE', '會員尚未核准或帳號已停用，不能建立訂單')
    }
    if (batch.unit_price !== input.expected_unit_price || batch.unit_draw_cnt !== input.expected_unit_draw_count) {
      throw new ManualOrderError(409, 'BATCH_PRICE_CHANGED', '批次計價已變更，請重新讀取價格並確認後再送出')
    }
    let amount: number
    try { amount = calculateManualOrderTotal(batch.unit_price, batch.unit_draw_cnt, input.draw_count) }
    catch (error) { throw new ManualOrderError(400, 'VALIDATION_ERROR', error instanceof Error ? error.message : '訂單金額超出範圍') }
    const [created] = await tx`INSERT INTO orders
      (member_id, batch_id, draw_cnt, unit_price_snapshot, total_price, manual_submission_key, created_by_admin_id)
      VALUES (${input.member_id}, ${input.batch_id.slice(1)}, ${input.draw_count}, ${batch.unit_price}, ${amount}, ${input.submission_key}, ${adminId})
      RETURNING order_id::text`
    return { order: (await readOrders(tx, undefined, created.order_id))[0], already_created: false }
  }))
}
