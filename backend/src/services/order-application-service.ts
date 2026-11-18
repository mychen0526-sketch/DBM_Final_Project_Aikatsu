import type { OrderApplicationCreateRequest } from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import { insertOrderApplication, listMemberOrderApplications } from '../repositories/order-application-repository.js'
import { OrderApplicationError } from '../utils/order-application-error.js'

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
  if (typeof value.submission_key !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.submission_key)) {
    return invalid('送出識別碼格式不正確，請重新開啟下單頁面')
  }
  if (typeof value.transfer_last_five !== 'string' || !/^\d{5}$/.test(value.transfer_last_five.trim())) return invalid('匯款帳號後五碼須為 5 位數字')
  if (typeof value.transfer_amount !== 'number' || !Number.isSafeInteger(value.transfer_amount) || value.transfer_amount < 0 || value.transfer_amount > 2147483647) {
    return invalid('匯款金額須為 0～2,147,483,647 的整數')
  }
  if (typeof value.transfer_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value.transfer_at)) {
    return invalid('請填寫有效的匯款時間')
  }
  const [year, month, day] = value.transfer_at.slice(0, 10).split('-').map(Number)
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) {
    return invalid('請填寫有效的匯款日期')
  }
  const transferredAt = new Date(value.transfer_at)
  if (!Number.isFinite(transferredAt.getTime()) || transferredAt.getTime() > Date.now() + 5 * 60_000) return invalid('匯款時間無效或晚於目前時間')
  return {
    submission_key: value.submission_key.toLowerCase(),
    batch_id: `B${batchId.toString().padStart(3, '0')}`,
    units: value.units,
    transfer_last_five: value.transfer_last_five.trim(),
    transfer_amount: value.transfer_amount,
    transfer_at: transferredAt.toISOString(),
  }
}

export async function createOrderApplication(env: DbEnv, memberId: string, body: unknown) {
  const input = parseOrderApplication(body)
  return { application: await insertOrderApplication(env, memberId, input) }
}

export async function getMyOrderApplications(env: DbEnv, memberId: string) {
  return { applications: await listMemberOrderApplications(env, memberId) }
}
