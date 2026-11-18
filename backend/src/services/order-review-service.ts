import type { OrderApplicationReviewRequest } from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import { listAdminOrderApplications } from '../repositories/order-application-repository.js'
import { reviewOrderApplication } from '../repositories/order-review-repository.js'
import { OrderApplicationError } from '../utils/order-application-error.js'

function parseId(value: unknown, prefix: string, label: string) {
  if (typeof value !== 'string' || !new RegExp(`^${prefix}[0-9]{1,19}$`, 'i').test(value)) {
    throw new OrderApplicationError(400, 'VALIDATION_ERROR', `${label}格式不正確`)
  }
  const id = BigInt(value.slice(prefix.length))
  if (id <= 0n || id > 9223372036854775807n) throw new OrderApplicationError(400, 'VALIDATION_ERROR', `${label}格式不正確`)
  return id.toString()
}

export async function getAdminOrderApplications(env: DbEnv) {
  return { applications: await listAdminOrderApplications(env) }
}

export async function reviewApplication(env: DbEnv, adminId: string, id: string, action: 'approve' | 'reject', body: unknown) {
  const applicationId = parseId(id, 'APP', '申請編號')
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new OrderApplicationError(400, 'VALIDATION_ERROR', '請提供審核資料')
  const value = body as Record<string, unknown>
  const input: OrderApplicationReviewRequest = { payment_id: parseId(value.payment_id, '', '付款編號') }
  if (action === 'reject') {
    if (typeof value.reason !== 'string' || !value.reason.trim() || value.reason.trim().length > 500) {
      throw new OrderApplicationError(400, 'VALIDATION_ERROR', '拒絕原因須為 1～500 字')
    }
    input.reason = value.reason.trim()
  }
  return reviewOrderApplication(env, adminId, applicationId, action, input)
}
