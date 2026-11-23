import type { OrderApplicationCreateRequest } from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import { correctApplicationPayment, insertOrderApplication, listMemberOrderApplications } from '../repositories/order-application-repository.js'
import { notifyOrderApplication } from './notification-service.js'
import { OrderApplicationError } from '../utils/order-application-error.js'
import { parseApplicationEntityId, parsePaymentReport } from '../utils/payment-validation.js'

const invalid = (message: string): never => { throw new OrderApplicationError(400, 'VALIDATION_ERROR', message) }

export function parseOrderApplication(body: unknown): OrderApplicationCreateRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid('請填寫完整的代抽申請資料')
  const value = body as Record<string, unknown>
  if (typeof value.batch_id !== 'string' || !/^B\d{1,19}$/i.test(value.batch_id.trim())) return invalid('批次編號格式不正確')
  const batchId = BigInt(value.batch_id.trim().slice(1))
  if (batchId <= 0n || batchId > 9223372036854775807n) return invalid('批次編號格式不正確')
  if (typeof value.units !== 'number' || !Number.isInteger(value.units) || value.units < 1 || value.units > 10) {
    return invalid('每次請申請 1～10 個計價單位')
  }
  return {
    ...parsePaymentReport(value),
    batch_id: `B${batchId.toString().padStart(3, '0')}`,
    units: value.units,
  }
}

export async function createOrderApplication(env: DbEnv, memberId: string, body: unknown) {
  const input = parseOrderApplication(body)
  const application = await insertOrderApplication(env, memberId, input)
  await notifyOrderApplication(env, application.batch_name, false, `application:new:${application.id}`)
  return { application }
}

export async function getMyOrderApplications(env: DbEnv, memberId: string) {
  return { applications: await listMemberOrderApplications(env, memberId) }
}

export async function correctMyApplicationPayment(env: DbEnv, memberId: string, id: string, body: unknown) {
  const applicationId = parseApplicationEntityId(id, 'APP', '申請編號')
  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalid('請提供完整的補正資料')
  const value = body as Record<string, unknown>
  const result = await correctApplicationPayment(env, memberId, applicationId, {
    ...parsePaymentReport(value), payment_id: parseApplicationEntityId(value.payment_id, '', '付款編號'),
  })
  if (!result.already_submitted) {
    await notifyOrderApplication(env, result.application.batch_name, true, `application:revised:${result.application.id}:${result.application.payment_id}`)
  }
  return result
}
