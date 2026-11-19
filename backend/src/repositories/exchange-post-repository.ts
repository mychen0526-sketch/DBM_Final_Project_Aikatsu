import type { CatalogCard, ExchangePost, ExchangePostInput, ExchangePostItem, ExchangePostListResponse, ExchangePostStatsResponse } from '@yuto-aikatsu/shared'
import { withDb, type DbEnv, type Sql } from '../db/client.js'
import { ExchangePostError, parseCatalogId, type PostQuery } from '../utils/exchange-post-validation.js'

async function fetchPosts(sql: Sql, query: PostQuery, id: string | null = null): Promise<ExchangePost[]> {
  const pattern = `%${query.q.replace(/[\\%_]/g, '\\$&')}%`
  const rows = await sql`
    SELECT p.post_id::text AS id, p.member_id::text, m.nickname, p.title, p.description, p.created_at, p.updated_at,
      (SELECT jsonb_agg(jsonb_build_object(
        'catalog_id', c.catalog_id::text, 'item_type', i.item_type, 'quantity', i.quantity,
        'card_code', c.card_code, 'series_number', s.series_no, 'character_name', c.character_name,
        'rarity', c.rarity, 'attribute', c.attribute, 'brand', c.brand, 'outfit_name', c.outfit_name, 'part', c.part, 'image_url', c.image_url, 'source_url', c.source_url
      ) ORDER BY i.post_item_id) FROM exchange_post_items i
        JOIN card_catalog c ON c.catalog_id = i.catalog_id JOIN card_series s ON s.series_id = c.series_id
        WHERE i.post_id = p.post_id) AS items
    FROM exchange_posts p JOIN members m ON m.member_id = p.member_id
    WHERE m.account_status = 'Active' AND m.approval_status = 'Approved'
      AND (${id}::bigint IS NULL OR p.post_id = ${id}::bigint)
      AND (${query.memberId}::bigint IS NULL OR p.member_id = ${query.memberId}::bigint)
      AND (${query.series}::text IS NULL OR EXISTS (
        SELECT 1 FROM exchange_post_items i JOIN card_catalog c ON c.catalog_id = i.catalog_id
        JOIN card_series s ON s.series_id = c.series_id WHERE i.post_id = p.post_id AND s.series_no = ${query.series}))
      AND (${query.q} = '' OR p.title ILIKE ${pattern} OR p.description ILIKE ${pattern} OR m.nickname ILIKE ${pattern}
        OR EXISTS (SELECT 1 FROM exchange_post_items i JOIN card_catalog c ON c.catalog_id = i.catalog_id
          WHERE i.post_id = p.post_id AND (c.character_name ILIKE ${pattern} OR c.outfit_name ILIKE ${pattern} OR c.card_code ILIKE ${pattern})))
    ORDER BY p.created_at DESC, p.post_id DESC LIMIT ${query.limit + 1} OFFSET ${query.offset}
  `
  return rows.map((row) => {
    const offer: ExchangePostItem[] = [], want: ExchangePostItem[] = []
    for (const item of row.items ?? []) {
      const catalogId = `C${String(item.catalog_id).padStart(3, '0')}`
      const card: CatalogCard = { catalog_id: catalogId, card_code: item.card_code,
        series_number: Number(item.series_number), character_name: item.character_name,
        rarity: item.rarity, attribute: item.attribute, brand: item.brand, outfit_name: item.outfit_name, part: item.part, image_url: item.image_url, source_url: item.source_url }
      const value = { catalog_id: catalogId, quantity: Number(item.quantity), card }
      if (item.item_type === 'Offer') offer.push(value)
      else want.push(value)
    }
    return { id: row.id, member_id: row.member_id, member_nickname: row.nickname,
      title: row.title, description: row.description, created_at: new Date(row.created_at).toISOString(),
      updated_at: new Date(row.updated_at).toISOString(), offer, want }
  })
}
const defaultQuery: PostQuery = { q: '', series: null, memberId: null, limit: 1, offset: 0 }

export async function exchangePostStats(env: DbEnv, memberId: string): Promise<ExchangePostStatsResponse> {
  return withDb(env, async (sql) => {
    const [row] = await sql`
      SELECT COUNT(*)::int AS public_posts,
        COUNT(*) FILTER (WHERE p.member_id = ${memberId})::int AS my_posts
      FROM exchange_posts p JOIN members m ON m.member_id = p.member_id
      WHERE m.account_status = 'Active' AND m.approval_status = 'Approved'
    `
    return { public_posts: row.public_posts, my_posts: row.my_posts }
  })
}

export async function listExchangePosts(env: DbEnv, query: PostQuery): Promise<ExchangePostListResponse> {
  return withDb(env, async (sql) => {
    const posts = await fetchPosts(sql, query)
    return { posts: posts.slice(0, query.limit), has_more: posts.length > query.limit }
  })
}
export async function getExchangePost(env: DbEnv, id: string): Promise<ExchangePost> {
  return withDb(env, async (sql) => {
    const [post] = await fetchPosts(sql, defaultQuery, id)
    if (!post) throw new ExchangePostError(404, 'POST_NOT_FOUND', '找不到交換貼文')
    return post
  })
}

async function writeItems(sql: Sql, postId: string, memberId: string, input: ExchangePostInput) {
  const ids = [...new Set([...input.offer, ...input.want].map((item) => parseCatalogId(item.catalog_id)))]
  // Hold referenced catalog rows until commit, so a concurrent delete cannot invalidate this write.
  const cards = await sql`SELECT catalog_id FROM card_catalog WHERE catalog_id IN ${sql(ids)} FOR KEY SHARE`
  if (cards.length !== ids.length) throw new ExchangePostError(400, 'CATALOG_NOT_FOUND', '部分卡面已不存在，請重新選擇')
  const offerIds = input.offer.map((item) => parseCatalogId(item.catalog_id))
  // A shared row lock keeps availability stable within this transaction only;
  // posting never changes exchange_status or reserves cards for a request.
  const owned = await sql`
    SELECT i.catalog_id::text FROM card_instances i
    JOIN draw_results r ON r.result_id = i.result_id
    WHERE i.current_owner_id = ${memberId} AND i.original_owner_id = ${memberId}
      AND i.exchange_status = 'Available' AND r.status = 'Published'
      AND i.catalog_id IN ${sql(offerIds)} FOR SHARE OF i
  `
  const counts = new Map<string, number>()
  for (const row of owned) counts.set(row.catalog_id, (counts.get(row.catalog_id) ?? 0) + 1)
  for (const item of input.offer) {
    if ((counts.get(parseCatalogId(item.catalog_id)) ?? 0) < item.quantity) {
      throw new ExchangePostError(409, 'OFFER_UNAVAILABLE', '想出的卡片或數量超過目前可提供的持有卡片，請重新選擇')
    }
  }
  for (const [type, items] of [['Offer', input.offer], ['Want', input.want]] as const) {
    for (const item of items) await sql`
      INSERT INTO exchange_post_items (post_id, catalog_id, item_type, quantity)
      VALUES (${postId}, ${parseCatalogId(item.catalog_id)}, ${type}, ${item.quantity})
    `
  }
}

export async function saveExchangePost(env: DbEnv, memberId: string, input: ExchangePostInput, id?: string): Promise<ExchangePost> {
  return withDb(env, (sql) => sql.begin(async (tx) => {
    const db = tx as unknown as Sql
    let postId: string
    if (id) {
      const [existing] = await tx`SELECT member_id::text FROM exchange_posts WHERE post_id = ${id} FOR UPDATE`
      if (!existing) throw new ExchangePostError(404, 'POST_NOT_FOUND', '找不到交換貼文')
      if (existing.member_id !== memberId) throw new ExchangePostError(403, 'POST_FORBIDDEN', '只能修改自己的貼文')
      await tx`UPDATE exchange_posts SET title = ${input.title}, description = ${input.description}, updated_at = clock_timestamp() WHERE post_id = ${id}`
      await tx`DELETE FROM exchange_post_items WHERE post_id = ${id}`
      postId = id
    } else {
      const [row] = await tx`INSERT INTO exchange_posts (member_id, title, description)
        VALUES (${memberId}, ${input.title}, ${input.description}) RETURNING post_id::text`
      postId = row.post_id
    }
    await writeItems(db, postId, memberId, input)
    const [post] = await fetchPosts(db, defaultQuery, postId)
    return post
  }))
}
export async function deleteExchangePost(env: DbEnv, memberId: string, id: string): Promise<void> {
  await withDb(env, (sql) => sql.begin(async (tx) => {
    const [row] = await tx`SELECT member_id::text FROM exchange_posts WHERE post_id = ${id} FOR UPDATE`
    if (!row) throw new ExchangePostError(404, 'POST_NOT_FOUND', '找不到交換貼文')
    if (row.member_id !== memberId) throw new ExchangePostError(403, 'POST_FORBIDDEN', '只能刪除自己的貼文')
    await tx`DELETE FROM exchange_posts WHERE post_id = ${id}`
  }))
}
