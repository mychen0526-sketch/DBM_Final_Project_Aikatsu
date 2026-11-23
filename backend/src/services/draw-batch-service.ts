import type {
  DrawBatch,
  DrawBatchCreateRequest,
  DrawBatchListResponse,
  DrawBatchStatus,
  DrawBatchUpdateRequest,
} from '@yuto-aikatsu/shared'
import { notifyBatchChange } from './notification-service.js'
import type { DbEnv } from '../db/client.js'
import {
  BatchHasApplicationsError,
  BatchHasOrdersError,
  UnknownSeriesError,
  createDrawBatch,
  getDrawBatchById,
  listDrawBatches,
  listOpenDrawBatches,
  updateDrawBatch,
  updateDrawBatchStatus,
} from '../repositories/draw-batch-repository.js'

function assertPositiveInt(value: number, field: string) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new ValidationError(`${field} 必須為正整數`)
  }
}

function assertNonNegInt(value: number, field: string) {
  if (!Number.isInteger(value) || value < 0) {
    throw new ValidationError(`${field} 必須為非負整數`)
  }
}

function assertStatus(status: string): asserts status is DrawBatchStatus {
  if (
    status !== 'Scheduled' &&
    status !== 'Open' &&
    status !== 'Closed' &&
    status !== 'Cancelled'
  ) {
    throw new ValidationError('status 無效')
  }
}

function assertDateOrder(
  start: string | null | undefined,
  end: string | null | undefined,
  label: string,
) {
  if (start && end && new Date(end) <= new Date(start)) {
    throw new ValidationError(`${label}結束時間必須晚於開始時間`)
  }
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'NotFoundError'
  }
}

export async function getDrawBatches(
  env: DbEnv,
  options?: { openOnly?: boolean },
): Promise<DrawBatchListResponse> {
  const batches = options?.openOnly
    ? await listOpenDrawBatches(env)
    : await listDrawBatches(env)
  return { batches }
}

export async function createAdminDrawBatch(
  env: DbEnv,
  body: DrawBatchCreateRequest,
): Promise<DrawBatch> {
  const name = body.name?.trim()
  if (!name) throw new ValidationError('請填寫批次名稱')

  const newSeriesName = body.new_series_name?.trim() ?? ''
  if (newSeriesName.length > 500) throw new ValidationError('系列名稱請在 500 字以內')
  if (!newSeriesName) {
    if (body.series_id?.trim()) {
      if (body.series_number !== undefined) assertPositiveInt(body.series_number, 'series_number')
    } else {
      assertPositiveInt(body.series_number ?? Number.NaN, 'series_number')
    }
  } else if (body.series_number !== undefined) {
    assertPositiveInt(body.series_number, 'series_number')
  }
  assertPositiveInt(body.unit_draw_count, 'unit_draw_count')
  assertNonNegInt(body.unit_price, 'unit_price')
  if (body.status !== undefined) assertStatus(body.status)

  if (!body.order_open_at?.trim()) {
    throw new ValidationError('請設定開放開始時間')
  }
  if (!body.order_close_at?.trim()) {
    throw new ValidationError('請設定開放結束時間（開放期間＝可下單期間）')
  }

  assertDateOrder(body.order_open_at, body.order_close_at, '開放期間')
  assertDateOrder(body.exchange_open_at, body.exchange_close_at, '交換期間')

  try {
    return await createDrawBatch(env, {
      ...body,
      name,
      new_series_name: newSeriesName || undefined,
      order_close_at: body.order_close_at || null,
      exchange_open_at: body.exchange_open_at || null,
      exchange_close_at: body.exchange_close_at || null,
    })
  } catch (error) {
    if (error instanceof UnknownSeriesError) throw new ValidationError(error.message)
    throw error
  }
}

export async function updateAdminDrawBatch(
  env: DbEnv,
  id: string,
  body: DrawBatchUpdateRequest,
): Promise<DrawBatch> {
  if (body.name !== undefined) {
    const name = body.name.trim()
    if (!name) throw new ValidationError('批次名稱不可空白')
    body = { ...body, name }
  }
  if (body.series_number !== undefined) {
    assertPositiveInt(body.series_number, 'series_number')
  }
  if (body.unit_draw_count !== undefined) {
    assertPositiveInt(body.unit_draw_count, 'unit_draw_count')
  }
  if (body.unit_price !== undefined) {
    assertNonNegInt(body.unit_price, 'unit_price')
  }
  if (body.status !== undefined) {
    assertStatus(body.status)
  }

  assertDateOrder(body.order_open_at, body.order_close_at, '開放期間')
  assertDateOrder(body.exchange_open_at, body.exchange_close_at, '交換期間')

  try {
    const before = await getDrawBatchById(env, id)
    const updated = await updateDrawBatch(env, id, body)
    if (!updated) throw new NotFoundError(`找不到批次 ${id}`)
    await notifyBatchChange(env, before, updated)
    return updated
  } catch (error) {
    if (error instanceof UnknownSeriesError) throw new ValidationError(error.message)
    if (error instanceof BatchHasApplicationsError || error instanceof BatchHasOrdersError) throw new ValidationError(error.message)
    throw error
  }
}

/**
 * 僅建議用於 Cancelled；其餘狀態會依開放期間重新推導。
 */
export async function setAdminDrawBatchStatus(
  env: DbEnv,
  id: string,
  status: DrawBatchStatus,
): Promise<DrawBatch> {
  assertStatus(status)
  const before = await getDrawBatchById(env, id)
  const updated = await updateDrawBatchStatus(env, id, status)
  if (!updated) throw new NotFoundError(`找不到批次 ${id}`)
  await notifyBatchChange(env, before, updated)
  return updated
}

export async function getAdminDrawBatch(
  env: DbEnv,
  id: string,
): Promise<DrawBatch> {
  const batch = await getDrawBatchById(env, id)
  if (!batch) throw new NotFoundError(`找不到批次 ${id}`)
  return batch
}
