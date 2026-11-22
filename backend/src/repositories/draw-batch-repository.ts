import type {
  DrawBatch,
  DrawBatchCreateRequest,
  DrawBatchStatus,
  DrawBatchUpdateRequest,
} from '@yuto-aikatsu/shared'
import {
  deriveDrawBatchStatus,
  isDrawBatchOrderOpen,
} from '@yuto-aikatsu/shared'
import { hasDatabaseUrl, withDb, type DbEnv, type Sql } from '../db/client.js'
import { mockDrawBatches } from '../data/mocks/draw-batches.js'
import type postgres from 'postgres'

type BatchQuery = Sql | postgres.TransactionSql

export class BatchHasApplicationsError extends Error {}
export class BatchHasOrdersError extends Error {}
export class UnknownSeriesError extends Error {}

type BatchRow = {
  batch_id: number | string
  batch_name: string
  series_id: number | string
  series_no: string
  unit_draw_cnt: number
  unit_price: number
  status: string
  open_at: Date | string
  close_at: Date | string | null
  exchange_start_at: Date | string
  exchange_end_at: Date | string
  description: string | null
}

function toIso(value: Date | string | null | undefined): string | null {
  if (value == null) return null
  if (value instanceof Date) return value.toISOString()
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? String(value) : d.toISOString()
}

function asStatus(value: string): DrawBatchStatus {
  if (
    value === 'Scheduled' ||
    value === 'Open' ||
    value === 'Closed' ||
    value === 'Cancelled'
  ) {
    return value
  }
  return 'Closed'
}

export function formatBatchId(batchId: number): string {
  return `B${String(batchId).padStart(3, '0')}`
}

export function parseBatchId(id: string): number | null {
  const trimmed = id.trim()
  const padded = /^B0*(\d+)$/i.exec(trimmed)
  if (padded) return Number(padded[1])
  const n = Number(trimmed)
  return Number.isInteger(n) && n > 0 ? n : null
}

function formatSeriesId(seriesId: number): string {
  return `S${String(seriesId).padStart(3, '0')}`
}

export function parseSeriesId(id: string): number | null {
  const trimmed = id.trim()
  const padded = /^S0*(\d+)$/i.exec(trimmed)
  if (padded) return Number(padded[1])
  const n = Number(trimmed)
  return Number.isInteger(n) && n > 0 ? n : null
}

function mapRow(row: BatchRow): DrawBatch {
  const batchId = Number(row.batch_id)
  const seriesId = Number(row.series_id)
  const seriesNumber = Number.parseInt(String(row.series_no), 10)
  return {
    id: formatBatchId(batchId),
    name: row.batch_name,
    series_id: formatSeriesId(seriesId),
    series_number: Number.isFinite(seriesNumber) ? seriesNumber : 0,
    unit_draw_count: Number(row.unit_draw_cnt),
    unit_price: Number(row.unit_price),
    status: asStatus(row.status),
    order_open_at: toIso(row.open_at),
    order_close_at: toIso(row.close_at),
    exchange_open_at: toIso(row.exchange_start_at),
    exchange_close_at: toIso(row.exchange_end_at),
    description: row.description,
  }
}

async function fetchAll(sql: BatchQuery): Promise<DrawBatch[]> {
  const rows = await sql`
    SELECT
      b.batch_id,
      b.batch_name,
      s.series_id,
      s.series_no,
      b.unit_draw_cnt,
      b.unit_price,
      b.status,
      b.open_at,
      b.close_at,
      b.exchange_start_at,
      b.exchange_end_at,
      s.description
    FROM draw_batches b
    JOIN card_series s ON s.series_id = b.series_id
    ORDER BY b.batch_id ASC
  `
  return (rows as unknown as BatchRow[]).map(mapRow)
}

async function fetchById(sql: BatchQuery, batchId: number): Promise<DrawBatch | null> {
  const rows = await sql`
    SELECT
      b.batch_id,
      b.batch_name,
      s.series_id,
      s.series_no,
      b.unit_draw_cnt,
      b.unit_price,
      b.status,
      b.open_at,
      b.close_at,
      b.exchange_start_at,
      b.exchange_end_at,
      s.description
    FROM draw_batches b
    JOIN card_series s ON s.series_id = b.series_id
    WHERE b.batch_id = ${batchId}
    LIMIT 1
  `
  const row = (rows as unknown as BatchRow[])[0]
  return row ? mapRow(row) : null
}

async function resolveSeriesId(
  sql: BatchQuery,
  input: { series_id?: string | null; series_number?: number | null },
): Promise<number> {
  const missing = '請選擇已經建立的系列。還沒匯入卡面的系列可以選，但不能新增不存在的彈數。'
  if (input.series_id?.trim()) {
    const seriesId = parseSeriesId(input.series_id)
    if (seriesId == null) throw new UnknownSeriesError(missing)
    const rows = await sql`
      SELECT series_id FROM card_series WHERE series_id = ${seriesId} LIMIT 1
    `
    if (!(rows as unknown[]).length) throw new UnknownSeriesError(missing)
    return seriesId
  }
  if (input.series_number != null) {
    const rows = await sql`
      SELECT series_id
      FROM card_series
      WHERE series_no = ${String(input.series_number)}
      ORDER BY series_id ASC
      LIMIT 1
    `
    const found = (rows as unknown as { series_id: number | string }[])[0]
    if (!found) throw new UnknownSeriesError(missing)
    return Number(found.series_id)
  }
  throw new UnknownSeriesError(missing)
}

async function insertNamedSeries(sql: BatchQuery, name: string): Promise<number> {
  const rows = await sql`SELECT series_no FROM card_series FOR UPDATE`
  let next = 1
  for (const row of rows as unknown as { series_no: string }[]) {
    const parsed = Number.parseInt(String(row.series_no), 10)
    if (Number.isInteger(parsed) && parsed >= next) next = parsed + 1
  }
  const inserted = await sql`
    INSERT INTO card_series (series_no, is_active, description)
    VALUES (${String(next)}, TRUE, ${name})
    RETURNING series_id
  `
  return Number(
    (inserted as unknown as { series_id: number | string }[])[0].series_id,
  )
}

function defaultExchangeEnd(openAt: string, closeAt: string | null): string {
  if (closeAt) return closeAt
  const d = new Date(openAt)
  d.setDate(d.getDate() + 14)
  return d.toISOString()
}

export async function listDrawBatches(env: DbEnv): Promise<DrawBatch[]> {
  if (!hasDatabaseUrl(env)) return mockDrawBatches
  return withDb(env, fetchAll)
}

export async function listOpenDrawBatches(env: DbEnv): Promise<DrawBatch[]> {
  const all = await listDrawBatches(env)
  return all.filter((b) => isDrawBatchOrderOpen(b))
}

export async function getDrawBatchById(
  env: DbEnv,
  id: string,
): Promise<DrawBatch | null> {
  const batchId = parseBatchId(id)
  if (batchId == null) return null

  if (!hasDatabaseUrl(env)) {
    return mockDrawBatches.find((b) => b.id === formatBatchId(batchId)) ?? null
  }

  return withDb(env, (sql) => fetchById(sql, batchId))
}

export async function createDrawBatch(
  env: DbEnv,
  input: DrawBatchCreateRequest,
): Promise<DrawBatch> {
  if (!hasDatabaseUrl(env)) {
    throw new Error('DATABASE_URL 未設定，無法寫入資料庫')
  }

  return withDb(env, (sql) => sql.begin(async (tx) => {
    const seriesName = input.new_series_name?.trim()
    const seriesId = seriesName
      ? await insertNamedSeries(tx, seriesName)
      : await resolveSeriesId(tx, {
          series_id: input.series_id,
          series_number: input.series_number,
        })

    const exchangeStart = input.exchange_open_at ?? input.order_open_at
    const exchangeEnd =
      input.exchange_close_at ??
      defaultExchangeEnd(input.order_open_at, input.order_close_at ?? null)

    const status: DrawBatchStatus =
      input.status === 'Cancelled'
        ? 'Cancelled'
        : deriveDrawBatchStatus(
            input.order_open_at,
            input.order_close_at ?? null,
          )

    const inserted = await tx`
      INSERT INTO draw_batches (
        batch_name,
        series_id,
        open_at,
        close_at,
        exchange_start_at,
        exchange_end_at,
        status,
        unit_price,
        unit_draw_cnt
      ) VALUES (
        ${input.name},
        ${seriesId},
        ${input.order_open_at},
        ${input.order_close_at ?? null},
        ${exchangeStart},
        ${exchangeEnd},
        ${status},
        ${input.unit_price},
        ${input.unit_draw_count}
      )
      RETURNING batch_id
    `

    const batchId = Number(
      (inserted as unknown as { batch_id: number | string }[])[0].batch_id,
    )

    const created = await fetchById(tx, batchId)
    if (!created) throw new Error('建立批次後讀取失敗')
    return created
  }))
}

export async function updateDrawBatch(
  env: DbEnv,
  id: string,
  input: DrawBatchUpdateRequest,
): Promise<DrawBatch | null> {
  const batchId = parseBatchId(id)
  if (batchId == null) return null
  if (!hasDatabaseUrl(env)) {
    throw new Error('DATABASE_URL 未設定，無法寫入資料庫')
  }

  return withDb(env, async (connection) => connection.begin(async (sql) => {
    // 與送出申請使用同一批次列鎖，避免檢查後才插入申請的競爭。
    await sql`SELECT batch_id FROM draw_batches WHERE batch_id = ${batchId} FOR UPDATE`
    const current = await fetchById(sql, batchId)
    if (!current) return null

    if (input.unit_draw_count !== undefined && input.unit_draw_count !== current.unit_draw_count) {
      const [record] = await sql`SELECT 1 FROM order_applications WHERE batch_id = ${batchId}
        UNION ALL SELECT 1 FROM orders WHERE batch_id = ${batchId} LIMIT 1`
      if (record) throw new BatchHasApplicationsError('這個批次已有申請或正式訂單，不能修改每單位抽數')
    }

    const name = input.name ?? current.name
    const unitDraw = input.unit_draw_count ?? current.unit_draw_count
    const unitPrice = input.unit_price ?? current.unit_price
    const openAt = input.order_open_at ?? current.order_open_at
    if (!openAt) throw new Error('order_open_at 不可為空')

    const closeAt =
      input.order_close_at !== undefined
        ? input.order_close_at
        : current.order_close_at
    const exchangeStart =
      input.exchange_open_at !== undefined
        ? input.exchange_open_at
        : current.exchange_open_at
    const exchangeEnd =
      input.exchange_close_at !== undefined
        ? input.exchange_close_at
        : current.exchange_close_at

    if (!exchangeStart || !exchangeEnd) {
      throw new Error('交換期間不可為空')
    }

    // 可下單＝開放期間；status 由期間推導。僅明確指定 Cancelled 時保留取消。
    const resolvedStatus: DrawBatchStatus =
      input.status === 'Cancelled'
        ? 'Cancelled'
        : current.status === 'Cancelled' && input.status === undefined
          ? 'Cancelled'
          : deriveDrawBatchStatus(openAt, closeAt)

    const seriesId = await resolveSeriesId(sql, {
      series_id: input.series_id,
      series_number: input.series_number ?? current.series_number,
    })
    if (formatSeriesId(seriesId) !== current.series_id) {
      const [order] = await sql`SELECT order_id FROM orders WHERE batch_id = ${batchId} LIMIT 1`
      if (order) throw new BatchHasOrdersError('這個批次已有正式訂單，不能修改卡片系列')
    }

    await sql`
      UPDATE draw_batches SET
        batch_name = ${name},
        series_id = ${seriesId},
        open_at = ${openAt},
        close_at = ${closeAt},
        exchange_start_at = ${exchangeStart},
        exchange_end_at = ${exchangeEnd},
        status = ${resolvedStatus},
        unit_price = ${unitPrice},
        unit_draw_cnt = ${unitDraw}
      WHERE batch_id = ${batchId}
    `

    return fetchById(sql, batchId)
  }))
}

export async function updateDrawBatchStatus(
  env: DbEnv,
  id: string,
  status: DrawBatchStatus,
): Promise<DrawBatch | null> {
  return updateDrawBatch(env, id, { status })
}
