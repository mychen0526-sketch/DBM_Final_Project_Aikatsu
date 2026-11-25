import type { OrderApplicationReviewAction, OrderApplicationReviewRequest } from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import { listAdminOrderApplications } from '../repositories/order-application-repository.js'
import { reviewOrderApplication } from '../repositories/order-review-repository.js'
import { notifyOrderReview } from './notification-service.js'
import { OrderApplicationError } from '../utils/order-application-error.js'
import { parseApplicationEntityId as parseId } from '../utils/payment-validation.js'

export async function getAdminOrderApplications(env: DbEnv) {
  return { applications: await listAdminOrderApplications(env) }
}

export async function reviewApplication(env: DbEnv, adminId: string, id: string, action: OrderApplicationReviewAction, body: unknown) {
  const applicationId = parseId(id, 'APP', '申請編號')
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new OrderApplicationError(400, 'VALIDATION_ERROR', '請提供審核資料')
  const value = body as Record<string, unknown>
  const input: OrderApplicationReviewRequest = { payment_id: parseId(value.payment_id, '', '付款編號') }
  if (action !== 'approve') {
    if (typeof value.reason !== 'string' || !value.reason.trim() || value.reason.trim().length > 500) {
      throw new OrderApplicationError(400, 'VALIDATION_ERROR', '拒絕或補正原因須為 1～500 字')
    }
    input.reason = value.reason.trim()
  }
  const result = await reviewOrderApplication(env, adminId, applicationId, action, input)
  await notifyOrderReview(env, result.application_id, result.status)
  return result
}
