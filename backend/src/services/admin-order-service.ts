import type {
  AdminDrawResultCreateRequest,
  AdminOrderCreateRequest,
} from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import {
  createAdminDrawResult,
  createAdminOrder as insertAdminOrder,
  listAdminDrawResults,
  listAdminOrders,
  parseBatchId,
  parseCatalogId,
  parseOrderId,
  publishAdminDrawResult,
} from '../repositories/admin-order-repository.js'

export class AdminOrderValidationError extends Error {}
export class AdminOrderNotFoundError extends Error {}
export class AdminOrderConflictError extends Error {}

export async function getAdminOrders(env: DbEnv) {
  return { orders: await listAdminOrders(env) }
}

export async function getAdminDrawResults(env: DbEnv) {
  return { results: await listAdminDrawResults(env) }
}

export async function createAdminOrder(env: DbEnv, input: AdminOrderCreateRequest) {
  const memberId = parsePositiveId(input?.member_id)
  const batchId = input?.batch_id ? parseBatchId(input.batch_id) : null
  if (!memberId || !batchId) {
    throw new AdminOrderValidationError('會員或批次編號無效')
  }
  if (!Number.isSafeInteger(input.draw_count) || input.draw_count <= 0) {
    throw new AdminOrderValidationError('抽數必須為正整數')
  }
  if (!Number.isSafeInteger(input.total_price) || input.total_price < 0) {
    throw new AdminOrderValidationError('訂單金額必須為非負整數')
  }

  const result = await insertAdminOrder(
    env,
    memberId,
    batchId,
    input.draw_count,
    input.total_price,
  )
  if (result === 'member_unavailable') {
    throw new AdminOrderConflictError('會員不存在、未通過審核或帳號未啟用')
  }
  if (result === 'batch_not_found') {
    throw new AdminOrderNotFoundError('找不到代抽批次')
  }
  return result
}

export async function recordAdminDrawResult(
  env: DbEnv,
  input: AdminDrawResultCreateRequest,
) {
  const orderId = input?.order_id ? parseOrderId(input.order_id) : null
  if (!orderId) throw new AdminOrderValidationError('訂單編號無效')
  const drawnAt = new Date(input.drawn_at)
  if (!input.drawn_at || Number.isNaN(drawnAt.getTime())) {
    throw new AdminOrderValidationError('抽卡日期無效')
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new AdminOrderValidationError('請至少提供一種抽卡結果')
  }

  const items = input.items.map((item) => {
    const catalogId = item?.catalog_id ? parseCatalogId(item.catalog_id) : null
    if (!catalogId || !Number.isSafeInteger(item.quantity) || item.quantity <= 0) {
      throw new AdminOrderValidationError('卡面編號或數量無效')
    }
    return { catalog_id: catalogId, quantity: item.quantity }
  })
  const total = items.reduce((sum, item) => sum + item.quantity, 0)
  if (!Number.isSafeInteger(total)) {
    throw new AdminOrderValidationError('抽卡總數超出允許範圍')
  }

  const result = await createAdminDrawResult(
    env,
    orderId,
    drawnAt.toISOString(),
    items,
  )
  if (result.kind === 'order_not_found') {
    throw new AdminOrderNotFoundError('找不到訂單')
  }
  if (result.kind === 'order_complete') {
    throw new AdminOrderConflictError('抽卡結果超過訂單剩餘抽數')
  }
  if (result.kind === 'series_mismatch') {
    throw new AdminOrderValidationError('抽卡卡面必須屬於訂單批次的系列')
  }
  return { ...result, published: false }
}

export async function publishDrawResult(env: DbEnv, id: string) {
  const rawId = id.replace(/^DR/i, '').replace(/^0+(?=\d)/, '')
  const resultId = parsePositiveId(rawId)
  if (!resultId) throw new AdminOrderValidationError('抽卡結果編號無效')
  if (!(await publishAdminDrawResult(env, resultId))) {
    throw new AdminOrderConflictError('抽卡結果不存在或已發布')
  }
  return { published: true }
}

function parsePositiveId(value: string | number | undefined): number | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? value : null
  }
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) ? id : null
}