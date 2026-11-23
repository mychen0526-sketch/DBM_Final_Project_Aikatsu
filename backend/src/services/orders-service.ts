import type { AdminOrderListResponse, OrderListResponse } from '@yuto-aikatsu/shared'
import type { DbEnv } from '../db/client.js'
import { notifyManualOrder } from './notification-service.js'
import { insertManualOrder, listOrders } from '../repositories/orders-repository.js'
import { parseManualOrder } from '../utils/manual-order-validation.js'

export async function getAdminOrders(env: DbEnv): Promise<AdminOrderListResponse> {
  return { orders: await listOrders(env) }
}

export async function getMyOrders(env: DbEnv, memberId: string): Promise<OrderListResponse> {
  const orders = await listOrders(env, memberId)
  return { orders: orders.map(({ member_id, member_nickname, recorded_count, created_by_admin_id, ...order }) => order) }
}

export async function createManualOrder(env: DbEnv, adminId: string, body: unknown) {
  const result = await insertManualOrder(env, adminId, parseManualOrder(body))
  if (!result.already_created) {
    await notifyManualOrder(env, result.order.member_id, result.order.id, result.order.batch_name)
  }
  return result
}
