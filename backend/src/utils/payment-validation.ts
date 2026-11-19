import type { OrderApplicationCreateRequest } from '@yuto-aikatsu/shared'
import { OrderApplicationError } from './order-application-error.js'

const invalid = (message: string): never => { throw new OrderApplicationError(400, 'VALIDATION_ERROR', message) }

export function parseApplicationEntityId(value: unknown, prefix: string, label: string) {
  if (typeof value !== 'string' || !new RegExp(`^${prefix}[0-9]{1,19}$`, 'i').test(value)) return invalid(`${label}格式不正確`)
  const id = BigInt(value.slice(prefix.length))
  if (id <= 0n || id > 9223372036854775807n) return invalid(`${label}格式不正確`)
  return id.toString()
}

type PaymentReport = Pick<OrderApplicationCreateRequest, 'submission_key' | 'transfer_last_five' | 'transfer_amount' | 'transfer_at'>
export function parsePaymentReport(value: Record<string, unknown>): PaymentReport {
  if (typeof value.submission_key !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.submission_key)) {
    return invalid('送出識別碼格式不正確，請重新整理頁面')
  }
  if (typeof value.transfer_last_five !== 'string' || !/^\d{5}$/.test(value.transfer_last_five.trim())) return invalid('匯款帳號後五碼須為 5 位數字')
  if (typeof value.transfer_amount !== 'number' || !Number.isSafeInteger(value.transfer_amount) || value.transfer_amount < 0 || value.transfer_amount > 2147483647) {
    return invalid('匯款金額須為 0～2,147,483,647 的整數')
  }
  if (typeof value.transfer_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(value.transfer_at)) return invalid('請填寫有效的匯款時間')
  const [year, month, day] = value.transfer_at.slice(0, 10).split('-').map(Number)
  if (year < 1 || month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate()) return invalid('請填寫有效的匯款日期')
  const transferredAt = new Date(value.transfer_at)
  if (!Number.isFinite(transferredAt.getTime()) || transferredAt.getTime() > Date.now() + 300000) return invalid('匯款時間無效或晚於目前時間')
  return { submission_key: value.submission_key.toLowerCase(), transfer_last_five: value.transfer_last_five.trim(),
    transfer_amount: value.transfer_amount, transfer_at: transferredAt.toISOString() }
}
