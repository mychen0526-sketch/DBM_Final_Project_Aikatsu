import type { ExchangePostInput, ExchangePostInputItem } from '@yuto-aikatsu/shared'
import { ContactUrlError, normalizeContactUrl } from '@yuto-aikatsu/shared'

export class ExchangePostError extends Error {
  constructor(public status: 400 | 403 | 404 | 409, public code: string, message: string) { super(message) }
}

export function parsePostId(value: string): string {
  if (!/^[1-9][0-9]{0,17}$/.test(value)) throw new ExchangePostError(400, 'VALIDATION_ERROR', '貼文編號不正確')
  return value
}
export function parseCatalogId(value: string): string {
  if (!/^C[0-9]{1,18}$/.test(value)) throw new ExchangePostError(400, 'VALIDATION_ERROR', '卡面編號不正確')
  const id = BigInt(value.slice(1))
  if (id <= 0n || id > 999999999999999999n) throw new ExchangePostError(400, 'VALIDATION_ERROR', '卡面編號不正確')
  return id.toString()
}

export function parseExchangePost(body: unknown): ExchangePostInput {
  const invalid = (message: string): never => { throw new ExchangePostError(400, 'VALIDATION_ERROR', message) }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid('貼文資料格式不正確')
  const row = body as Record<string, unknown>
  if (typeof row.title !== 'string' || !row.title.trim() || row.title.trim().length > 200) return invalid('標題需為 1–200 個字元')
  if (row.description !== undefined && typeof row.description !== 'string') return invalid('說明格式不正確')
  const description = (row.description as string | undefined)?.trim() ?? ''
  if (description.length > 1000) return invalid('說明最多 1,000 個字元')
  function items(value: unknown, label: string): ExchangePostInputItem[] {
    if (!Array.isArray(value) || value.length > 20) return invalid(`${label}最多選擇 20 種卡面，也可以先不選`)
    const seen = new Set<string>()
    return value.map((item: unknown) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return invalid('卡面項目格式不正確')
      const { catalog_id, quantity } = item as Record<string, unknown>
      if (typeof catalog_id !== 'string') return invalid('請選擇卡面')
      const id = parseCatalogId(catalog_id)
      if (seen.has(id)) return invalid(`${label}不能重複選擇同一卡面，請調整數量`)
      seen.add(id)
      if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > 999) return invalid('數量需為 1–999 的整數')
      return { catalog_id: `C${id.padStart(3, '0')}`, quantity }
    })
  }
  if (row.contact_mode !== 'link' && row.contact_mode !== 'comment' && row.contact_mode !== 'request') {
    return invalid('請選擇是否公開聯絡方式')
  }
  let contact_url: string | null = null
  if (row.contact_mode === 'link') {
    try { contact_url = normalizeContactUrl(row.contact_url, true) }
    catch (error) { return invalid(error instanceof ContactUrlError ? error.message : '聯絡連結格式不正確') }
  }
  return { title: row.title.trim(), description, offer: items(row.offer, '想出'), want: items(row.want, '想求'), contact_mode: row.contact_mode, contact_url }
}

export function parseCommentBody(body: unknown): string {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ExchangePostError(400, 'VALIDATION_ERROR', '留言格式不正確')
  }
  const text = (body as { body?: unknown }).body
  if (typeof text !== 'string' || !text.trim() || text.trim().length > 1000) {
    throw new ExchangePostError(400, 'VALIDATION_ERROR', '留言需為 1–1000 個字元')
  }
  return text.trim()
}

export interface PostQuery { q: string; series: string | null; memberId: string | null; limit: number; offset: number }
export function parsePostQuery(query: Record<string, string>, memberId: string): PostQuery {
  const q = (query.q ?? '').trim()
  if (q.length > 100 || (query.series && !/^[1-9][0-9]{0,8}$/.test(query.series)) ||
    (query.mine !== undefined && !['true', 'false'].includes(query.mine))) {
    throw new ExchangePostError(400, 'VALIDATION_ERROR', '搜尋條件不正確')
  }
  const limit = query.limit === undefined ? 20 : Number(query.limit)
  const offset = query.offset === undefined ? 0 : Number(query.offset)
  if (!Number.isInteger(limit) || limit < 1 || limit > 50 || !Number.isInteger(offset) || offset < 0 || offset > 100000) {
    throw new ExchangePostError(400, 'VALIDATION_ERROR', '分頁條件不正確')
  }
  return { q, series: query.series ?? null, memberId: query.mine === 'true' ? memberId : null, limit, offset }
}
