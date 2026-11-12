-- 示範種子資料（對齊前端／Mock 的 B001～B003）
-- 僅在 Docker 第一次初始化 volume 時自動匯入；之後可用 npm run db:seed 重跑（會先清空）

TRUNCATE draw_batches, card_series RESTART IDENTITY CASCADE;

INSERT INTO card_series (series_id, series_no, is_active, description) VALUES
  (1, '1', TRUE,  '第 1 彈｜星光收藏'),
  (2, '2', TRUE,  '第 2 彈｜夢幻舞台'),
  (3, '3', FALSE, '第 3 彈｜彩虹之約');

SELECT setval(pg_get_serial_sequence('card_series', 'series_id'), 3);

INSERT INTO draw_batches (
  batch_id,
  batch_name,
  series_id,
  open_at,
  close_at,
  exchange_start_at,
  exchange_end_at,
  status,
  unit_price,
  unit_draw_cnt
) VALUES
  (
    1,
    '第 1 彈｜星光收藏',
    1,
    '2026-10-01 00:00:00+08',
    '2026-10-31 23:59:59+08',
    '2026-10-16 10:00:00+08',
    '2026-10-25 23:59:59+08',
    'Open',
    300,
    10
  ),
  (
    2,
    '第 2 彈｜夢幻舞台',
    2,
    '2026-10-05 00:00:00+08',
    '2026-11-15 23:59:59+08',
    '2026-10-18 10:00:00+08',
    '2026-10-30 23:59:59+08',
    'Open',
    350,
    10
  ),
  (
    3,
    '第 3 彈｜彩虹之約',
    3,
    '2026-09-01 00:00:00+08',
    '2026-09-30 23:59:59+08',
    '2026-09-15 10:00:00+08',
    '2026-09-25 23:59:59+08',
    'Closed',
    320,
    10
  );

SELECT setval(pg_get_serial_sequence('draw_batches', 'batch_id'), 3);
