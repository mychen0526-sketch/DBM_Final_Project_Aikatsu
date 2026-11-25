import type { DrawBatch } from '@yuto-aikatsu/shared'

/**
 * Phase 1 Mock：與正式 API 欄位格式一致。
 * 之後改由 repositories 查詢 Neon PostgreSQL。
 */
export const mockDrawBatches: DrawBatch[] = [
  {
    id: 'B001',
    name: '第 1 彈｜星光收藏',
    series_id: 'S001',
    series_number: 1,
    unit_draw_count: 10,
    unit_price: 300,
    status: 'Open',
    order_open_at: '2026-10-01T00:00:00+08:00',
    order_close_at: '2026-10-31T23:59:59+08:00',
    exchange_open_at: '2026-10-16T10:00:00+08:00',
    exchange_close_at: '2026-10-25T23:59:59+08:00',
    description: '每 10 抽 NT$300 · 示範開放批次',
  },
  {
    id: 'B002',
    name: '第 2 彈｜夢幻舞台',
    series_id: 'S002',
    series_number: 2,
    unit_draw_count: 10,
    unit_price: 350,
    status: 'Open',
    order_open_at: '2026-10-05T00:00:00+08:00',
    order_close_at: '2026-11-15T23:59:59+08:00',
    exchange_open_at: '2026-10-18T10:00:00+08:00',
    exchange_close_at: '2026-10-30T23:59:59+08:00',
    description: '每 10 抽 NT$350 · 示範開放批次',
  },
  {
    id: 'B003',
    name: '第 3 彈｜彩虹之約',
    series_id: 'S003',
    series_number: 3,
    unit_draw_count: 10,
    unit_price: 320,
    status: 'Closed',
    order_open_at: null,
    order_close_at: null,
    exchange_open_at: null,
    exchange_close_at: null,
    description: '尚未開放申請',
  },
]
