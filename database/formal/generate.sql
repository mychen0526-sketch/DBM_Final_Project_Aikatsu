-- 正式庫示範資料。
-- 會清掉 yuto_aikatsu 的會員、訂單、卡片、交換、出貨、通知。
-- 也會刪掉沒有卡面的系列（例如第 5 彈）和全部舊批次。
-- 只保留已有卡面的第 1 到第 4 彈，並重建批次：
--   第 1、2、4 彈各 2 次，第 3 彈 1 次。
-- 已完成訂單在各彈第 1 次；進行中與未核准申請在第 1、2 彈第 2 次。
-- 第 4 彈第 2 次尚未開始，沒有訂單。
--
-- 確認要替換目前的測試會員時才跑：
--   docker compose exec -T db psql -v ON_ERROR_STOP=1 -v confirm_formal=yes -U yuto -d yuto_aikatsu -f /database/formal/generate.sql
--
-- 規模：191 人、508 筆申請、520 筆匯款、420 筆已完成訂單、50 筆進行中訂單、12,600 張實體卡。
-- 展示帳號：
--   admin / Admin2026!     管理員
--   staff / Staff2026!     店長
--   sakura / Sakura2026!   小櫻，約 60 張卡
--   aoi / Aoi2026!         小葵，約 60 張卡
--   mio / Mio2026!         小澪，約 60 張卡
-- 其餘已核准會員的密碼都是 Member2026!

\set ON_ERROR_STOP on

\if :{?confirm_formal}
\else
\echo 這支腳本會清掉 yuto_aikatsu 的會員與訂單。確認要跑時加上 -v confirm_formal=yes
\quit 1
\endif

-- psql 不會替換 $$ 區塊裡的變數，所以在送進資料庫前先檢查。
SELECT CASE WHEN :'confirm_formal' = 'yes' THEN 'yes' ELSE '' END AS confirm_formal_ok \gset
\if :confirm_formal_ok
\else
\echo 請加上 -v confirm_formal=yes 才會寫入正式庫
\quit 1
\endif

DO $$
BEGIN
  IF current_database() <> 'yuto_aikatsu' THEN
    RAISE EXCEPTION '只能在 yuto_aikatsu 執行，目前是 %', current_database();
  END IF;
  IF (
    SELECT count(*) FROM card_series s
    WHERE s.series_no IN ('1', '2', '3', '4')
      AND EXISTS (SELECT 1 FROM card_catalog c WHERE c.series_id = s.series_id)
  ) <> 4
  OR (SELECT count(DISTINCT series_no) FROM card_series WHERE series_no IN ('1', '2', '3', '4')) <> 4 THEN
    RAISE EXCEPTION '第 1 到第 4 彈都要各有一個系列且有卡面，沒有寫入';
  END IF;
END $$;

DROP TABLE IF EXISTS member_load;
CREATE TEMP TABLE member_load (slot int PRIMARY KEY, member_id int NOT NULL, order_count int NOT NULL);
INSERT INTO member_load
SELECT slot, slot + 2, CASE WHEN slot <= 3 THEN 2 WHEN slot <= 6 THEN 4 ELSE 3 END
FROM generate_series(1, 140) AS slot;

DROP TABLE IF EXISTS batch_quota;
CREATE TEMP TABLE batch_quota (series_no text PRIMARY KEY, remaining int NOT NULL);
INSERT INTO batch_quota VALUES ('4', 140), ('3', 120), ('1', 100), ('2', 60);

DROP TABLE IF EXISTS completed_plan;
CREATE TEMP TABLE completed_plan (
  ord serial PRIMARY KEY,
  member_id int NOT NULL,
  series_no text NOT NULL,
  round_no int NOT NULL DEFAULT 1,
  submission_key uuid NOT NULL DEFAULT gen_random_uuid(),
  applied_at timestamptz
);

DO $$
DECLARE
  rec record;
  chosen text;
BEGIN
  FOR rec IN
    SELECT member_id, seq
    FROM member_load
    JOIN LATERAL generate_series(1, order_count) AS seq ON true
    ORDER BY seq, member_id
  LOOP
    SELECT q.series_no INTO chosen
    FROM batch_quota q
    WHERE q.remaining > 0
    ORDER BY q.remaining DESC, q.series_no
    LIMIT 1;
    IF chosen IS NULL THEN
      RAISE EXCEPTION '批次名額不夠';
    END IF;
    INSERT INTO completed_plan (member_id, series_no) VALUES (rec.member_id, chosen);
    UPDATE batch_quota SET remaining = remaining - 1 WHERE series_no = chosen;
  END LOOP;
  IF (SELECT count(*) FROM completed_plan) <> 420 OR EXISTS (SELECT 1 FROM batch_quota WHERE remaining <> 0) THEN
    RAISE EXCEPTION '已完成訂單沒有剛好分完 420 筆';
  END IF;
END $$;

UPDATE completed_plan SET applied_at =
  CASE series_no
    WHEN '4' THEN timestamptz '2025-11-01 10:00+08'
    WHEN '3' THEN timestamptz '2026-01-15 10:00+08'
    WHEN '1' THEN timestamptz '2026-06-01 10:00+08'
    WHEN '2' THEN timestamptz '2026-04-01 10:00+08'
  END + (ord || ' hours')::interval;

DROP TABLE IF EXISTS progress_plan;
CREATE TEMP TABLE progress_plan (
  ord serial PRIMARY KEY,
  member_id int NOT NULL,
  series_no text NOT NULL,
  round_no int NOT NULL,
  submission_key uuid NOT NULL DEFAULT gen_random_uuid(),
  applied_at timestamptz NOT NULL
);
INSERT INTO progress_plan (member_id, series_no, round_no, applied_at)
SELECT slot + 2,
  CASE WHEN slot <= 25 THEN '1' ELSE '2' END,
  2,
  timestamptz '2026-11-01 12:00+08' + (slot || ' hours')::interval
FROM generate_series(1, 50) AS slot;

DROP TABLE IF EXISTS loose_plan;
CREATE TEMP TABLE loose_plan (
  ord serial PRIMARY KEY,
  member_id int NOT NULL,
  series_no text NOT NULL,
  round_no int NOT NULL,
  status varchar(20) NOT NULL,
  submission_key uuid NOT NULL DEFAULT gen_random_uuid(),
  applied_at timestamptz NOT NULL
);
INSERT INTO loose_plan (member_id, series_no, round_no, status, applied_at)
SELECT 142 + g.n,
  CASE WHEN g.n % 2 = 1 THEN '1' ELSE '2' END,
  2,
  CASE WHEN g.n <= 20 THEN 'Pending' WHEN g.n <= 28 THEN 'Revision_Required' ELSE 'Rejected' END,
  timestamptz '2026-11-12 12:00+08' + (g.n || ' hours')::interval
FROM generate_series(1, 38) AS g(n);

DROP TABLE IF EXISTS batch_plan;
CREATE TEMP TABLE batch_plan (
  series_no text NOT NULL,
  round_no int NOT NULL,
  batch_name text NOT NULL,
  status varchar(20) NOT NULL,
  unit_price int NOT NULL,
  open_at timestamptz NOT NULL,
  close_at timestamptz NOT NULL,
  exchange_start_at timestamptz NOT NULL,
  exchange_end_at timestamptz NOT NULL,
  PRIMARY KEY (series_no, round_no)
);
INSERT INTO batch_plan VALUES
  ('1', 1, 'アンコール 第1彈 第1次', 'Closed', 200,
    timestamptz '2026-06-01 00:00+08', timestamptz '2026-08-31 23:59+08',
    timestamptz '2026-07-01 00:00+08', timestamptz '2026-08-20 23:59+08'),
  ('1', 2, 'アンコール 第1彈 第2次', 'Open', 200,
    timestamptz '2026-11-01 00:00+08', timestamptz '2026-12-31 23:59+08',
    timestamptz '2026-11-15 00:00+08', timestamptz '2026-12-20 23:59+08'),
  ('2', 1, '第2彈 第1次', 'Closed', 280,
    timestamptz '2026-03-01 00:00+08', timestamptz '2026-05-31 23:59+08',
    timestamptz '2026-04-01 00:00+08', timestamptz '2026-05-20 23:59+08'),
  ('2', 2, '第2彈 第2次', 'Open', 280,
    timestamptz '2026-11-01 00:00+08', timestamptz '2026-12-31 23:59+08',
    timestamptz '2026-11-10 00:00+08', timestamptz '2026-12-25 23:59+08'),
  ('3', 1, '第3彈 第1次', 'Closed', 300,
    timestamptz '2026-01-05 00:00+08', timestamptz '2026-02-28 23:59+08',
    timestamptz '2026-02-01 00:00+08', timestamptz '2026-02-20 23:59+08'),
  ('4', 1, '第4彈 第1次', 'Closed', 320,
    timestamptz '2025-10-01 00:00+08', timestamptz '2025-12-15 23:59+08',
    timestamptz '2025-11-01 00:00+08', timestamptz '2025-12-01 23:59+08'),
  ('4', 2, '第4彈 第2次', 'Scheduled', 320,
    timestamptz '2027-01-10 00:00+08', timestamptz '2027-02-28 23:59+08',
    timestamptz '2027-01-20 00:00+08', timestamptz '2027-02-20 23:59+08');

BEGIN;
SET LOCAL statement_timeout = 0;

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

DELETE FROM draw_batches;
DELETE FROM card_series s
WHERE NOT EXISTS (SELECT 1 FROM card_catalog c WHERE c.series_id = s.series_id);

INSERT INTO draw_batches (
  batch_name, series_id, open_at, close_at, exchange_start_at, exchange_end_at,
  status, unit_price, unit_draw_cnt
)
SELECT p.batch_name, s.series_id, p.open_at, p.close_at, p.exchange_start_at, p.exchange_end_at,
  p.status, p.unit_price, 10
FROM batch_plan p
JOIN card_series s ON s.series_no = p.series_no;

INSERT INTO members (member_id, name, nickname, phone, approval_status, account_status, role) VALUES
  (1, '陳管理', '管理員', '0900000001', 'Approved', 'Active', 'Admin'),
  (2, '林店長', '店長', '0900000002', 'Approved', 'Active', 'Admin'),
  (3, '佐藤櫻', '小櫻', '0900000003', 'Approved', 'Active', 'User'),
  (4, '高橋葵', '小葵', '0900000004', 'Approved', 'Active', 'User'),
  (5, '伊藤澪', '小澪', '0900000005', 'Approved', 'Active', 'User');

INSERT INTO members (member_id, name, nickname, phone, approval_status, account_status, role)
SELECT g.n,
  nick.nick,
  nick.nick,
  '09' || lpad(g.n::text, 8, '0'),
  CASE
    WHEN g.n BETWEEN 183 AND 188 THEN 'Pending'
    WHEN g.n >= 189 THEN 'Rejected'
    ELSE 'Approved'
  END,
  'Active',
  'User'
FROM generate_series(6, 191) AS g(n)
JOIN (
  SELECT row_number() OVER () AS n, stem.word || suffix.word AS nick
  FROM unnest(ARRAY[
    '莓', '琴', '陽', '蘭', '咲', '霧', '星', '月', '雪', '楓',
    '凜', '結', '彩', '寧', '杏', '桃', '柚', '茜', '春', '夏',
    '秋', '冬', '抹茶', '奶茶', '布丁', '檸檬', '蜜柑', '葡萄', '可可', '香草'
  ]) AS stem(word)
  CROSS JOIN unnest(ARRAY['', '子', '醬', '咪', '寶', '桑', '呀']) AS suffix(word)
  ORDER BY stem.word, suffix.word
) AS nick ON nick.n = g.n - 5;

INSERT INTO member_credentials (member_id, username, password_hash, registration_rejected) VALUES
  (1, 'admin', 'pbkdf2-sha256$600000$9f90e846da44a3da8f4404c2b0ccc3c4$5257e8071c10549e8ac7a014184a2a5a7865c2b7f65c57f8cf5a68ff2ee30fb8', FALSE),
  (2, 'staff', 'pbkdf2-sha256$600000$5f516ca80ee2b36363d63471f49c8cc3$878ac9cf8c30dd527a64f1b0bb1a1c127c2b42d90a6fd7c92f665724e40bbd3b', FALSE),
  (3, 'sakura', 'pbkdf2-sha256$600000$b7cc64f7061d7b8a85d03ce30b47bbed$06558636b7094e7e82f162adff9b022a215f53e7fa24611229f7ab15aa83a475', FALSE),
  (4, 'aoi', 'pbkdf2-sha256$600000$7dd7951ffc744ad5ca39bd6a3d94b74b$a9a55103366fccdfbbe4c76ebf092f993e37d9e59cf64b18551a1d8e7a7105b5', FALSE),
  (5, 'mio', 'pbkdf2-sha256$600000$4433ec72638377e6ff4b92c47e529292$99f681e66855bdd47a88315461d2594da8ff72ab5c214d471c7b17154a01a9fe', FALSE);

INSERT INTO member_credentials (member_id, username, password_hash, registration_rejected)
SELECT member_id,
  'm' || lpad(member_id::text, 3, '0'),
  'pbkdf2-sha256$600000$5d5996dc04e2ad33c493d021234e502e$eaa54f4fd8577b2ed95e7a524c4629ff323bbe97aa9dfe4da42daa7d37952cb5',
  approval_status = 'Rejected'
FROM members
WHERE member_id >= 6;

INSERT INTO order_applications (
  member_id, batch_id, submission_key, draw_cnt, unit_price_snapshot, status,
  applied_at, approved_at, last_admin_response_at, rejected_at, rejection_reason, reviewed_by_admin_id
)
SELECT p.member_id, b.batch_id, p.submission_key, 30, b.unit_price, 'Approved',
  p.applied_at, p.applied_at + interval '8 hours', p.applied_at + interval '8 hours',
  NULL, NULL, 1
FROM completed_plan p
JOIN card_series s ON s.series_no = p.series_no
JOIN batch_plan bp ON bp.series_no = p.series_no AND bp.round_no = p.round_no
JOIN draw_batches b ON b.series_id = s.series_id AND b.batch_name = bp.batch_name
ORDER BY p.ord;

INSERT INTO order_applications (
  member_id, batch_id, submission_key, draw_cnt, unit_price_snapshot, status,
  applied_at, approved_at, last_admin_response_at, reviewed_by_admin_id
)
SELECT p.member_id, b.batch_id, p.submission_key, 20, b.unit_price, 'Approved',
  p.applied_at, p.applied_at + interval '6 hours', p.applied_at + interval '6 hours', 1
FROM progress_plan p
JOIN card_series s ON s.series_no = p.series_no
JOIN batch_plan bp ON bp.series_no = p.series_no AND bp.round_no = p.round_no
JOIN draw_batches b ON b.series_id = s.series_id AND b.batch_name = bp.batch_name
ORDER BY p.ord;

INSERT INTO order_applications (
  member_id, batch_id, submission_key, draw_cnt, unit_price_snapshot, status,
  applied_at, last_admin_response_at, rejected_at, rejection_reason, reviewed_by_admin_id
)
SELECT p.member_id, b.batch_id, p.submission_key, 10, b.unit_price, p.status,
  p.applied_at,
  CASE WHEN p.status = 'Pending' THEN NULL ELSE p.applied_at + interval '1 day' END,
  CASE WHEN p.status = 'Rejected' THEN p.applied_at + interval '1 day' END,
  CASE WHEN p.status = 'Rejected' THEN '匯款金額和申請抽數不一致' END,
  CASE WHEN p.status = 'Pending' THEN NULL ELSE 1 END
FROM loose_plan p
JOIN card_series s ON s.series_no = p.series_no
JOIN batch_plan bp ON bp.series_no = p.series_no AND bp.round_no = p.round_no
JOIN draw_batches b ON b.series_id = s.series_id AND b.batch_name = bp.batch_name
ORDER BY p.ord;

INSERT INTO payments (application_id, transfer_last_five, transfer_amount, transfer_at)
SELECT application_id,
  lpad(((application_id * 37) % 100000)::text, 5, '0'),
  unit_price_snapshot * (draw_cnt / 10),
  applied_at
FROM order_applications;

INSERT INTO payments (
  application_id, transfer_last_five, transfer_amount, transfer_at, submission_key,
  supersedes_payment_id, revision_reason, revision_requested_by_id, revision_requested_at
)
SELECT application_id, '12098', transfer_amount, transfer_at + interval '2 days', gen_random_uuid(),
  payment_id, '後五碼核對後補正', 1, transfer_at + interval '1 day'
FROM payments
ORDER BY payment_id
LIMIT 12;

UPDATE payments p SET
  revision_reason = '請再補一筆和申請金額相同的匯款',
  revision_requested_by_id = 1,
  revision_requested_at = a.applied_at + interval '1 day'
FROM order_applications a
WHERE a.application_id = p.application_id AND a.status = 'Revision_Required';

INSERT INTO orders (
  member_id, batch_id, application_id, draw_cnt, status, unit_price_snapshot, created_at, total_price
)
SELECT a.member_id, a.batch_id, a.application_id, a.draw_cnt,
  CASE WHEN a.draw_cnt = 30 THEN 'Completed' ELSE 'Pending_Draw' END,
  a.unit_price_snapshot, a.approved_at, a.unit_price_snapshot * (a.draw_cnt / 10)
FROM order_applications a
WHERE a.status = 'Approved';

INSERT INTO draw_results (
  order_id, drawn_at, published_at, status, card_count, draft_items,
  submission_key, request_hash, created_by_admin_id, created_at
)
SELECT order_id, created_at + interval '5 days', created_at + interval '5 days', 'Published', 30, NULL,
  gen_random_uuid(), md5(order_id::text), 1, created_at
FROM orders
WHERE status = 'Completed';

WITH cats AS (
  SELECT catalog_id, series_id,
    (row_number() OVER (PARTITION BY series_id ORDER BY catalog_id) - 1)::int AS n,
    count(*) OVER (PARTITION BY series_id)::int AS cnt
  FROM card_catalog
)
INSERT INTO card_instances (
  catalog_id, result_id, current_owner_id, original_owner_id, exchange_status, acquired_at
)
SELECT cats.catalog_id, r.result_id, o.member_id, o.member_id, 'Available', r.published_at
FROM draw_results r
JOIN orders o ON o.order_id = r.order_id
JOIN draw_batches b ON b.batch_id = o.batch_id
CROSS JOIN LATERAL generate_series(0, 29) AS slot(n)
JOIN cats ON cats.series_id = b.series_id
  AND cats.n = ((r.result_id::bigint * 30 + slot.n) % cats.cnt);

DROP TABLE IF EXISTS member_cards;
CREATE TEMP TABLE member_cards AS
SELECT instance_id, current_owner_id,
  row_number() OVER (PARTITION BY current_owner_id ORDER BY instance_id) AS rn
FROM card_instances;

INSERT INTO shipments (
  member_id, created_at, shipped_at, status, international_shipping_fee, created_by_admin_id
)
SELECT member_id,
  timestamptz '2026-07-01 15:00+08' + (member_id || ' hours')::interval,
  timestamptz '2026-07-04 15:00+08' + (member_id || ' hours')::interval,
  'Shipped', 60, 1
FROM generate_series(3, 82) AS member_id;

INSERT INTO shipment_items (shipment_id, card_instance_id)
SELECT s.shipment_id, c.instance_id
FROM shipments s
JOIN member_cards c ON c.current_owner_id = s.member_id AND c.rn BETWEEN 1 AND 12;

INSERT INTO exchange_posts (member_id, title, description, created_at)
SELECT 2 + g.n,
  (ARRAY[
    '想換星宮莓的上衣', '有重複的裙子可以換', '徵同彈的鞋子', '出清多的配件',
    '找同系列的頭部配件', '想補一套相同的服裝'
  ])[1 + ((g.n - 1) % 6)],
  '抽到重複的，希望換成還沒有的款式。',
  timestamptz '2026-09-01 18:00+08' + (g.n || ' hours')::interval
FROM generate_series(1, 90) AS g(n);

WITH cats AS (
  SELECT catalog_id,
    (row_number() OVER (ORDER BY catalog_id) - 1)::int AS n,
    count(*) OVER ()::int AS cnt
  FROM card_catalog
)
INSERT INTO exchange_post_items (post_id, catalog_id, item_type, quantity)
SELECT p.post_id, cats.catalog_id,
  CASE WHEN slot.n % 2 = 0 THEN 'Offer' ELSE 'Want' END,
  1
FROM exchange_posts p
JOIN LATERAL generate_series(0, CASE WHEN p.post_id <= 10 THEN 3 ELSE 1 END) AS slot(n) ON true
JOIN cats ON cats.n = (p.post_id * 4 + slot.n * 3) % cats.cnt;

INSERT INTO exchange_post_comments (post_id, member_id, body, created_at)
SELECT p.post_id,
  3 + ((p.member_id + g.n) % 140),
  (ARRAY['這張我有重複的', '想換同彈的裙子', '還在嗎', '可以再聊聊', '我有上衣可以換'])[1 + ((p.post_id + g.n) % 5)],
  p.created_at + (g.n || ' hours')::interval
FROM exchange_posts p
JOIN LATERAL generate_series(1, CASE WHEN p.post_id <= 30 THEN 3 WHEN p.post_id <= 60 THEN 2 ELSE 0 END) AS g(n) ON true;

DROP TABLE IF EXISTS request_plan;
CREATE TEMP TABLE request_plan (
  n int PRIMARY KEY,
  initiator_id int NOT NULL,
  recipient_id int NOT NULL,
  status varchar(25) NOT NULL,
  card_count int NOT NULL
);
INSERT INTO request_plan (n, initiator_id, recipient_id, status, card_count) VALUES
  (1, 3, 4, 'Pending_Recipient', 2);
INSERT INTO request_plan (n, initiator_id, recipient_id, status, card_count)
SELECT g.n,
  83 + ((g.n - 2) % 60),
  3 + ((83 + ((g.n - 2) % 60) - 3 + 11) % 180),
  (ARRAY[
    'Pending_Recipient', 'Pending_Recipient', 'Pending_Recipient', 'Pending_Recipient',
    'Pending_Initiator', 'Pending_Initiator', 'Pending_Initiator',
    'Renegotiating', 'Renegotiating',
    'Pending_Admin', 'Rejected', 'Cancelled', 'Expired', 'Approved'
  ])[1 + ((g.n - 2) % 14)],
  CASE WHEN g.n <= 50 THEN 2 ELSE 5 END
FROM generate_series(2, 70) AS g(n);

UPDATE request_plan SET status = slot.status
FROM (
  SELECT n, status FROM (VALUES
    (2, 'Pending_Recipient'), (3, 'Pending_Recipient'), (4, 'Pending_Recipient'), (5, 'Pending_Recipient'),
    (6, 'Pending_Recipient'), (7, 'Pending_Recipient'), (8, 'Pending_Recipient'), (9, 'Pending_Recipient'),
    (10, 'Pending_Recipient'), (11, 'Pending_Recipient'), (12, 'Pending_Recipient'), (13, 'Pending_Recipient'),
    (14, 'Pending_Recipient'), (15, 'Pending_Recipient'), (16, 'Pending_Recipient'), (17, 'Pending_Recipient'),
    (18, 'Pending_Recipient'), (19, 'Pending_Recipient'), (20, 'Pending_Recipient'),
    (21, 'Pending_Initiator'), (22, 'Pending_Initiator'), (23, 'Pending_Initiator'), (24, 'Pending_Initiator'),
    (25, 'Pending_Initiator'), (26, 'Pending_Initiator'), (27, 'Pending_Initiator'), (28, 'Pending_Initiator'),
    (29, 'Pending_Initiator'), (30, 'Pending_Initiator'), (31, 'Pending_Initiator'), (32, 'Pending_Initiator'),
    (33, 'Pending_Initiator'), (34, 'Pending_Initiator'), (35, 'Pending_Initiator'),
    (36, 'Renegotiating'), (37, 'Renegotiating'), (38, 'Renegotiating'), (39, 'Renegotiating'),
    (40, 'Renegotiating'), (41, 'Renegotiating'), (42, 'Renegotiating'), (43, 'Renegotiating'),
    (44, 'Renegotiating'), (45, 'Renegotiating'),
    (46, 'Pending_Admin'), (47, 'Pending_Admin'), (48, 'Pending_Admin'), (49, 'Pending_Admin'),
    (50, 'Pending_Admin'), (51, 'Pending_Admin'), (52, 'Pending_Admin'), (53, 'Pending_Admin'),
    (54, 'Approved'), (55, 'Approved'), (56, 'Approved'), (57, 'Approved'),
    (58, 'Approved'), (59, 'Approved'), (60, 'Approved'),
    (61, 'Rejected'), (62, 'Rejected'), (63, 'Rejected'), (64, 'Rejected'), (65, 'Rejected'),
    (66, 'Cancelled'), (67, 'Cancelled'), (68, 'Cancelled'),
    (69, 'Expired'), (70, 'Expired')
  ) AS v(n, status)
) AS slot
WHERE request_plan.n = slot.n;

DO $$
DECLARE
  rec record;
  picked bigint;
  have int;
BEGIN
  CREATE TEMP TABLE request_cards (request_n int, instance_id bigint PRIMARY KEY);
  FOR rec IN SELECT * FROM request_plan ORDER BY n LOOP
    have := 0;
    FOR picked IN
      SELECT c.instance_id
      FROM member_cards c
      WHERE c.current_owner_id = rec.initiator_id
        AND c.rn > 12
        AND NOT EXISTS (SELECT 1 FROM shipment_items si WHERE si.card_instance_id = c.instance_id)
        AND NOT EXISTS (SELECT 1 FROM request_cards u WHERE u.instance_id = c.instance_id)
      ORDER BY c.rn
      LIMIT rec.card_count
    LOOP
      INSERT INTO request_cards VALUES (rec.n, picked);
      have := have + 1;
    END LOOP;
    IF have <> rec.card_count THEN
      RAISE EXCEPTION '會員 % 的可交換卡片不夠組成申請 %', rec.initiator_id, rec.n;
    END IF;
  END LOOP;
END $$;

INSERT INTO exchange_requests (
  initiator_id, recipient_id, submission_key, request_hash, status, created_at, updated_at,
  reply_deadline_at, approved_at, rejected_at, rejection_reason, reviewed_by_admin_id,
  initiator_message, recipient_message
)
SELECT p.initiator_id, p.recipient_id, gen_random_uuid(), md5('request-' || p.n), p.status,
  timestamptz '2026-10-01 20:00+08' + (p.n || ' hours')::interval,
  timestamptz '2026-10-02 20:00+08' + (p.n || ' hours')::interval,
  CASE
    WHEN p.status IN ('Rejected', 'Cancelled', 'Approved') THEN timestamptz '2026-10-20 20:00+08'
    WHEN p.status = 'Expired' THEN timestamptz '2026-10-05 20:00+08'
    ELSE timestamptz '2026-12-01 20:00+08'
  END,
  CASE WHEN p.status = 'Approved' THEN timestamptz '2026-10-08 20:00+08' + (p.n || ' hours')::interval END,
  CASE WHEN p.status = 'Rejected' THEN timestamptz '2026-10-06 20:00+08' END,
  CASE WHEN p.status = 'Rejected' THEN '這次想換的款式不太符合' END,
  CASE WHEN p.status IN ('Approved', 'Rejected') THEN 1 END,
  '想用重複的卡換一件還沒有的',
  CASE WHEN p.status IN ('Pending_Initiator', 'Renegotiating', 'Approved') THEN '可以，我改出這幾張' ELSE '' END
FROM request_plan p
ORDER BY p.n;

INSERT INTO exchange_request_items (request_id, card_instance_id)
SELECT r.request_id, c.instance_id
FROM request_cards c
JOIN exchange_requests r ON r.request_hash = md5('request-' || c.request_n);

UPDATE card_instances SET exchange_status = 'Locked'
WHERE instance_id IN (
  SELECT i.card_instance_id
  FROM exchange_request_items i
  JOIN exchange_requests r ON r.request_id = i.request_id
  WHERE r.status IN ('Pending_Recipient', 'Pending_Initiator', 'Renegotiating', 'Pending_Admin')
);

UPDATE card_instances ci SET
  current_owner_id = r.recipient_id,
  exchange_status = 'Exchanged',
  acquired_at = r.approved_at
FROM exchange_request_items i
JOIN exchange_requests r ON r.request_id = i.request_id
WHERE ci.instance_id = i.card_instance_id AND r.status = 'Approved';

INSERT INTO member_notifications (
  member_id, kind, title, body, href, menu_key, dedupe_key, read_at, created_at
)
SELECT 1 + ((g.n - 1) % 182),
  (ARRAY['order-approved', 'draw-published', 'shipment-shipped', 'exchange-incoming'])[1 + ((g.n - 1) % 4)],
  (ARRAY['代抽申請已通過', '抽卡結果已發布', '卡片已出貨', '有新的交換申請'])[1 + ((g.n - 1) % 4)],
  (ARRAY['有一批代抽已經成立訂單。', '有新的抽卡結果可以看。', '有一批卡片已經寄出。', '有人向你提出交換。'])[1 + ((g.n - 1) % 4)],
  (ARRAY['/orders', '/orders', '/shipments', '/exchange/requests'])[1 + ((g.n - 1) % 4)],
  (ARRAY['orders', 'orders', 'shipments', 'exchange-requests'])[1 + ((g.n - 1) % 4)],
  'formal:' || g.n,
  timestamptz '2026-11-01 09:00+08' + (g.n || ' minutes')::interval,
  timestamptz '2026-06-01 09:00+08' + (g.n || ' hours')::interval
FROM generate_series(1, 791) AS g(n);

INSERT INTO member_notifications (
  member_id, kind, title, body, href, menu_key, dedupe_key, created_at
)
SELECT member_id, kind, title, body, href, menu_key, 'formal-unread:' || member_id || ':' || n,
  timestamptz '2026-11-20 09:00+08' + (n || ' hours')::interval
FROM (VALUES
  (1, 'registration-pending', '有新的註冊待審', '有會員送出註冊，等待核准。', '/admin/approvals', 'admin-approvals', 1),
  (1, 'registration-pending', '有代抽申請待審', '有新的代抽申請等待核對匯款。', '/admin/approvals', 'admin-approvals', 2),
  (2, 'registration-pending', '有新的註冊待審', '有會員送出註冊，等待核准。', '/admin/approvals', 'admin-approvals', 1),
  (3, 'order-approved', '代抽申請已通過', '有一批代抽已經成立訂單。', '/orders', 'orders', 1),
  (3, 'exchange-incoming', '有新的交換申請', '有人向你提出交換。', '/exchange/requests', 'exchange-requests', 2),
  (4, 'draw-published', '抽卡結果已發布', '有新的抽卡結果可以看。', '/orders', 'orders', 1),
  (4, 'shipment-shipped', '卡片已出貨', '有一批卡片已經寄出。', '/shipments', 'shipments', 2),
  (5, 'order-approved', '代抽申請已通過', '有一批代抽已經成立訂單。', '/orders', 'orders', 1),
  (5, 'exchange-incoming', '有新的交換申請', '有人向你提出交換。', '/exchange/requests', 'exchange-requests', 2)
) AS note(member_id, kind, title, body, href, menu_key, n);

INSERT INTO member_id_counter (singleton, last_id)
VALUES (TRUE, (SELECT max(member_id) FROM members))
ON CONFLICT (singleton) DO UPDATE
SET last_id = GREATEST(member_id_counter.last_id, EXCLUDED.last_id);

ANALYZE members;
ANALYZE order_applications;
ANALYZE payments;
ANALYZE orders;
ANALYZE draw_results;
ANALYZE card_instances;
ANALYZE exchange_posts;
ANALYZE exchange_post_items;
ANALYZE exchange_post_comments;
ANALYZE exchange_requests;
ANALYZE exchange_request_items;
ANALYZE shipments;
ANALYZE shipment_items;
ANALYZE member_notifications;

DO $$
BEGIN
  IF (SELECT count(*) FROM members) <> 191 THEN RAISE EXCEPTION '會員數不對'; END IF;
  IF (SELECT count(*) FROM members WHERE role = 'Admin') <> 2 THEN RAISE EXCEPTION '管理員數不對'; END IF;
  IF (SELECT count(*) FROM members WHERE approval_status = 'Approved' AND role = 'User') <> 180 THEN RAISE EXCEPTION '已核准會員數不對'; END IF;
  IF (SELECT count(*) FROM members WHERE approval_status = 'Pending') <> 6 THEN RAISE EXCEPTION '待審人數不對'; END IF;
  IF (SELECT count(*) FROM members WHERE approval_status = 'Rejected') <> 3 THEN RAISE EXCEPTION '拒絕人數不對'; END IF;
  IF (SELECT count(*) FROM order_applications) <> 508 THEN RAISE EXCEPTION '申請數不對'; END IF;
  IF (SELECT count(*) FROM payments) <> 520 THEN RAISE EXCEPTION '匯款數不對'; END IF;
  IF (SELECT count(*) FROM orders WHERE status = 'Completed') <> 420 THEN RAISE EXCEPTION '完成訂單數不對'; END IF;
  IF (SELECT count(*) FROM orders WHERE status = 'Pending_Draw') <> 50 THEN RAISE EXCEPTION '進行中訂單數不對'; END IF;
  IF (SELECT count(*) FROM draw_results) <> 420 THEN RAISE EXCEPTION '抽卡結果數不對'; END IF;
  IF (SELECT count(*) FROM card_instances) <> 12600 THEN RAISE EXCEPTION '實體卡數不對'; END IF;
  IF (SELECT count(*) FROM card_instances WHERE current_owner_id = 3) <> 60 THEN RAISE EXCEPTION '小櫻的卡片數不對'; END IF;
  IF (SELECT count(*) FROM card_instances WHERE current_owner_id = 4) <> 60 THEN RAISE EXCEPTION '小葵的卡片數不對'; END IF;
  IF (SELECT count(*) FROM card_instances WHERE current_owner_id = 5) <> 60 THEN RAISE EXCEPTION '小澪的卡片數不對'; END IF;
  IF (SELECT count(*) FROM shipments) <> 80 OR (SELECT count(*) FROM shipment_items) <> 960 THEN RAISE EXCEPTION '出貨數不對'; END IF;
  IF (SELECT count(*) FROM exchange_posts) <> 90 OR (SELECT count(*) FROM exchange_post_items) <> 200 THEN RAISE EXCEPTION '貼文數不對'; END IF;
  IF (SELECT count(*) FROM exchange_post_comments) <> 150 THEN RAISE EXCEPTION '留言數不對'; END IF;
  IF (SELECT count(*) FROM exchange_requests) <> 70 OR (SELECT count(*) FROM exchange_request_items) <> 200 THEN RAISE EXCEPTION '交換申請數不對'; END IF;
  IF (SELECT count(*) FROM member_notifications) <> 800 THEN RAISE EXCEPTION '通知數不對'; END IF;
  IF (SELECT count(*) FROM card_series) <> 4 THEN RAISE EXCEPTION '系列數不對'; END IF;
  IF (SELECT count(*) FROM draw_batches) <> 7 THEN RAISE EXCEPTION '批次數不對'; END IF;
  IF (SELECT count(*) FROM draw_batches b JOIN card_series s ON s.series_id = b.series_id WHERE s.series_no = '1') <> 2 THEN RAISE EXCEPTION '第1彈批次數不對'; END IF;
  IF (SELECT count(*) FROM draw_batches b JOIN card_series s ON s.series_id = b.series_id WHERE s.series_no = '2') <> 2 THEN RAISE EXCEPTION '第2彈批次數不對'; END IF;
  IF (SELECT count(*) FROM draw_batches b JOIN card_series s ON s.series_id = b.series_id WHERE s.series_no = '3') <> 1 THEN RAISE EXCEPTION '第3彈批次數不對'; END IF;
  IF (SELECT count(*) FROM draw_batches b JOIN card_series s ON s.series_id = b.series_id WHERE s.series_no = '4') <> 2 THEN RAISE EXCEPTION '第4彈批次數不對'; END IF;
  IF EXISTS (
    SELECT 1 FROM draw_batches b
    JOIN card_series s ON s.series_id = b.series_id
    WHERE NOT EXISTS (SELECT 1 FROM card_catalog c WHERE c.series_id = s.series_id)
  ) THEN RAISE EXCEPTION '有批次用到沒有卡面的系列'; END IF;
END $$;

COMMIT;

SELECT 'members' AS item, count(*)::text AS rows FROM members
UNION ALL SELECT 'approved_users', count(*)::text FROM members WHERE role = 'User' AND approval_status = 'Approved'
UNION ALL SELECT 'applications', count(*)::text FROM order_applications
UNION ALL SELECT 'payments', count(*)::text FROM payments
UNION ALL SELECT 'completed_orders', count(*)::text FROM orders WHERE status = 'Completed'
UNION ALL SELECT 'open_orders', count(*)::text FROM orders WHERE status = 'Pending_Draw'
UNION ALL SELECT 'card_instances', count(*)::text FROM card_instances
UNION ALL SELECT 'sakura_cards', count(*)::text FROM card_instances WHERE current_owner_id = 3
UNION ALL SELECT 'shipments', count(*)::text FROM shipments
UNION ALL SELECT 'exchange_posts', count(*)::text FROM exchange_posts
UNION ALL SELECT 'exchange_requests', count(*)::text FROM exchange_requests
UNION ALL SELECT 'notifications', count(*)::text FROM member_notifications
ORDER BY item;
