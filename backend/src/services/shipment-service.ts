import { MAX_SHIPPING_FEE, type AdminShipmentCreateRequest } from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import {
  createShipment as insertShipment,
  listAdminShipments,
  listAvailableShipmentCards,
  parseDatabaseId,
  setShipmentStatus,
} from '../repositories/shipment-repository.js'

export class ShipmentValidationError extends Error {}
export class ShipmentNotFoundError extends Error {}
export class ShipmentConflictError extends Error {}

export async function getAvailableShipmentCards(env: DbEnv, memberId: string) {
  const parsedMemberId = parseDatabaseId(memberId, 'M')
  if (!parsedMemberId) throw new ShipmentValidationError('會員編號無效')
  return { cards: await listAvailableShipmentCards(env, parsedMemberId) }
}

export async function getAdminShipments(env: DbEnv) {
  return { shipments: await listAdminShipments(env) }
}

export async function createAdminShipment(
  env: DbEnv,
  adminId: string,
  input: AdminShipmentCreateRequest,
) {
  const memberId = parseDatabaseId(input?.member_id, 'M')
  const createdByAdminId = parseDatabaseId(adminId, 'M')
  if (!memberId || !createdByAdminId) {
    throw new ShipmentValidationError('會員編號無效')
  }
  if (
    !Number.isInteger(input?.international_shipping_fee) ||
    input.international_shipping_fee < 0 ||
    input.international_shipping_fee > MAX_SHIPPING_FEE
  ) {
    throw new ShipmentValidationError('國際運費必須為非負整數')
  }
  if (!Array.isArray(input.card_instance_ids) || input.card_instance_ids.length === 0) {
    throw new ShipmentValidationError('請至少選擇一張卡片')
  }
  const cardIds = input.card_instance_ids.map((id) => parseDatabaseId(id, 'I'))
  if (cardIds.some((id) => id === null)) {
    throw new ShipmentValidationError('卡片編號無效')
  }

  const result = await insertShipment(
    env,
    memberId,
    createdByAdminId,
    cardIds as number[],
    input.international_shipping_fee,
  )
  if (result.kind === 'member_unavailable') {
    throw new ShipmentConflictError('收件會員不存在、未通過審核或帳號未啟用')
  }
  if (result.kind === 'card_invalid') {
    throw new ShipmentConflictError('卡片不屬於該會員、尚未發布、已鎖定或不可出貨')
  }
  if (result.kind === 'card_already_assigned') {
    throw new ShipmentConflictError('至少一張卡片已在其他有效出貨單中')
  }
  return { id: `S${String(result.shipment_id).padStart(3, '0')}` }
}

export async function updateAdminShipmentStatus(
  env: DbEnv,
  id: string,
  status: 'Shipped' | 'Cancelled',
  cancellationReason?: string,
) {
  const shipmentId = parseDatabaseId(id, 'S')
  if (!shipmentId) throw new ShipmentValidationError('出貨單編號無效')
  if (status === 'Cancelled') {
    const reason = cancellationReason?.trim()
    if (!reason || reason.length > 500) {
      throw new ShipmentValidationError('取消原因必須為 1 至 500 字')
    }
    cancellationReason = reason
  }

  const result = await setShipmentStatus(env, shipmentId, status, cancellationReason)
  if (result === 'not_found') throw new ShipmentNotFoundError('找不到出貨單')
  if (result === 'not_pending') {
    throw new ShipmentConflictError('只有待出貨單可以取消或標記已出貨')
  }
  return { updated: true }
}
