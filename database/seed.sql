-- 示範種子：アンコール第1彈 + 初代三彈系列／批次
-- 注意：TRUNCATE 會 CASCADE 清掉卡面／訂單等依賴資料。
-- 正式圖鑑請另跑：
--   npm run catalog:import
--   npm run catalog:build-classic && npm run seed:classic-series

TRUNCATE draw_batches, card_series RESTART IDENTITY CASCADE;

INSERT INTO card_series (series_id, series_no, is_active, description) VALUES
  (1, '1', TRUE,  'アイカツ！アンコール｜2026シリーズ第1彈'),
  (2, '2', TRUE,  '初代アイカツ！｜2012 第1彈'),
  (3, '3', TRUE,  '初代アイカツ！｜2014シリーズ第1彈'),
  (4, '4', TRUE,  '初代アイカツ！｜2016シリーズ第1彈');

SELECT setval(pg_get_serial_sequence('card_series', 'series_id'), 4);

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
    'アイカツ！アンコール｜第1彈',
    1,
    '2026-10-01 00:00:00+08',
    '2026-12-31 23:59:59+08',
    '2026-10-16 10:00:00+08',
    '2026-12-20 23:59:59+08',
    'Open',
    300,
    10
  ),
  (
    2,
    '初代アイカツ！｜2012 第1彈',
    2,
    '2026-11-01 00:00:00+08',
    '2026-12-15 23:59:59+08',
    '2026-11-20 10:00:00+08',
    '2026-12-10 23:59:59+08',
    'Open',
    280,
    10
  ),
  (
    3,
    '初代アイカツ！｜2014シリーズ第1彈',
    3,
    '2026-09-01 00:00:00+08',
    '2026-09-30 23:59:59+08',
    '2026-09-15 10:00:00+08',
    '2026-09-25 23:59:59+08',
    'Closed',
    300,
    10
  ),
  (
    4,
    '初代アイカツ！｜2016シリーズ第1彈',
    4,
    '2026-08-01 00:00:00+08',
    '2026-08-31 23:59:59+08',
    '2026-08-10 10:00:00+08',
    '2026-08-25 23:59:59+08',
    'Closed',
    320,
    10
  );

SELECT setval(pg_get_serial_sequence('draw_batches', 'batch_id'), 4);
