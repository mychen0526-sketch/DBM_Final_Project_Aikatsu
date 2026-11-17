import { Hono } from 'hono'
import type { MeResponse } from '@yuto-aikatsu/shared'
import { requireMember } from '../middleware/require-member.js'
import type { AppEnv } from '../types/env.js'
import { ok } from '../utils/response.js'

export const meRoutes = new Hono<AppEnv>()
meRoutes.use('*', requireMember)
meRoutes.get('/', (c) => ok<MeResponse>(c, { member: c.get('member') }))
