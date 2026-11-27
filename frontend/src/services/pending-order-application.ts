import type { DrawBatch, OrderApplicationCreateRequest } from '@yuto-aikatsu/shared'

type PendingStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export type PendingOrderBatch = Pick<DrawBatch, 'id' | 'name' | 'unit_draw_count' | 'unit_price'>
export interface PendingOrderApplication {
  version: 1
  memberId: string
  input: OrderApplicationCreateRequest
  batch: PendingOrderBatch
}

const storageKey = (memberId: string) => `yuto:pending-order-application:v1:${memberId}`
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const integer = (value: unknown, min: number, max = 2147483647): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max

function validate(value: unknown, memberId: string): PendingOrderApplication {
  if (!isRecord(value) || value.version !== 1 || value.memberId !== memberId || !isRecord(value.input) || !isRecord(value.batch)) {
    throw new Error('無法讀取上次送出的申請紀錄，請先到「我的訂單」確認申請。')
  }
  const { input, batch } = value
  if (typeof input.submission_key !== 'string' || !/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(input.submission_key) ||
      typeof input.batch_id !== 'string' || !/^B\d{1,19}$/i.test(input.batch_id) || !integer(input.units, 1, 10) ||
      typeof input.transfer_last_five !== 'string' || !/^\d{5}$/.test(input.transfer_last_five) || !integer(input.transfer_amount, 0) ||
      typeof input.transfer_at !== 'string' || !Number.isFinite(Date.parse(input.transfer_at)) ||
      new Date(input.transfer_at).toISOString() !== input.transfer_at || batch.id !== input.batch_id ||
      typeof batch.name !== 'string' || !batch.name.trim() || !integer(batch.unit_draw_count, 1) || !integer(batch.unit_price, 0)) {
    throw new Error('上次送出的申請紀錄不完整，請先到「我的訂單」確認申請。')
  }
  return {
    version: 1, memberId,
    input: {
      submission_key: input.submission_key, batch_id: input.batch_id, units: input.units,
      transfer_last_five: input.transfer_last_five, transfer_amount: input.transfer_amount, transfer_at: input.transfer_at,
    },
    batch: { id: input.batch_id, name: batch.name, unit_draw_count: batch.unit_draw_count, unit_price: batch.unit_price },
  }
}

export function loadPendingOrderApplication(storage: PendingStorage, memberId: string): PendingOrderApplication | null {
  const raw = storage.getItem(storageKey(memberId))
  if (raw === null) return null
  return validate(JSON.parse(raw) as unknown, memberId)
}

// Write before sending the HTTP request so closing the tab cannot lose its retry identity.
export function savePendingOrderApplication(storage: PendingStorage, memberId: string, input: OrderApplicationCreateRequest, batch: PendingOrderBatch) {
  const next = validate({ version: 1, memberId, input, batch }, memberId)
  const existing = loadPendingOrderApplication(storage, memberId)
  if (existing && JSON.stringify(existing.input) !== JSON.stringify(next.input)) {
    throw new Error('另有一筆尚未確認的申請，請重新整理以找回該筆資料，或先到「我的訂單」確認。')
  }
  const saved = existing ?? next
  storage.setItem(storageKey(memberId), JSON.stringify(saved))
  return saved
}

export function clearPendingOrderApplication(storage: PendingStorage, memberId: string, submissionKey: string) {
  const existing = loadPendingOrderApplication(storage, memberId)
  if (existing?.input.submission_key === submissionKey) storage.removeItem(storageKey(memberId))
}
