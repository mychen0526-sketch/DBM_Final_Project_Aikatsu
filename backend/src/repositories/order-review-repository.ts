import type { OrderApplicationReviewAction, OrderApplicationReviewRequest, OrderApplicationReviewResponse } from '@yuto-aikatsu/shared'
import { withDb, type DbEnv } from '../db/client.js'
import { OrderApplicationError } from '../utils/order-application-error.js'

export async function reviewOrderApplication(
  env: DbEnv, adminId: string, applicationId: string, action: OrderApplicationReviewAction, input: OrderApplicationReviewRequest,
): Promise<OrderApplicationReviewResponse> {
  return withDb(env, async sql => sql.begin(async tx => {
    const [application] = await tx`SELECT * FROM order_applications WHERE application_id = ${applicationId} FOR UPDATE`
    if (!application) throw new OrderApplicationError(404, 'APPLICATION_NOT_FOUND', '找不到這筆代抽申請')
    if (application.status !== 'Pending') throw new OrderApplicationError(409, 'APPLICATION_REVIEWED', '這筆申請已經審核，請重新整理列表')
    // 申請列鎖同時阻擋新增付款的外部鍵檢查；確保審核的是目前最後一筆回報。
    const [payment] = await tx`SELECT * FROM payments WHERE application_id = ${applicationId} ORDER BY payment_id DESC LIMIT 1 FOR SHARE`
    if (!payment || String(payment.payment_id) !== input.payment_id) {
      throw new OrderApplicationError(409, 'PAYMENT_CHANGED', '付款回報已更新，請重新整理後再審核')
    }
    let orderId: string | null = null
    if (action === 'approve') {
      const [batch] = await tx`SELECT * FROM draw_batches WHERE batch_id = ${application.batch_id} FOR SHARE`
      const [member] = await tx`SELECT approval_status, account_status FROM members WHERE member_id = ${application.member_id} FOR SHARE`
      if (member.approval_status !== 'Approved' || member.account_status !== 'Active') {
        throw new OrderApplicationError(409, 'MEMBER_UNAVAILABLE', '會員尚未核准或帳號已停用，不能成立訂單')
      }
      if (batch.status === 'Cancelled') throw new OrderApplicationError(409, 'BATCH_CANCELLED', '這個批次已取消，不能核准申請')
      const units = application.draw_cnt / batch.unit_draw_cnt
      const total = units * application.unit_price_snapshot
      if (!Number.isInteger(units) || units < 1 || !Number.isSafeInteger(total) || total > 2147483647) {
        throw new OrderApplicationError(409, 'INVALID_APPLICATION', '申請抽數或金額不正確，請先確認資料')
      }
      if (payment.transfer_amount !== total) throw new OrderApplicationError(409, 'PAYMENT_MISMATCH', '回報金額與應付金額不同，請先確認匯款或拒絕申請')
      const [order] = await tx`
        INSERT INTO orders (member_id, batch_id, application_id, draw_cnt, unit_price_snapshot, total_price)
        VALUES (${application.member_id}, ${application.batch_id}, ${applicationId}, ${application.draw_cnt},
          ${application.unit_price_snapshot}, ${total}) RETURNING order_id::text
      `
      orderId = `O${order.order_id.padStart(3, '0')}`
      await tx`UPDATE order_applications SET status = 'Approved', approved_at = clock_timestamp(),
        last_admin_response_at = clock_timestamp(), reviewed_by_admin_id = ${adminId}, rejection_reason = NULL
        WHERE application_id = ${applicationId}`
    } else if (action === 'reject') {
      await tx`UPDATE order_applications SET status = 'Rejected', rejected_at = clock_timestamp(),
        last_admin_response_at = clock_timestamp(), reviewed_by_admin_id = ${adminId}, rejection_reason = ${input.reason!}
        WHERE application_id = ${applicationId}`
    } else {
      await tx`UPDATE payments SET revision_reason = ${input.reason!}, revision_requested_by_id = ${adminId},
        revision_requested_at = clock_timestamp() WHERE payment_id = ${input.payment_id}`
      await tx`UPDATE order_applications SET status = 'Revision_Required', rejection_reason = ${input.reason!},
        last_admin_response_at = clock_timestamp(), reviewed_by_admin_id = ${adminId}
        WHERE application_id = ${applicationId}`
    }
    return { application_id: `APP${applicationId.padStart(3, '0')}`,
      status: action === 'approve' ? 'Approved' : action === 'reject' ? 'Rejected' : 'Revision_Required', order_id: orderId }
  }))
}
