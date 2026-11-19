import type { ManualOrderCreateRequest } from '@yuto-aikatsu/shared'

export class ManualOrderError extends Error {
  constructor(public status: 400 | 404 | 409, public code: string, message: string) { super(message) }
}
function invalid(message: string): never { throw new ManualOrderError(400, 'VALIDATION_ERROR', message) }
function parseId(value: unknown, prefix: string) {
  if (typeof value !== 'string' || !new RegExp(`^${prefix}[0-9]{1,19}$`, 'i').test(value.trim())) return invalid('會員或批次編號格式不正確')
  const id = BigInt(value.trim().slice(prefix.length))
  if (id < 1n || id > 9223372036854775807n) return invalid('會員或批次編號超出範圍')
  return id.toString()
}
function integer(value: unknown, minimum: number, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > 2147483647) return invalid(`${label}須為有效範圍內的整數`)
  return value
}
export function parseManualOrder(body: unknown): ManualOrderCreateRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid('請提供完整的手動建單資料')
  const value = body as Record<string, unknown>
  if (typeof value.submission_key !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.submission_key)) return invalid('送出識別碼不正確')
  return {
    submission_key: value.submission_key.toLowerCase(), member_id: parseId(value.member_id, ''),
    batch_id: `B${parseId(value.batch_id, 'B').padStart(3, '0')}`,
    draw_count: integer(value.draw_count, 1, '抽數'),
    expected_unit_price: integer(value.expected_unit_price, 0, '單價'),
    expected_unit_draw_count: integer(value.expected_unit_draw_count, 1, '單位抽數'),
  }
}
