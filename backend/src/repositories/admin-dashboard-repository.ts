import type { AdminDashboardResponse } from '@yuto-aikatsu/shared'
import { withDb, type DbEnv } from '../db/client.js'
import { memberStatsQuery } from './member-repository.js'

export function getAdminDashboard(env: DbEnv) {
  return withDb(env, async (sql) => {
    const [dashboard] = await sql<AdminDashboardResponse[]>`
      WITH order_progress AS (
        SELECT o.order_id, o.member_id, o.created_at, o.draw_cnt AS draw_count,
          COALESCE(SUM(r.card_count), 0)::int AS drawn_count
        FROM orders o
        LEFT JOIN draw_results r ON r.order_id = o.order_id AND r.status = 'Published'
        GROUP BY o.order_id
      ), order_stats AS (
        SELECT COUNT(*)::int AS total_orders,
          COUNT(*) FILTER (WHERE drawn_count < draw_count)::int AS incomplete_orders
        FROM order_progress
      ), recent_orders AS (
        SELECT p.order_id, p.created_at, m.nickname AS member_nickname, p.draw_count, p.drawn_count
        FROM order_progress p JOIN members m ON m.member_id = p.member_id
        ORDER BY p.created_at DESC, p.order_id DESC
        LIMIT 10
      )
      SELECT member_stats.*, order_stats.*,
        (SELECT COUNT(*)::int FROM order_applications a WHERE a.status = 'Pending'
          AND EXISTS (SELECT 1 FROM payments p WHERE p.application_id = a.application_id)) AS pending_payment_review,
        (SELECT COUNT(*)::int FROM shipments WHERE status = 'Pending') AS pending_shipments,
        (SELECT COUNT(*)::int FROM exchange_requests WHERE status = 'Pending_Admin') AS pending_exchange_review,
        COALESCE((
          SELECT jsonb_agg(jsonb_build_object(
            'id', 'O' || LPAD(order_id::text, GREATEST(3, LENGTH(order_id::text)), '0'),
            'member_nickname', member_nickname, 'draw_count', draw_count, 'drawn_count', drawn_count
          ) ORDER BY created_at DESC, order_id DESC)
          FROM recent_orders
        ), '[]'::jsonb) AS recent_orders
      FROM (${memberStatsQuery(sql)}) member_stats CROSS JOIN order_stats
    `
    return dashboard
  })
}
