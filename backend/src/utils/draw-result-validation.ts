import { createHash } from 'node:crypto'
import { DRAW_RESULT_MAX_CARDS } from '@yuto-aikatsu/shared'

export class DrawResultError extends Error {
  constructor(public status: 400 | 404 | 409, public code: string, message: string) { super(message) }
}
const invalid = (message: string): never => { throw new DrawResultError(400, 'VALIDATION_ERROR', message) }
export function parseDrawEntityId(value: unknown, prefix: string) {
  if (typeof value !== 'string' || !new RegExp(`^${prefix}[0-9]{1,19}$`, 'i').test(value)) return invalid('訂單、結果或卡面編號格式不正確')
  const id = BigInt(value.slice(prefix.length))
  if (id <= 0n || id > 9223372036854775807n) return invalid('編號超出範圍')
  return id.toString()
}
export type DraftItem = { catalog_id: string; quantity: number }
export interface DraftInput {
  orderId: string; drawnAt: string; submissionKey: string; hash: string; items: DraftItem[]; count: number
}
export function parseDraftInput(body: unknown): DraftInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid('請提供完整的抽卡結果')
  const data = body as Record<string, unknown>
  const orderId = parseDrawEntityId(data.order_id, 'O')
  if (typeof data.submission_key !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.submission_key)) return invalid('送出識別碼不正確')
  if (typeof data.drawn_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(data.drawn_at)) return invalid('請填寫含時區的抽卡時間')
  const [year, month, day] = data.drawn_at.slice(0, 10).split('-').map(Number)
  const date = new Date(data.drawn_at)
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate() ||
      !Number.isFinite(date.getTime()) || date.getTime() > Date.now() + 300000) return invalid('抽卡時間無效或晚於目前時間')
  if (!Array.isArray(data.items) || data.items.length < 1 || data.items.length > DRAW_RESULT_MAX_CARDS) return invalid('請填寫 1～1,000 筆卡面')
  const grouped = new Map<string, number>()
  let count = 0
  for (const item of data.items) {
    if (!item || typeof item !== 'object') return invalid('卡面明細格式不正確')
    const id = parseDrawEntityId(item.catalog_id, 'C')
    if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > DRAW_RESULT_MAX_CARDS) return invalid('卡片數量須為 1～1,000 的整數')
    count += item.quantity
    if (count > DRAW_RESULT_MAX_CARDS) return invalid('每筆抽卡結果最多 1,000 張')
    grouped.set(id, (grouped.get(id) ?? 0) + item.quantity)
  }
  const items = [...grouped].sort(([a], [b]) => BigInt(a) < BigInt(b) ? -1 : 1).map(([catalog_id, quantity]) => ({ catalog_id, quantity }))
  const drawnAt = date.toISOString()
  return { orderId, drawnAt, items, count, submissionKey: data.submission_key.toLowerCase(),
    hash: createHash('sha256').update(JSON.stringify({ orderId, drawnAt, items })).digest('hex') }
}
