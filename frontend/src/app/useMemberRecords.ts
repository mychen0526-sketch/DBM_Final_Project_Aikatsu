import { useMemo } from 'react'
import { useAuth } from './AuthContext'
import type { OrderApplicationMock, FormalOrderMock } from '../mocks/orders'
import type { CardInstanceMock } from '../mocks/cards'
import type { ExchangeRequestMock } from '../mocks/exchange-requests'
import type { ShipmentMock } from '../mocks/shipments'

/**
 * Personal business APIs/tables are not implemented yet. Never use shared demo
 * fixtures as a member's records. Replace this boundary with authenticated
 * /api/me queries when those modules are available; no demo-account exception.
 */
export function useMemberRecords() {
  const { member } = useAuth()
  return useMemo(() => ({
    memberId: member?.id ?? null,
    applications: [] as OrderApplicationMock[],
    orders: [] as FormalOrderMock[],
    cards: [] as CardInstanceMock[],
    exchangeRequests: [] as ExchangeRequestMock[],
    shipments: [] as ShipmentMock[],
  }), [member?.id])
}
