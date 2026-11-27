import type { AdminDrawResult, DrawResultPublishResponse } from '@yuto-aikatsu/shared'
import type postgres from 'postgres'
import { withDb, type DbEnv } from '../db/client.js'
import { DrawResultError, parseDraftInput, type DraftInput, type DraftItem } from '../utils/draw-result-validation.js'

type Query = postgres.Sql | postgres.TransactionSql
const format = (prefix: string, id: string) => `${prefix}${id.padStart(3, '0')}`

async function readResults(sql: Query, resultId?: string): Promise<AdminDrawResult[]> {
  const rows = await sql`
    SELECT r.result_id::text, r.order_id::text, o.member_id::text, m.nickname, b.batch_name,
      r.drawn_at, r.published_at, r.status, r.card_count,
      COALESCE((SELECT jsonb_agg(jsonb_build_object('catalog_id', c.catalog_id::text,
        'card_code', c.card_code, 'catalog_name', c.character_name || '・' || c.outfit_name || c.part,
        'image_url', c.image_url, 'quantity', q.quantity) ORDER BY c.catalog_id)
        FROM (
          SELECT (item->>'catalog_id')::bigint AS catalog_id, (item->>'quantity')::int AS quantity
          FROM jsonb_array_elements(COALESCE(r.draft_items, '[]'::jsonb)) item WHERE r.status = 'Draft'
          UNION ALL
          SELECT i.catalog_id, count(*)::int FROM card_instances i WHERE i.result_id = r.result_id AND r.status = 'Published' GROUP BY i.catalog_id
        ) q JOIN card_catalog c ON c.catalog_id = q.catalog_id), '[]'::jsonb) AS items
    FROM draw_results r JOIN orders o ON o.order_id = r.order_id JOIN members m ON m.member_id = o.member_id
    JOIN draw_batches b ON b.batch_id = o.batch_id
    ${resultId ? sql`WHERE r.result_id = ${resultId}` : sql``}
    ORDER BY r.result_id DESC
  `
  return rows.map(row => ({
    id: format('DR', row.result_id), order_id: format('O', row.order_id), member_id: row.member_id,
    member_nickname: row.nickname, batch_name: row.batch_name, drawn_at: new Date(row.drawn_at).toISOString(),
    published_at: row.published_at ? new Date(row.published_at).toISOString() : null,
    status: row.status, card_count: row.card_count,
    items: row.items.map((item: { catalog_id: string; card_code: string | null; catalog_name: string; image_url: string | null; quantity: number }) => ({ ...item, catalog_id: format('C', item.catalog_id) })),
  }))
}

async function checkCatalog(sql: Query, seriesId: string, items: DraftItem[]) {
  const cards = await sql`SELECT catalog_id::text, series_id::text FROM card_catalog WHERE catalog_id IN ${sql(items.map(item => item.catalog_id))} FOR SHARE`
  if (cards.length !== items.length) throw new DrawResultError(400, 'CATALOG_NOT_FOUND', '部分卡面不存在，請重新選擇')
  if (cards.some(card => card.series_id !== seriesId)) throw new DrawResultError(409, 'SERIES_MISMATCH', '卡面必須屬於這筆訂單的系列')
}

export function listDrawResults(env: DbEnv) { return withDb(env, sql => readResults(sql)) }

export async function createDraft(env: DbEnv, adminId: string, input: DraftInput) {
  return withDb(env, sql => sql.begin(async tx => {
    await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`draw:${adminId}:${input.submissionKey}`}, 0))`
    const [existing] = await tx`SELECT result_id::text, request_hash FROM draw_results WHERE created_by_admin_id = ${adminId} AND submission_key = ${input.submissionKey}`
    if (existing) {
      if (existing.request_hash !== input.hash) throw new DrawResultError(409, 'SUBMISSION_CONFLICT', '這個送出識別碼已使用，請確認既有結果')
      return (await readResults(tx, existing.result_id))[0]
    }
    const [order] = await tx`SELECT * FROM orders WHERE order_id = ${input.orderId} FOR UPDATE`
    if (!order) throw new DrawResultError(404, 'ORDER_NOT_FOUND', '找不到正式訂單')
    const [batch] = await tx`SELECT series_id::text FROM draw_batches WHERE batch_id = ${order.batch_id} FOR SHARE`
    await checkCatalog(tx, batch.series_id, input.items)
    const [reserved] = await tx`SELECT COALESCE(sum(card_count), 0)::int AS count FROM draw_results WHERE order_id = ${input.orderId}`
    if (reserved.count + input.count > order.draw_cnt) throw new DrawResultError(409, 'DRAW_LIMIT_EXCEEDED', '超過訂單剩餘可登錄抽數，請重新整理')
    const [created] = await tx`INSERT INTO draw_results
      (order_id, drawn_at, card_count, draft_items, submission_key, request_hash, created_by_admin_id)
      VALUES (${input.orderId}, ${input.drawnAt}, ${input.count}, ${tx.json(input.items)}, ${input.submissionKey}, ${input.hash}, ${adminId}) RETURNING result_id::text`
    return (await readResults(tx, created.result_id))[0]
  }))
}

export async function publishResult(env: DbEnv, resultId: string): Promise<DrawResultPublishResponse> {
  return withDb(env, sql => sql.begin(async tx => {
    const [reference] = await tx`SELECT order_id FROM draw_results WHERE result_id = ${resultId}`
    if (!reference) throw new DrawResultError(404, 'RESULT_NOT_FOUND', '找不到抽卡結果')
    const [order] = await tx`SELECT * FROM orders WHERE order_id = ${reference.order_id} FOR UPDATE`
    const [result] = await tx`SELECT * FROM draw_results WHERE result_id = ${resultId} FOR UPDATE`
    if (!result) throw new DrawResultError(404, 'RESULT_NOT_FOUND', '草稿已刪除，請重新整理')
    const response = { result_id: format('DR', resultId), order_id: format('O', String(order.order_id)), published: true as const }
    if (result.status === 'Published') return { ...response, created_cards: 0, already_published: true }
    // Migrated drafts already have card instances and predate request hashes.
    const legacy = result.request_hash === 'legacy'
    let items = result.draft_items as DraftItem[]
    if (!legacy) {
      let validated: DraftInput
      try {
        validated = parseDraftInput({ submission_key: result.submission_key, order_id: format('O', String(order.order_id)),
          drawn_at: new Date(result.drawn_at).toISOString(),
          items: items.map(item => ({ catalog_id: format('C', item.catalog_id), quantity: item.quantity })),
        })
      } catch { throw new DrawResultError(409, 'INVALID_DRAFT', '草稿內容不正確，請刪除後重新登錄') }
      if (validated.hash !== result.request_hash) throw new DrawResultError(409, 'INVALID_DRAFT', '草稿內容與原始登錄不一致')
      items = validated.items
    }
    const [batch] = await tx`SELECT series_id::text FROM draw_batches WHERE batch_id = ${order.batch_id} FOR SHARE`
    await checkCatalog(tx, batch.series_id, items)
    const count = items.reduce((sum, item) => sum + item.quantity, 0)
    if (count !== result.card_count) throw new DrawResultError(409, 'INVALID_DRAFT', '草稿張數不一致，請刪除後重新登錄')
    const [published] = await tx`SELECT count(*)::int AS count FROM card_instances i JOIN draw_results r ON r.result_id = i.result_id WHERE r.order_id = ${order.order_id} AND r.status = 'Published'`
    if (published.count + count > order.draw_cnt) throw new DrawResultError(409, 'DRAW_LIMIT_EXCEEDED', '發布張數超過訂單抽數')
    if (!legacy) {
      await tx`INSERT INTO card_instances (catalog_id, result_id, current_owner_id, original_owner_id)
        SELECT item.catalog_id, ${resultId}, ${order.member_id}, ${order.member_id}
        FROM jsonb_to_recordset(${tx.json(items)}) AS item(catalog_id bigint, quantity int)
        CROSS JOIN LATERAL generate_series(1, item.quantity)`
    }
    await tx`UPDATE draw_results SET status = 'Published', published_at = clock_timestamp(), draft_items = NULL WHERE result_id = ${resultId}`
    await tx`UPDATE orders SET status = ${published.count + count === order.draw_cnt ? 'Completed' : 'Drawing'} WHERE order_id = ${order.order_id}`
    return { ...response, created_cards: legacy ? 0 : count, already_published: false }
  }))
}

export async function deleteDraft(env: DbEnv, resultId: string) {
  return withDb(env, sql => sql.begin(async tx => {
    const [reference] = await tx`SELECT order_id FROM draw_results WHERE result_id = ${resultId}`
    if (!reference) throw new DrawResultError(404, 'RESULT_NOT_FOUND', '找不到抽卡草稿')
    await tx`SELECT order_id FROM orders WHERE order_id = ${reference.order_id} FOR UPDATE`
    const [result] = await tx`SELECT status FROM draw_results WHERE result_id = ${resultId} FOR UPDATE`
    if (!result) throw new DrawResultError(404, 'RESULT_NOT_FOUND', '草稿已刪除')
    if (result.status !== 'Draft') throw new DrawResultError(409, 'RESULT_PUBLISHED', '已發布的結果不能刪除')
    await tx`DELETE FROM draw_results WHERE result_id = ${resultId}`
    return { deleted: true }
  }))
}
