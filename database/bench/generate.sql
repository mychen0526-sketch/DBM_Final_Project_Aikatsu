-- 效能測試資料產生器。僅在獨立測試庫執行。
-- 只允許連到 yuto_aikatsu_bench。連到 yuto_aikatsu 會直接停止，不會寫入正式庫。
-- 重跑會清掉測試庫的會員、訂單、卡片、交換、出貨、通知。已複製的圖鑑與批次會保留。
--
-- 之後要跑時，在專案根目錄依序做這四步（不要用 db:reset，也不要跑 seed:yuto-batch1）：
--
-- 1. 另開測試庫
--    docker compose exec -T db psql -U yuto -d yuto_aikatsu -c "CREATE DATABASE yuto_aikatsu_bench;"
--
-- 2. 只對測試庫套用 migration
--    Get-ChildItem database\migrations\*.sql | Sort-Object Name | ForEach-Object {
--      Get-Content -Raw $_.FullName | docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu_bench
--    }
--
-- 3. 從正式庫複製圖鑑與批次（不複製會員與訂單）
--    docker compose exec -T db pg_dump -U yuto -d yuto_aikatsu --data-only --column-inserts -t card_series -t card_catalog -t draw_batches |
--      docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu_bench
--
-- 4. 產生測試資料
--    docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu_bench -f /database/bench/generate.sql
--
-- 預設量：2000 位會員、每人 10 筆訂單、每筆 10 張卡（共 20 萬張）、
-- 5000 則貼文、8000 筆交換申請、3000 張出貨單、每人 15 則通知。
-- 要改量，只改下面 INSERT INTO bench_scale 那一列。每筆訂單的卡片數必須在 1 到 1000。

\set ON_ERROR_STOP on

DO $$
BEGIN
  IF current_database() <> 'yuto_aikatsu_bench' THEN
    RAISE EXCEPTION '這個腳本只能在 yuto_aikatsu_bench 執行，目前是 %', current_database();
  END IF;
  IF (SELECT count(*) FROM card_series) = 0 OR (SELECT count(*) FROM card_catalog) = 0 THEN
    RAISE EXCEPTION '測試庫還沒有圖鑑。請先複製 card_series 與 card_catalog，不要在正式庫執行。';
  END IF;
END $$;

DROP TABLE IF EXISTS bench_scale;
CREATE TEMP TABLE bench_scale (
  members integer NOT NULL,
  orders_per_member integer NOT NULL,
  cards_per_order integer NOT NULL,
  posts integer NOT NULL,
  requests integer NOT NULL,
  shipments integer NOT NULL,
  notices_per_member integer NOT NULL
);

INSERT INTO bench_scale VALUES (2000, 10, 10, 5000, 8000, 3000, 15);

DO $$
DECLARE
  member_count integer;
  orders_per_member integer;
  cards_per_order integer;
BEGIN
  SELECT members, bench_scale.orders_per_member, bench_scale.cards_per_order
    INTO member_count, orders_per_member, cards_per_order
  FROM bench_scale;

  IF member_count < 2
     OR orders_per_member < 1
     OR cards_per_order < 1
     OR cards_per_order > 1000
     OR member_count * orders_per_member * cards_per_order < 2 THEN
    RAISE EXCEPTION '數量不合理：會員至少 2、每筆訂單卡片 1 到 1000、卡片總數至少 2';
  END IF;
END $$;

BEGIN;
SET LOCAL statement_timeout = 0;
SET LOCAL work_mem = '64MB';

TRUNCATE TABLE
  member_notifications,
  shipment_items,
  shipments,
  exchange_request_items,
  exchange_requests,
  exchange_post_comments,
  exchange_post_items,
  exchange_posts,
  card_instances,
  draw_result_photos,
  draw_results,
  payments,
  orders,
  order_applications,
  member_sessions,
  member_credentials,
  members
RESTART IDENTITY CASCADE;

INSERT INTO members (member_id, name, nickname, phone, approval_status, account_status, role)
VALUES (1, '測試管理員', 'bench-admin', '0900000000', 'Approved', 'Active', 'Admin');

INSERT INTO members (member_id, name, nickname, phone, approval_status, account_status, role)
SELECT
  g.n + 1,
  '測試會員 ' || g.n,
  'bench-' || lpad(g.n::text, 5, '0'),
  '09' || lpad(g.n::text, 8, '0'),
  'Approved',
  'Active',
  'User'
FROM generate_series(1, (SELECT members FROM bench_scale)) AS g(n);

INSERT INTO draw_batches (
  batch_name, series_id, open_at, close_at, exchange_start_at, exchange_end_at,
  status, unit_price, unit_draw_cnt
)
SELECT
  '效能測試批次 ' || g.n,
  (SELECT series_id FROM card_series ORDER BY series_id LIMIT 1),
  timestamptz '2026-01-01 00:00:00+08' + (g.n || ' days')::interval,
  timestamptz '2026-06-01 00:00:00+08',
  timestamptz '2026-02-01 00:00:00+08',
  timestamptz '2026-07-01 00:00:00+08',
  'Closed',
  200,
  10
FROM generate_series(1, 7) AS g(n)
WHERE NOT EXISTS (SELECT 1 FROM draw_batches);

WITH scale AS (
  SELECT members, members * orders_per_member AS order_count FROM bench_scale
),
batches AS (
  SELECT batch_id,
         (row_number() OVER (ORDER BY batch_id) - 1) AS n,
         count(*) OVER () AS cnt
  FROM draw_batches
)
INSERT INTO order_applications (
  member_id, batch_id, submission_key, draw_cnt, unit_price_snapshot,
  status, applied_at, approved_at, reviewed_by_admin_id
)
SELECT
  ((g.n - 1) % scale.members) + 2,
  batches.batch_id,
  gen_random_uuid(),
  1,
  200,
  'Approved',
  timestamptz '2026-03-01 00:00:00+08' + (g.n || ' minutes')::interval,
  timestamptz '2026-03-01 00:00:00+08' + (g.n || ' minutes')::interval,
  1
FROM scale
JOIN generate_series(1, (SELECT order_count FROM scale)) AS g(n) ON true
JOIN batches ON batches.n = ((g.n - 1) % batches.cnt);

INSERT INTO payments (application_id, transfer_last_five, transfer_amount, transfer_at)
SELECT application_id, '12345', 200, applied_at
FROM order_applications;

INSERT INTO orders (
  member_id, batch_id, application_id, draw_cnt, status,
  unit_price_snapshot, created_at, total_price
)
SELECT
  member_id, batch_id, application_id, draw_cnt, 'Completed',
  unit_price_snapshot, applied_at, unit_price_snapshot
FROM order_applications;

INSERT INTO draw_results (
  order_id, drawn_at, published_at, status, card_count, draft_items,
  submission_key, request_hash, created_by_admin_id, created_at
)
SELECT
  o.order_id,
  o.created_at,
  o.created_at,
  'Published',
  scale.cards_per_order,
  NULL,
  gen_random_uuid(),
  md5(o.order_id::text),
  1,
  o.created_at
FROM orders o
CROSS JOIN bench_scale AS scale;

WITH cats AS (
  SELECT catalog_id,
         (row_number() OVER (ORDER BY catalog_id) - 1)::int AS n,
         count(*) OVER ()::int AS cnt
  FROM card_catalog
)
INSERT INTO card_instances (
  catalog_id, result_id, current_owner_id, original_owner_id, exchange_status, acquired_at
)
SELECT
  cats.catalog_id,
  r.result_id,
  o.member_id,
  o.member_id,
  'Available',
  r.published_at
FROM draw_results r
JOIN orders o ON o.order_id = r.order_id
CROSS JOIN bench_scale AS scale
CROSS JOIN LATERAL generate_series(0, scale.cards_per_order - 1) AS slot(n)
JOIN cats ON cats.n = ((r.result_id::bigint * scale.cards_per_order + slot.n) % cats.cnt);

INSERT INTO exchange_posts (member_id, title, description, created_at)
SELECT
  ((g.n - 1) % scale.members) + 2,
  '效能測試貼文 ' || g.n,
  '測試用',
  timestamptz '2026-04-01 00:00:00+08' + (g.n || ' minutes')::interval
FROM bench_scale AS scale
JOIN generate_series(1, (SELECT posts FROM bench_scale)) AS g(n) ON true;

WITH cats AS (
  SELECT catalog_id,
         (row_number() OVER (ORDER BY catalog_id) - 1)::int AS n,
         count(*) OVER ()::int AS cnt
  FROM card_catalog
)
INSERT INTO exchange_post_items (post_id, catalog_id, item_type, quantity)
SELECT p.post_id, cats.catalog_id, kinds.item_type, 1
FROM exchange_posts p
CROSS JOIN (VALUES ('Offer'), ('Want')) AS kinds(item_type)
JOIN cats ON cats.n = (
  (p.post_id + CASE WHEN kinds.item_type = 'Want' THEN 1 ELSE 0 END) % cats.cnt
);

INSERT INTO exchange_requests (
  initiator_id, recipient_id, submission_key, request_hash, status,
  created_at, updated_at, reply_deadline_at
)
SELECT
  ((g.n - 1) % scale.members) + 2,
  (g.n % scale.members) + 2,
  gen_random_uuid(),
  md5(g.n::text),
  'Pending_Recipient',
  timestamptz '2026-05-01 00:00:00+08' + (g.n || ' minutes')::interval,
  timestamptz '2026-05-01 00:00:00+08' + (g.n || ' minutes')::interval,
  timestamptz '2026-06-01 00:00:00+08'
FROM bench_scale AS scale
JOIN generate_series(1, (SELECT requests FROM bench_scale)) AS g(n) ON true;

WITH numbered AS (
  SELECT instance_id,
         (row_number() OVER (ORDER BY instance_id) - 1) AS n,
         count(*) OVER () AS cnt
  FROM card_instances
)
INSERT INTO exchange_request_items (request_id, card_instance_id)
SELECT r.request_id, numbered.instance_id
FROM exchange_requests r
JOIN numbered ON numbered.n = (r.request_id % numbered.cnt);

INSERT INTO shipments (
  member_id, created_at, shipped_at, status, international_shipping_fee, created_by_admin_id
)
SELECT
  ((g.n - 1) % scale.members) + 2,
  timestamptz '2026-05-15 00:00:00+08' + (g.n || ' minutes')::interval,
  timestamptz '2026-05-16 00:00:00+08' + (g.n || ' minutes')::interval,
  'Shipped',
  50,
  1
FROM bench_scale AS scale
JOIN generate_series(1, (SELECT shipments FROM bench_scale)) AS g(n) ON true;

WITH numbered AS (
  SELECT instance_id,
         (row_number() OVER (ORDER BY instance_id) - 1) AS n,
         count(*) OVER () AS cnt
  FROM card_instances
)
INSERT INTO shipment_items (shipment_id, card_instance_id)
SELECT s.shipment_id, numbered.instance_id
FROM shipments s
CROSS JOIN generate_series(0, 1) AS slot(n)
JOIN numbered ON numbered.n = ((s.shipment_id * 2 + slot.n) % numbered.cnt);

INSERT INTO member_notifications (
  member_id, kind, title, body, href, menu_key, dedupe_key, created_at
)
SELECT
  ((g.n - 1) % scale.members) + 2,
  'bench',
  '效能測試通知',
  '測試用通知',
  '/orders',
  'orders',
  'bench:' || g.n,
  timestamptz '2026-06-01 00:00:00+08' + (g.n || ' seconds')::interval
FROM bench_scale AS scale
JOIN generate_series(1, (SELECT members * notices_per_member FROM bench_scale)) AS g(n) ON true;

INSERT INTO member_id_counter (singleton, last_id)
VALUES (TRUE, (SELECT COALESCE(max(member_id), 0) FROM members))
ON CONFLICT (singleton) DO UPDATE
SET last_id = GREATEST(member_id_counter.last_id, EXCLUDED.last_id);

ANALYZE members;
ANALYZE order_applications;
ANALYZE orders;
ANALYZE draw_results;
ANALYZE card_instances;
ANALYZE exchange_posts;
ANALYZE exchange_post_items;
ANALYZE exchange_requests;
ANALYZE shipments;
ANALYZE member_notifications;

COMMIT;

SELECT 'members' AS table_name, count(*) AS rows FROM members
UNION ALL SELECT 'orders', count(*) FROM orders
UNION ALL SELECT 'card_instances', count(*) FROM card_instances
UNION ALL SELECT 'exchange_posts', count(*) FROM exchange_posts
UNION ALL SELECT 'exchange_requests', count(*) FROM exchange_requests
UNION ALL SELECT 'shipments', count(*) FROM shipments
UNION ALL SELECT 'member_notifications', count(*) FROM member_notifications
ORDER BY table_name;
