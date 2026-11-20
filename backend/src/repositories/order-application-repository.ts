import type { AdminOrderApplication, OrderApplication, OrderApplicationCreateRequest, PaymentCorrectionRequest, PaymentCorrectionResponse, ReportedPayment } from '@yuto-aikatsu/shared'
import type postgres from 'postgres'
import { withDb, type DbEnv } from '../db/client.js'
import { OrderApplicationError } from '../utils/order-application-error.js'

type Query = postgres.Sql | postgres.TransactionSql
type ApplicationRow = {
  payment_id: string
  application_id: string; batch_id: string; batch_name: string; draw_cnt: number
  unit_draw_cnt: number; unit_price_snapshot: number; amount: number
  transfer_amount: number; transfer_last_five: string; transfer_at: Date
  reported_amount: number; payments: unknown
  status: OrderApplication['status']; applied_at: Date; rejection_reason: string | null
}

function mapPayments(value: unknown): ReportedPayment[] {
  if (!Array.isArray(value)) return []
  return value.map((item) => {
    const payment = item as ReportedPayment
    return {
      payment_id: String(payment.payment_id),
      transfer_last_five: payment.transfer_last_five,
      transfer_amount: Number(payment.transfer_amount),
      transfer_at: new Date(payment.transfer_at).toISOString(),
    }
  })
}

function mapApplication(row: ApplicationRow): OrderApplication {
  return {
    id: `APP${row.application_id.padStart(3, '0')}`,
    payment_id: row.payment_id,
    batch_id: `B${row.batch_id.padStart(3, '0')}`, batch_name: row.batch_name,
    draw_count: row.draw_cnt, unit_draw_count: row.unit_draw_cnt,
    unit_price_snapshot: row.unit_price_snapshot, amount: row.amount,
    actual_amount: row.reported_amount, transfer_last_five: row.transfer_last_five,
    transfer_at: row.transfer_at.toISOString(), payments: mapPayments(row.payments), status: row.status,
    applied_at: row.applied_at.toISOString(), rejection_reason: row.rejection_reason,
  }
}

async function readApplications(sql: Query, memberId: string, applicationId?: string) {
  const rows = await sql<ApplicationRow[]>`
    SELECT a.application_id::text, a.batch_id::text, b.batch_name,
      a.draw_cnt, b.unit_draw_cnt, a.unit_price_snapshot,
      (a.draw_cnt / b.unit_draw_cnt) * a.unit_price_snapshot AS amount,
      a.status, a.applied_at, a.rejection_reason,
      p.payment_id::text, p.transfer_amount, p.transfer_last_five, p.transfer_at,
      pay.reported_amount, pay.payments
    FROM order_applications a
    JOIN draw_batches b ON b.batch_id = a.batch_id
    JOIN LATERAL (
      SELECT payment_id, transfer_amount, transfer_last_five, transfer_at FROM payments
      WHERE application_id = a.application_id ORDER BY payment_id DESC LIMIT 1
    ) p ON TRUE
    JOIN LATERAL (
      SELECT COALESCE(SUM(transfer_amount), 0)::int AS reported_amount,
        COALESCE(jsonb_agg(jsonb_build_object(
          'payment_id', payment_id::text,
          'transfer_last_five', transfer_last_five,
          'transfer_amount', transfer_amount,
          'transfer_at', transfer_at
        ) ORDER BY payment_id), '[]'::jsonb) AS payments
      FROM payments WHERE application_id = a.application_id
    ) pay ON TRUE
    WHERE a.member_id = ${memberId}
      ${applicationId ? sql`AND a.application_id = ${applicationId}` : sql``}
    ORDER BY a.applied_at DESC, a.application_id DESC
  `
  return rows.map(mapApplication)
}

export async function correctApplicationPayment(env: DbEnv, memberId: string, applicationId: string, input: PaymentCorrectionRequest): Promise<PaymentCorrectionResponse> {
  return withDb(env, sql => sql.begin(async tx => {
    const [application] = await tx`SELECT * FROM order_applications
      WHERE application_id = ${applicationId} AND member_id = ${memberId} FOR UPDATE`
    if (!application) throw new OrderApplicationError(404, 'APPLICATION_NOT_FOUND', '找不到這筆代抽申請')
    const [existing] = await tx`SELECT * FROM payments
      WHERE application_id = ${applicationId} AND submission_key = ${input.submission_key}`
    if (existing) {
      if (String(existing.supersedes_payment_id) !== input.payment_id || existing.transfer_last_five !== input.transfer_last_five ||
        existing.transfer_amount !== input.transfer_amount || new Date(existing.transfer_at).toISOString() !== input.transfer_at) {
        throw new OrderApplicationError(409, 'SUBMISSION_CONFLICT', '這份補正識別碼已送出其他資料，請重新整理申請確認')
      }
      return { application: (await readApplications(tx, memberId, applicationId))[0], already_submitted: true }
    }
    if (application.status !== 'Revision_Required') throw new OrderApplicationError(409, 'APPLICATION_NOT_REVISION_REQUIRED', '這筆申請目前不需要補正，請重新整理申請確認')
    const [payment] = await tx`SELECT payment_id::text FROM payments WHERE application_id = ${applicationId} ORDER BY payment_id DESC LIMIT 1`
    if (!payment || payment.payment_id !== input.payment_id) throw new OrderApplicationError(409, 'PAYMENT_CHANGED', '付款回報已更新，請重新整理申請後再補正')
    const [batch] = await tx`SELECT status FROM draw_batches WHERE batch_id = ${application.batch_id} FOR SHARE`
    if (batch.status === 'Cancelled') throw new OrderApplicationError(409, 'BATCH_CANCELLED', '這個批次已取消，無法補正申請')
    await tx`INSERT INTO payments(application_id,submission_key,supersedes_payment_id,transfer_last_five,transfer_amount,transfer_at)
      VALUES(${applicationId},${input.submission_key},${input.payment_id},${input.transfer_last_five},${input.transfer_amount},${input.transfer_at})`
    await tx`UPDATE order_applications SET status = 'Pending', rejection_reason = NULL,
      reviewed_by_admin_id = NULL, last_admin_response_at = NULL WHERE application_id = ${applicationId}`
    return { application: (await readApplications(tx, memberId, applicationId))[0], already_submitted: false }
  }))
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
        p.payment_id::text, p.transfer_amount, p.transfer_last_five, p.transfer_at,
        pay.reported_amount, pay.payments
      FROM order_applications a
      JOIN draw_batches b ON b.batch_id = a.batch_id
      JOIN members m ON m.member_id = a.member_id
      JOIN LATERAL (SELECT * FROM payments WHERE application_id = a.application_id ORDER BY payment_id DESC LIMIT 1) p ON TRUE
      JOIN LATERAL (
        SELECT COALESCE(SUM(transfer_amount), 0)::int AS reported_amount,
          COALESCE(jsonb_agg(jsonb_build_object(
            'payment_id', payment_id::text,
            'transfer_last_five', transfer_last_five,
            'transfer_amount', transfer_amount,
            'transfer_at', transfer_at
          ) ORDER BY payment_id), '[]'::jsonb) AS payments
        FROM payments WHERE application_id = a.application_id
      ) pay ON TRUE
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
