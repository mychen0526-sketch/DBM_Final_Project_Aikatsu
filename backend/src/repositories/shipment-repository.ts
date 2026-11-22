import type {
  AdminAvailableCard,
  AdminShipment,
  MemberShipment,
  MemberShipmentItem,
  ShippingSettings,
  ShipmentStatus,
} from '@yuto-aikatsu/shared'
import { MAX_SHIPPING_FEE } from '@yuto-aikatsu/shared'
import { withDb, type DbEnv } from '../db/client.js'

type ShipmentRow = {
  shipment_id: number | string
  member_id: number | string
  member_nickname: string
  card_ids: string[]
  international_shipping_fee: number
  status: ShipmentStatus
  created_at: Date | string
  shipped_at: Date | string | null
  cancelled_at: Date | string | null
  cancellation_reason: string | null
}

function formatId(prefix: string, value: number | string) {
  return `${prefix}${String(value).padStart(3, '0')}`
}

export function parseDatabaseId(value: unknown, prefix: string): number | null {
  if (typeof value !== 'string') return null
  const match = new RegExp(`^${prefix}?0*(\\d+)$`, 'i').exec(value.trim())
  if (!match) return null
  const id = Number(match[1])
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

function iso(value: Date | string | null): string | null {
  if (value == null) return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString()
}

export async function listAvailableShipmentCards(
  env: DbEnv,
  memberId: number,
): Promise<AdminAvailableCard[]> {
  return withDb(env, async (sql) => {
    const rows = await sql`
      SELECT
        ci.instance_id,
        ci.current_owner_id,
        c.character_name,
        c.outfit_name,
        c.rarity,
        c.image_url,
        s.series_no,
        b.batch_id,
        o.order_id
      FROM card_instances ci
      JOIN draw_results dr ON dr.result_id = ci.result_id AND dr.status = 'Published'
      JOIN orders o ON o.order_id = dr.order_id
      JOIN draw_batches b ON b.batch_id = o.batch_id
      JOIN card_catalog c ON c.catalog_id = ci.catalog_id
      JOIN card_series s ON s.series_id = c.series_id
      JOIN members m ON m.member_id = ci.current_owner_id
      WHERE ci.current_owner_id = ${memberId}
        AND ci.exchange_status IN ('Available', 'Exchanged')
        AND m.approval_status = 'Approved'
        AND m.account_status = 'Active'
        AND NOT EXISTS (
          SELECT 1
          FROM shipment_items si
          JOIN shipments sh ON sh.shipment_id = si.shipment_id
          WHERE si.card_instance_id = ci.instance_id
            AND sh.status <> 'Cancelled'
        )
      ORDER BY b.batch_id, o.order_id, ci.instance_id
    `

    return (rows as unknown as Array<{
      instance_id: number | string
      current_owner_id: number | string
      character_name: string
      outfit_name: string
      rarity: string
      image_url: string | null
      series_no: string
      batch_id: number | string
      order_id: number | string
    }>).map((row) => ({
      id: formatId('I', row.instance_id),
      member_id: String(row.current_owner_id),
      name: `${row.character_name}・${row.outfit_name}`,
      rarity: row.rarity,
      image_url: row.image_url,
      series_number: Number(row.series_no),
      batch_id: formatId('B', row.batch_id),
      order_id: formatId('O', row.order_id),
    }))
  })
}

export async function listAdminShipments(env: DbEnv): Promise<AdminShipment[]> {
  return withDb(env, async (sql) => {
    const rows = await sql`
      SELECT
        sh.shipment_id,
        sh.member_id,
        m.nickname AS member_nickname,
        COALESCE(
          ARRAY_AGG('I' || LPAD(si.card_instance_id::text,
            GREATEST(3, LENGTH(si.card_instance_id::text)), '0') ORDER BY si.card_instance_id)
            FILTER (WHERE si.card_instance_id IS NOT NULL),
          ARRAY[]::text[]
        ) AS card_ids,
        sh.international_shipping_fee,
        sh.status,
        sh.created_at,
        sh.shipped_at,
        sh.cancelled_at,
        sh.cancellation_reason
      FROM shipments sh
      JOIN members m ON m.member_id = sh.member_id
      LEFT JOIN shipment_items si ON si.shipment_id = sh.shipment_id
      GROUP BY sh.shipment_id, m.nickname
      ORDER BY sh.created_at DESC, sh.shipment_id DESC
    `
    return (rows as unknown as ShipmentRow[]).map((row) => ({
      id: formatId('S', row.shipment_id),
      member_id: String(row.member_id),
      member_nickname: row.member_nickname,
      card_ids: row.card_ids,
      fee: Number(row.international_shipping_fee),
      status: row.status,
      created_at: iso(row.created_at) ?? '',
      shipped_at: iso(row.shipped_at),
      cancelled_at: iso(row.cancelled_at),
      cancellation_reason: row.cancellation_reason,
    }))
  })
}

export async function listMemberShipments(env: DbEnv, memberId: string): Promise<MemberShipment[]> {
  return withDb(env, async (sql) => {
    const rows = await sql<(Omit<MemberShipment, 'id'> & { shipment_id: string })[]>`
      SELECT sh.shipment_id::text, sh.status, sh.created_at, sh.shipped_at, sh.cancelled_at,
        sh.cancellation_reason, sh.international_shipping_fee,
        COALESCE(jsonb_agg(jsonb_build_object(
          'card_instance_id', i.instance_id::text,
          'name', c.character_name || '・' || c.outfit_name || c.part,
          'rarity', c.rarity,
          'image_url', c.image_url,
          'series_number', s.series_no
        ) ORDER BY i.instance_id) FILTER (WHERE i.instance_id IS NOT NULL), '[]'::jsonb) AS items
      FROM shipments sh
      LEFT JOIN shipment_items si ON si.shipment_id = sh.shipment_id
      LEFT JOIN card_instances i ON i.instance_id = si.card_instance_id
      LEFT JOIN card_catalog c ON c.catalog_id = i.catalog_id
      LEFT JOIN card_series s ON s.series_id = c.series_id
      WHERE sh.member_id = ${memberId}
      GROUP BY sh.shipment_id
      ORDER BY sh.created_at DESC, sh.shipment_id DESC
    `
    return rows.map(({ shipment_id, items, created_at, shipped_at, cancelled_at, ...record }) => ({
      ...record,
      id: formatId('S', shipment_id),
      created_at: iso(created_at) ?? '',
      shipped_at: iso(shipped_at),
      cancelled_at: iso(cancelled_at),
      items: items.map((item: MemberShipmentItem) => ({
        ...item,
        card_instance_id: formatId('I', item.card_instance_id),
        series_number: Number(item.series_number),
      })),
    }))
  })
}

export function readShippingSettings(env: DbEnv) {
  return withDb(env, async (sql) => {
    const [settings] = await sql<ShippingSettings[]>`
      SELECT fee_per_card FROM shipping_settings WHERE singleton
    `
    return settings
  })
}

export function writeShippingSettings(env: DbEnv, feePerCard: number) {
  return withDb(env, async (sql) => {
    const [settings] = await sql<ShippingSettings[]>`
      INSERT INTO shipping_settings (singleton, fee_per_card) VALUES (TRUE, ${feePerCard})
      ON CONFLICT (singleton) DO UPDATE SET fee_per_card = EXCLUDED.fee_per_card
      RETURNING fee_per_card
    `
    return settings
  })
}

export type CreateShipmentResult =
  | { kind: 'created'; shipment_id: number }
  | { kind: 'member_unavailable' }
  | { kind: 'card_invalid' }
  | { kind: 'card_already_assigned' }
  | { kind: 'fee_changed' }
  | { kind: 'fee_overflow' }

export async function createShipment(
  env: DbEnv,
  memberId: number,
  adminId: number,
  cardIds: number[],
  expectedFeePerCard: number,
): Promise<CreateShipmentResult> {
  return withDb(env, (sql) =>
    sql.begin(async (tx) => {
      const members = await tx`
        SELECT member_id
        FROM members
        WHERE member_id = ${memberId}
          AND role = 'User'
          AND approval_status = 'Approved'
          AND account_status = 'Active'
        FOR SHARE
      `
      if (!members.length) return { kind: 'member_unavailable' as const }

      const uniqueCardIds = [...new Set(cardIds)].sort((a, b) => a - b)
      if (uniqueCardIds.length !== cardIds.length) {
        return { kind: 'card_invalid' as const }
      }

      for (const cardId of uniqueCardIds) {
        const cards = await tx`
          SELECT ci.instance_id
          FROM card_instances ci
          JOIN draw_results dr ON dr.result_id = ci.result_id AND dr.status = 'Published'
          WHERE ci.instance_id = ${cardId}
            AND ci.current_owner_id = ${memberId}
            AND ci.exchange_status IN ('Available', 'Exchanged')
          FOR UPDATE OF ci
        `
        if (!cards.length) return { kind: 'card_invalid' as const }
      }

      for (const cardId of uniqueCardIds) {
        const assigned = await tx`
          SELECT 1
          FROM shipment_items si
          JOIN shipments sh ON sh.shipment_id = si.shipment_id
          WHERE si.card_instance_id = ${cardId}
            AND sh.status <> 'Cancelled'
          LIMIT 1
        `
        if (assigned.length) return { kind: 'card_already_assigned' as const }
      }

      const [settings] = await tx<ShippingSettings[]>`
        SELECT fee_per_card FROM shipping_settings WHERE singleton FOR SHARE
      `
      if (!settings) throw new Error('Shipping settings row is missing')
      if (settings.fee_per_card !== expectedFeePerCard) return { kind: 'fee_changed' as const }

      const fee = settings.fee_per_card * uniqueCardIds.length
      if (fee > MAX_SHIPPING_FEE) return { kind: 'fee_overflow' as const }

      const inserted = await tx`
        INSERT INTO shipments (
          member_id, international_shipping_fee, created_by_admin_id, status
        ) VALUES (${memberId}, ${fee}, ${adminId}, 'Pending')
        RETURNING shipment_id
      `
      const shipmentId = Number(
        (inserted[0] as { shipment_id: number | string }).shipment_id,
      )
      for (const cardId of uniqueCardIds) {
        await tx`
          INSERT INTO shipment_items (shipment_id, card_instance_id)
          VALUES (${shipmentId}, ${cardId})
        `
      }
      return { kind: 'created' as const, shipment_id: shipmentId }
    }),
  )
}

export type ShipmentStatusResult =
  | 'updated'
  | 'not_found'
  | 'not_pending'

export async function setShipmentStatus(
  env: DbEnv,
  shipmentId: number,
  status: 'Shipped' | 'Cancelled',
  cancellationReason?: string,
): Promise<ShipmentStatusResult> {
  const reason = cancellationReason ?? null
  return withDb(env, async (sql) => {
    const rows = status === 'Shipped'
      ? await sql`
          UPDATE shipments
          SET status = 'Shipped', shipped_at = NOW()
          WHERE shipment_id = ${shipmentId} AND status = 'Pending'
          RETURNING shipment_id
        `
      : await sql`
          UPDATE shipments
          SET status = 'Cancelled', cancelled_at = NOW(),
              cancellation_reason = ${reason}
          WHERE shipment_id = ${shipmentId} AND status IN ('Pending', 'Shipped')
          RETURNING shipment_id
        `
    if (rows.length) return 'updated'

    const existing = await sql`
      SELECT status FROM shipments WHERE shipment_id = ${shipmentId}
    `
    if (!existing.length) return 'not_found'
    return 'not_pending'
  })
}
