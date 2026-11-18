import type { AdminOrderApplication, OrderApplication, OrderApplicationCreateRequest } from '@yuto-aikatsu/shared'
import type postgres from 'postgres'
import { withDb, type DbEnv } from '../db/client.js'
import { OrderApplicationError } from '../utils/order-application-error.js'

type Query = postgres.Sql | postgres.TransactionSql
type ApplicationRow = {
  application_id: string; batch_id: string; batch_name: string; draw_cnt: number
  unit_draw_cnt: number; unit_price_snapshot: number; amount: number
  transfer_amount: number; transfer_last_five: string; transfer_at: Date
  status: OrderApplication['status']; applied_at: Date; rejection_reason: string | null
}

function mapApplication(row: ApplicationRow): OrderApplication {
  return {
    id: `APP${row.application_id.padStart(3, '0')}`,
    batch_id: `B${row.batch_id.padStart(3, '0')}`, batch_name: row.batch_name,
    draw_count: row.draw_cnt, unit_draw_count: row.unit_draw_cnt,
    unit_price_snapshot: row.unit_price_snapshot, amount: row.amount,
    actual_amount: row.transfer_amount, transfer_last_five: row.transfer_last_five,
    transfer_at: row.transfer_at.toISOString(), status: row.status,
    applied_at: row.applied_at.toISOString(), rejection_reason: row.rejection_reason,
  }
}

async function readApplications(sql: Query, memberId: string, applicationId?: string) {
  const rows = await sql<ApplicationRow[]>`
    SELECT a.application_id::text, a.batch_id::text, b.batch_name,
      a.draw_cnt, b.unit_draw_cnt, a.unit_price_snapshot,
      (a.draw_cnt / b.unit_draw_cnt) * a.unit_price_snapshot AS amount,
      a.status, a.applied_at, a.rejection_reason,
      p.transfer_amount, p.transfer_last_five, p.transfer_at
    FROM order_applications a
    JOIN draw_batches b ON b.batch_id = a.batch_id
    JOIN LATERAL (
      SELECT transfer_amount, transfer_last_five, transfer_at FROM payments
      WHERE application_id = a.application_id ORDER BY payment_id DESC LIMIT 1
    ) p ON TRUE
    WHERE a.member_id = ${memberId}
      ${applicationId ? sql`AND a.application_id = ${applicationId}` : sql``}
    ORDER BY a.applied_at DESC, a.application_id DESC
  `
  return rows.map(mapApplication)
}

export async function listMemberOrderApplications(env: DbEnv, memberId: string) {
  return withDb(env, sql => readApplications(sql, memberId))
}

export async function listAdminOrderApplications(env: DbEnv): Promise<AdminOrderApplication[]> {
  return withDb(env, async sql => {
    const rows = await sql<(ApplicationRow & {
      member_id: string; nickname: string; approval_status: string; account_status: string
      payment_id: string; reviewed_by_admin_id: string | null; last_admin_response_at: Date | null
    })[]>`
      SELECT a.application_id::text, a.batch_id::text, b.batch_name, a.draw_cnt, b.unit_draw_cnt,
        a.unit_price_snapshot, (a.draw_cnt / b.unit_draw_cnt) * a.unit_price_snapshot AS amount,
        a.status, a.applied_at, a.rejection_reason, a.member_id::text,
        m.nickname, m.approval_status, m.account_status,
        a.reviewed_by_admin_id::text, a.last_admin_response_at,
        p.payment_id::text, p.transfer_amount, p.transfer_last_five, p.transfer_at
      FROM order_applications a
      JOIN draw_batches b ON b.batch_id = a.batch_id
      JOIN members m ON m.member_id = a.member_id
      JOIN LATERAL (SELECT * FROM payments WHERE application_id = a.application_id ORDER BY payment_id DESC LIMIT 1) p ON TRUE
      ORDER BY a.applied_at DESC, a.application_id DESC
    `
    return rows.map(row => ({
      ...mapApplication(row), member_id: row.member_id, member_nickname: row.nickname,
      member_approval_status: row.approval_status, member_account_status: row.account_status,
      payment_id: row.payment_id, reviewed_by_admin_id: row.reviewed_by_admin_id,
      reviewed_at: row.last_admin_response_at?.toISOString() ?? null,
    }))
  })
}

export async function insertOrderApplication(env: DbEnv, memberId: string, input: OrderApplicationCreateRequest) {
  return withDb(env, async sql => sql.begin(async tx => {
    // 只序列化同一會員、同一份送出資料；並行重試也只能建立一次。
    await tx`SELECT pg_advisory_xact_lock(hashtextextended(${`${memberId}:${input.submission_key}`}, 0))`
    const [existing] = await tx`
      SELECT a.application_id::text, a.batch_id::text, a.draw_cnt, b.unit_draw_cnt,
        p.transfer_last_five, p.transfer_amount, p.transfer_at
      FROM order_applications a
      JOIN draw_batches b ON b.batch_id = a.batch_id
      JOIN LATERAL (SELECT * FROM payments WHERE application_id = a.application_id ORDER BY payment_id ASC LIMIT 1) p ON TRUE
      WHERE a.member_id = ${memberId} AND a.submission_key = ${input.submission_key}
    `
    if (existing) {
      if (existing.batch_id !== input.batch_id.slice(1).replace(/^0+(?=\d)/, '') ||
          existing.draw_cnt / existing.unit_draw_cnt !== input.units ||
          existing.transfer_last_five !== input.transfer_last_five || existing.transfer_amount !== input.transfer_amount ||
          new Date(existing.transfer_at).toISOString() !== input.transfer_at) {
        throw new OrderApplicationError(409, 'SUBMISSION_CONFLICT', '這份送出資料已建立申請，請到「我的訂單」確認；新申請請重新開始')
      }
      return (await readApplications(tx, memberId, existing.application_id))[0]
    }
    // 與管理員更新批次互斥，讀到的單價、抽數及開放時間必須來自同一版本。
    const [batch] = await tx`
      SELECT * FROM draw_batches
      WHERE batch_id = ${input.batch_id.slice(1)} FOR SHARE
    `
    if (!batch) throw new OrderApplicationError(404, 'BATCH_NOT_FOUND', '找不到這個代抽批次')
    // 鎖等待可能跨過截止時間，必須在取得鎖後才讀取資料庫時鐘。
    const [clock] = await tx`SELECT clock_timestamp() AS checked_at`
    const now = new Date(clock.checked_at).getTime()
    if (batch.status === 'Cancelled' || now < new Date(batch.open_at).getTime() ||
        (batch.close_at && now > new Date(batch.close_at).getTime())) {
      throw new OrderApplicationError(409, 'BATCH_NOT_OPEN', '這個批次目前未開放申請，請重新選擇批次')
    }
    const draws = batch.unit_draw_cnt * input.units
    const amount = batch.unit_price * input.units
    if (!Number.isSafeInteger(draws) || draws > 2147483647 || !Number.isSafeInteger(amount) || amount > 2147483647) {
      throw new OrderApplicationError(400, 'VALIDATION_ERROR', '申請抽數或金額超過可處理範圍')
    }
    const [created] = await tx`
      INSERT INTO order_applications
        (member_id, batch_id, submission_key, draw_cnt, unit_price_snapshot)
      VALUES (${memberId}, ${input.batch_id.slice(1)}, ${input.submission_key}, ${draws},
        ${batch.unit_price}) RETURNING application_id::text
    `
    await tx`
      INSERT INTO payments (application_id, transfer_last_five, transfer_amount, transfer_at)
      VALUES (${created.application_id}, ${input.transfer_last_five}, ${input.transfer_amount}, ${input.transfer_at})
    `
    return (await readApplications(tx, memberId, created.application_id))[0]
  }))
}
