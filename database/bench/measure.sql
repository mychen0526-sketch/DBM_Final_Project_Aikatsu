-- 單次索引比較。須先跑完 generate.sql；報告用重複量測請執行 npm run db:bench-measure。
-- 前半在現有索引下測量。後半會暫時拿掉五個索引，量完 ROLLBACK，測試庫的索引會留在原位。
-- 這支每個查詢只跑一次。寫報告時同一條連跑 5 次，丢掉第一次，記中位數。
--
-- docker compose exec -T db psql -v ON_ERROR_STOP=1 -U yuto -d yuto_aikatsu_bench -f /database/bench/measure.sql

\set ON_ERROR_STOP on
\pset pager off

DO $$
BEGIN
  IF current_database() <> 'yuto_aikatsu_bench' THEN
    RAISE EXCEPTION '這個腳本只能在 yuto_aikatsu_bench 執行，目前是 %', current_database();
  END IF;
  IF (SELECT count(*) FROM card_instances) < 2 THEN
    RAISE EXCEPTION '測試庫還沒有足夠的卡片。請先執行 generate.sql。';
  END IF;
END $$;

SELECT '有索引' AS round;

SELECT member_id AS bench_member
FROM members
WHERE role = 'User'
ORDER BY member_id
OFFSET (SELECT GREATEST(count(*) / 2 - 1, 0) FROM members WHERE role = 'User')
LIMIT 1
\gset

SELECT catalog_id AS bench_catalog
FROM card_catalog
ORDER BY catalog_id
OFFSET (SELECT count(*) / 2 FROM card_catalog)
LIMIT 1
\gset

\echo '我的訂單 idx_orders_member'
EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, batch_id, status, created_at
FROM orders
WHERE member_id = :bench_member
ORDER BY created_at DESC, order_id DESC
LIMIT 50;

\echo '我的卡片 idx_card_instances_current_owner'
EXPLAIN (ANALYZE, BUFFERS)
SELECT instance_id, catalog_id, acquired_at
FROM card_instances
WHERE current_owner_id = :bench_member
ORDER BY acquired_at DESC, instance_id DESC
LIMIT 50;

\echo '交換廣場最新 idx_exchange_posts_newest'
EXPLAIN (ANALYZE, BUFFERS)
SELECT post_id, member_id, created_at
FROM exchange_posts
ORDER BY created_at DESC, post_id DESC
LIMIT 20;

\echo '用卡面找貼文 idx_exchange_post_items_catalog'
EXPLAIN (ANALYZE, BUFFERS)
SELECT post_id, item_type
FROM exchange_post_items
WHERE catalog_id = :bench_catalog;

\echo '通知列表 member_notifications_member_created'
EXPLAIN (ANALYZE, BUFFERS)
SELECT notification_id, title, created_at
FROM member_notifications
WHERE member_id = :bench_member
ORDER BY created_at DESC, notification_id DESC
LIMIT 40;

\echo '低選擇性對照：幾乎全部卡片都是 Available，不應靠索引'
EXPLAIN (ANALYZE, BUFFERS)
SELECT instance_id
FROM card_instances
WHERE exchange_status = 'Available';

BEGIN;

DROP INDEX IF EXISTS idx_orders_member;
DROP INDEX IF EXISTS idx_card_instances_current_owner;
DROP INDEX IF EXISTS idx_exchange_posts_newest;
DROP INDEX IF EXISTS idx_exchange_post_items_catalog;
DROP INDEX IF EXISTS member_notifications_member_created;

SELECT '拿掉索引' AS round;

\echo '我的訂單 無 idx_orders_member'
EXPLAIN (ANALYZE, BUFFERS)
SELECT order_id, batch_id, status, created_at
FROM orders
WHERE member_id = :bench_member
ORDER BY created_at DESC, order_id DESC
LIMIT 50;

\echo '我的卡片 無 idx_card_instances_current_owner'
EXPLAIN (ANALYZE, BUFFERS)
SELECT instance_id, catalog_id, acquired_at
FROM card_instances
WHERE current_owner_id = :bench_member
ORDER BY acquired_at DESC, instance_id DESC
LIMIT 50;

\echo '交換廣場最新 無 idx_exchange_posts_newest'
EXPLAIN (ANALYZE, BUFFERS)
SELECT post_id, member_id, created_at
FROM exchange_posts
ORDER BY created_at DESC, post_id DESC
LIMIT 20;

\echo '用卡面找貼文 無 idx_exchange_post_items_catalog'
EXPLAIN (ANALYZE, BUFFERS)
SELECT post_id, item_type
FROM exchange_post_items
WHERE catalog_id = :bench_catalog;

\echo '通知列表 無 member_notifications_member_created'
EXPLAIN (ANALYZE, BUFFERS)
SELECT notification_id, title, created_at
FROM member_notifications
WHERE member_id = :bench_member
ORDER BY created_at DESC, notification_id DESC
LIMIT 40;

ROLLBACK;
