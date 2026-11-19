import { Hono } from 'hono'
import type { MeResponse, MemberShipmentListResponse } from '@yuto-aikatsu/shared'
import { requireMember } from '../middleware/require-member.js'
import type { AppEnv } from '../types/env.js'
import { ok } from '../utils/response.js'
import { fail } from '../utils/response.js'
import { getMyCards } from '../services/card-instance-service.js'
import { DrawResultError } from '../utils/draw-result-validation.js'
import { listMyOrderApplications } from './order-applications.js'
import { listMyOrders } from './orders.js'
import { listMemberShipments } from '../repositories/shipment-repository.js'

export const meRoutes = new Hono<AppEnv>()
meRoutes.use('*', requireMember)
meRoutes.get('/', (c) => ok<MeResponse>(c, { member: c.get('member') }))
meRoutes.get('/order-applications', listMyOrderApplications)
meRoutes.get('/orders', listMyOrders)
meRoutes.get('/shipments', async (c) => ok<MemberShipmentListResponse>(c, {
  shipments: await listMemberShipments(c.env, c.get('member').id),
}))
meRoutes.get('/cards', async c => {
  try { return ok(c, await getMyCards(c.env, c.get('member').id, c.req.query('exchange_status'))) }
  catch (error) {
    if (error instanceof DrawResultError) return fail(c, error.status, error.code, error.message)
    throw error
  }
})
