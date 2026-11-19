import type {
  AdminShipmentCancelRequest,
  AdminShipmentCreateRequest,
  AdminShipmentStatusRequest,
} from '@yuto-aikatsu/shared'
import { MAX_SHIPPING_FEE } from '@yuto-aikatsu/shared'
import { Hono } from 'hono'
import { requireAdmin } from '../middleware/auth.js'
import { readShippingSettings, writeShippingSettings } from '../repositories/shipment-repository.js'
import {
  ShipmentConflictError,
  ShipmentNotFoundError,
  ShipmentValidationError,
  createAdminShipment,
  getAdminShipments,
  getAvailableShipmentCards,
  updateAdminShipmentStatus,
} from '../services/shipment-service.js'
import type { AppEnv } from '../types/env.js'
import { fail, ok } from '../utils/response.js'

export const adminShippingRoutes = new Hono<AppEnv>()
adminShippingRoutes.use('*', requireAdmin())

adminShippingRoutes.get('/settings', async (c) => ok(c, await readShippingSettings(c.env)))
adminShippingRoutes.patch('/settings', async (c) => {
  let body: unknown
  try {
    body = await c.req.json()
  } catch {
    return fail(c, 400, 'VALIDATION_ERROR', '請提供有效的 JSON 請求內容')
  }
  const fee = (body as { fee_per_card?: unknown } | null)?.fee_per_card
  if (typeof fee !== 'number' || !Number.isInteger(fee) || fee < 0 || fee > MAX_SHIPPING_FEE) {
    return fail(c, 400, 'VALIDATION_ERROR', '每張運費須為有效範圍內的非負整數')
  }
  return ok(c, await writeShippingSettings(c.env, fee))
})

function handleError(c: Parameters<typeof fail>[0], error: unknown) {
  if (error instanceof ShipmentValidationError) {
    return fail(c, 400, 'VALIDATION_ERROR', error.message)
  }
  if (error instanceof ShipmentNotFoundError) {
    return fail(c, 404, 'NOT_FOUND', error.message)
  }
  if (error instanceof ShipmentConflictError) {
    return fail(c, 409, 'CONFLICT', error.message)
  }
  if (error instanceof Error && error.message.includes('DATABASE_URL')) {
    return fail(c, 500, 'DB_NOT_CONFIGURED', '資料庫尚未設定')
  }
  throw error
}

adminShippingRoutes.get('/available-cards', async (c) => {
  try {
    const memberId = c.req.query('member_id') ?? ''
    return ok(c, await getAvailableShipmentCards(c.env, memberId))
  } catch (error) {
    return handleError(c, error)
  }
})

adminShippingRoutes.get('/shipments', async (c) => {
  try {
    return ok(c, await getAdminShipments(c.env))
  } catch (error) {
    return handleError(c, error)
  }
})

adminShippingRoutes.post('/shipments', async (c) => {
  let body: AdminShipmentCreateRequest
  try {
    body = (await c.req.json()) as AdminShipmentCreateRequest
  } catch {
    return fail(c, 400, 'VALIDATION_ERROR', '請提供有效的 JSON 請求內容')
  }
  try {
    const adminId = c.get('member').id
    return ok(c, await createAdminShipment(c.env, adminId, body), 201)
  } catch (error) {
    return handleError(c, error)
  }
})

adminShippingRoutes.post('/shipments/:id/cancel', async (c) => {
  let body: AdminShipmentCancelRequest
  try {
    body = (await c.req.json()) as AdminShipmentCancelRequest
  } catch {
    return fail(c, 400, 'VALIDATION_ERROR', '請提供有效的 JSON 請求內容')
  }
  try {
    return ok(
      c,
      await updateAdminShipmentStatus(
        c.env,
        c.req.param('id'),
        'Cancelled',
        body?.cancellation_reason,
      ),
    )
  } catch (error) {
    return handleError(c, error)
  }
})

adminShippingRoutes.patch('/shipments/:id/status', async (c) => {
  let body: AdminShipmentStatusRequest
  try {
    body = (await c.req.json()) as AdminShipmentStatusRequest
  } catch {
    return fail(c, 400, 'VALIDATION_ERROR', '請提供有效的 JSON 請求內容')
  }
  if (body?.status !== 'Shipped') {
    return fail(c, 400, 'VALIDATION_ERROR', '出貨狀態只允許更新為 Shipped')
  }
  try {
    return ok(
      c,
      await updateAdminShipmentStatus(c.env, c.req.param('id'), 'Shipped'),
    )
  } catch (error) {
    return handleError(c, error)
  }
})
