-- 期末報告第 1–9 題的 PostgreSQL 查詢。$1、$2 等代表各敘述的參數位置。
-- 第 1–5 題以 PREPARE 登錄交易所需的 SQL。每題的步驟由應用程式在個別交易中依序執行。
-- 應用程式負責權限與輸入檢核、錯誤回應及通知。檢核失敗時回滾該筆交易。
-- 使用 psql 載入本檔時，第 1–5 題只登錄敘述。第 6–9 題和附錄會執行唯讀查詢。

-- 1. 會員提交代抽申請與匯款回報
-- order_submission_lock 與 existing_application：會員 ID、送出識別碼。
-- 已提交時由 API 比對原始批次、抽數與第一筆匯款，相同就回傳原申請。
PREPARE order_submission_lock(bigint, uuid) AS
SELECT pg_advisory_xact_lock(hashtextextended($1::text || ':' || $2::text, 0));

PREPARE existing_application(bigint, uuid) AS
SELECT a.application_id, a.batch_id, a.draw_cnt, b.unit_draw_cnt,
       p.transfer_last_five, p.transfer_amount, p.transfer_at
FROM order_applications a
JOIN draw_batches b USING (batch_id)
JOIN LATERAL (
  SELECT * FROM payments p WHERE p.application_id = a.application_id
  ORDER BY payment_id LIMIT 1
) p ON true
WHERE a.member_id = $1 AND a.submission_key = $2;

-- 查批次並鎖住價格與抽數，再取資料庫當前時間檢查開放期間及取消狀態。
PREPARE application_batch(bigint) AS
SELECT unit_draw_cnt, unit_price, open_at, close_at, status
FROM draw_batches WHERE batch_id = $1 FOR SHARE;
PREPARE application_clock AS SELECT clock_timestamp();

-- 會員、批次、送出識別碼、購買單位數、每單位抽數、每單位價格、匯款末五碼、金額、時間。
PREPARE save_application(bigint, bigint, uuid, int, int, int, text, int, timestamptz) AS
WITH application AS (
  INSERT INTO order_applications (member_id, batch_id, submission_key, draw_cnt, unit_price_snapshot)
  VALUES ($1, $2, $3, $4 * $5, $6)
  RETURNING application_id
)
INSERT INTO payments (application_id, transfer_last_five, transfer_amount, transfer_at)
SELECT application_id, $7, $8, $9 FROM application
RETURNING application_id, payment_id;
-- 結果：新增一筆待審申請並寫入匯款回報。兩筆資料一起成功或回滾。

-- 2. 管理員核准匯款回報並成立正式訂單
-- 鎖定申請，確定為 Pending，並確認最新 payment_id 與畫面一致。
PREPARE review_application(bigint) AS
SELECT * FROM order_applications WHERE application_id = $1 FOR UPDATE;
PREPARE latest_payment(bigint) AS
SELECT * FROM payments WHERE application_id = $1 ORDER BY payment_id DESC LIMIT 1 FOR SHARE;

-- 鎖定並檢查批次未取消、會員已核准且帳號正常，再計算總額。
PREPARE review_batch(bigint) AS
SELECT unit_draw_cnt, status FROM draw_batches WHERE batch_id = $1 FOR SHARE;
PREPARE review_member(bigint) AS
SELECT approval_status, account_status FROM members WHERE member_id = $1 FOR SHARE;

-- 申請 ID、管理員 ID、已驗證總額（抽數 ÷ 每單位抽數 × 申請時單價）。
PREPARE approve_application(bigint, bigint, int) AS
WITH created AS (
  INSERT INTO orders (member_id, batch_id, application_id, draw_cnt, unit_price_snapshot, total_price)
  SELECT member_id, batch_id, application_id, draw_cnt, unit_price_snapshot, $3
  FROM order_applications WHERE application_id = $1 AND status = 'Pending'
  RETURNING order_id, application_id
)
UPDATE order_applications a
SET status = 'Approved', approved_at = clock_timestamp(), last_admin_response_at = clock_timestamp(),
    reviewed_by_admin_id = $2, rejection_reason = NULL
FROM created WHERE a.application_id = created.application_id
RETURNING created.order_id;
-- 結果：訂單成立，申請轉為已核准，保存審核者與時間。

-- 3. 管理員發布抽卡結果
-- 先查抽卡結果所屬訂單，再依序鎖定訂單、結果。已發布就回傳原結果。
PREPARE draw_order_id(bigint) AS SELECT order_id FROM draw_results WHERE result_id = $1;
PREPARE lock_draw_order(bigint) AS SELECT * FROM orders WHERE order_id = $1 FOR UPDATE;
PREPARE lock_draw_result(bigint) AS SELECT * FROM draw_results WHERE result_id = $1 FOR UPDATE;
PREPARE draw_batch_series(bigint) AS SELECT series_id FROM draw_batches WHERE batch_id = $1 FOR SHARE;
PREPARE lock_draw_catalog(bigint[]) AS
SELECT catalog_id, series_id FROM card_catalog WHERE catalog_id = ANY($1) FOR SHARE;
PREPARE published_card_count(bigint) AS
SELECT count(*) FROM card_instances i JOIN draw_results r USING (result_id)
WHERE r.order_id = $1 AND r.status = 'Published';

-- API 驗證草稿雜湊、卡面所屬系列、張數及訂單剩餘可發布抽數。
-- 結果 ID、訂單會員 ID、已驗證的 JSON 卡面清單 [{"catalog_id": 1, "quantity": 2}]。
-- 遷移前的舊草稿（request_hash = 'legacy'）已有實體卡，跳過這一條 INSERT。
PREPARE create_draw_cards(bigint, bigint, jsonb) AS
INSERT INTO card_instances (catalog_id, result_id, current_owner_id, original_owner_id)
SELECT item.catalog_id, $1, $2, $2
FROM jsonb_to_recordset($3) AS item(catalog_id bigint, quantity int)
CROSS JOIN LATERAL generate_series(1, item.quantity);

PREPARE publish_draw_result(bigint) AS
UPDATE draw_results SET status = 'Published', published_at = clock_timestamp(), draft_items = NULL
WHERE result_id = $1;

-- 訂單 ID、原先已發布的張數加上本次發布張數。
PREPARE update_draw_progress(bigint, int) AS
UPDATE orders SET status = CASE WHEN draw_cnt = $2 THEN 'Completed' ELSE 'Drawing' END
WHERE order_id = $1;
-- 結果：每張卡成為訂單會員的實體卡。達到訂單抽數時，訂單轉為已完成。

-- 4. 會員發起交換申請
-- 重用 order_submission_lock 的同一種鎖。API 驗證雙方身分、重送雜湊及來源貼文（若有）。
PREPARE existing_exchange(bigint, uuid) AS
SELECT request_id, request_hash FROM exchange_requests WHERE initiator_id = $1 AND submission_key = $2;
PREPARE lock_exchange_members(bigint[]) AS
SELECT member_id FROM members WHERE member_id = ANY($1) AND role = 'User'
  AND approval_status = 'Approved' AND account_status = 'Active'
ORDER BY member_id FOR SHARE;

-- 有來源貼文時，傳入貼文 ID 和收件人 ID，查出並保存當時標題。
PREPARE lock_exchange_post(bigint, bigint) AS
SELECT title FROM exchange_posts WHERE post_id = $1 AND member_id = $2 FOR SHARE;

-- 卡片 ID 陣列。鎖住所有卡，檢查卡片已發布、屬於發起人且為本人原始抽得、
-- 卡片為 Available、批次未取消且交換期間開放。再用 active_shipments_for_cards 檢查無有效出貨單。
PREPARE lock_exchange_cards(bigint[]) AS
SELECT ci.instance_id, ci.current_owner_id, ci.original_owner_id, ci.exchange_status,
       r.status AS result_status, b.status AS batch_status,
       b.exchange_start_at <= clock_timestamp() AND b.exchange_end_at > clock_timestamp() AS window_open
FROM card_instances ci JOIN draw_results r USING (result_id)
JOIN orders o USING (order_id) JOIN draw_batches b USING (batch_id)
WHERE ci.instance_id = ANY($1) ORDER BY ci.instance_id FOR UPDATE OF ci FOR SHARE OF b;
PREPARE active_shipments_for_cards(bigint[]) AS
SELECT si.card_instance_id FROM shipment_items si JOIN shipments s USING (shipment_id)
WHERE si.card_instance_id = ANY($1) AND s.status <> 'Cancelled';

-- 發起人、收件人、送出識別碼、請求雜湊、來源貼文 ID 與標題、留言、已驗證的卡片 ID 陣列。
PREPARE create_exchange(bigint, bigint, uuid, text, bigint, text, text, bigint[]) AS
WITH request AS (
  INSERT INTO exchange_requests (initiator_id, recipient_id, submission_key, request_hash,
    source_post_id, source_post_title, reply_deadline_at, initiator_message)
  VALUES ($1, $2, $3, $4, $5, $6,
    clock_timestamp() + make_interval(hours => COALESCE((SELECT reply_hours FROM site_settings WHERE singleton), 48)), $7)
  RETURNING request_id
), items AS (
  INSERT INTO exchange_request_items (request_id, card_instance_id)
  SELECT request_id, card_id FROM request CROSS JOIN unnest($8) AS cards(card_id)
  RETURNING request_id
)
UPDATE card_instances SET exchange_status = 'Locked'
WHERE instance_id = ANY($8)
RETURNING instance_id, (SELECT request_id FROM request) AS request_id;
-- 結果：申請進入待對方回覆，所選卡片被鎖定，核准後才會移轉所有權。

-- 5. 管理員建立出貨單並自動計費
-- 會員 ID。確認收件人是已核准且帳號正常的會員。
PREPARE lock_shipping_member(bigint) AS
SELECT member_id FROM members WHERE member_id = $1 AND role = 'User'
  AND approval_status = 'Approved' AND account_status = 'Active' FOR SHARE;

-- 會員、卡片 ID 陣列。不接受空清單、重複卡或無法取得鎖定列的卡。
-- 卡必須已發布、屬於收件人且可出貨。鎖卡後用 active_shipments_for_cards 檢查未被其他單占用。
PREPARE lock_shipping_cards(bigint, bigint[]) AS
SELECT ci.instance_id
FROM card_instances ci JOIN draw_results r USING (result_id)
WHERE ci.current_owner_id = $1 AND ci.instance_id = ANY($2)
  AND r.status = 'Published' AND ci.exchange_status IN ('Available', 'Exchanged')
ORDER BY ci.instance_id FOR UPDATE OF ci;
PREPARE lock_shipping_rate AS SELECT fee_per_card FROM shipping_settings WHERE singleton FOR SHARE;

-- 會員、管理員、畫面預覽費率、已驗證的卡片 ID 陣列。若費率已變，回傳空結果，請使用者重新確認。
PREPARE create_shipment(bigint, bigint, int, bigint[]) AS
WITH shipment AS (
  INSERT INTO shipments (member_id, international_shipping_fee, created_by_admin_id, status)
  SELECT $1, (fee_per_card::bigint * cardinality($4))::int, $2, 'Pending'
  FROM shipping_settings WHERE singleton AND fee_per_card = $3
    AND cardinality($4) > 0 AND fee_per_card::bigint * cardinality($4) <= 2147483647
  RETURNING shipment_id
)
INSERT INTO shipment_items (shipment_id, card_instance_id)
SELECT shipment_id, card_id FROM shipment CROSS JOIN unnest($4) AS cards(card_id)
RETURNING shipment_id;
-- 結果：建立待出貨單與明細，運費使用系統每張費率乘上張數。

-- 以下分析只讀取現有資料。
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;

-- 6. 各批次的申請轉單率
-- 分母是該批次的所有申請，分子是由申請成立的訂單，排除無申請來源的手動單。
SELECT b.batch_id, b.batch_name, count(a.application_id) AS applications,
       count(o.order_id) AS converted,
       round(100.0 * count(o.order_id) / NULLIF(count(a.application_id), 0), 1) AS conversion_pct
FROM draw_batches b LEFT JOIN order_applications a USING (batch_id)
LEFT JOIN orders o USING (application_id)
GROUP BY b.batch_id ORDER BY applications DESC, b.batch_id;

-- 7. 各批次尚未發布的訂單與抽數
-- 草稿不計入已發布。依尚未發布的抽數排序，協助安排抽卡、登錄及發布作業。
WITH progress AS (
  SELECT o.order_id, o.batch_id, o.draw_cnt,
         coalesce(sum(r.card_count) FILTER (WHERE r.status = 'Published'), 0) AS published
  FROM orders o LEFT JOIN draw_results r USING (order_id) GROUP BY o.order_id
)
SELECT b.batch_id, b.batch_name,
       count(p.order_id) FILTER (WHERE p.draw_cnt > p.published) AS incomplete_orders,
       coalesce(sum(greatest(p.draw_cnt - p.published, 0)), 0) AS draws_remaining
FROM draw_batches b LEFT JOIN progress p USING (batch_id)
GROUP BY b.batch_id ORDER BY draws_remaining DESC, b.batch_id;

-- 8. 交換申請積壓與核准率分析，依申請建立月份及台北時區分組
-- 分列待回覆、待確認、協商中、待審核與逾期的申請量。
-- 核准率為已核准筆數除以已核准、已拒絕、已取消及已逾期的合計筆數。
SELECT date_trunc('month', created_at AT TIME ZONE 'Asia/Taipei')::date AS cohort,
       count(*) AS requests,
       count(*) FILTER (WHERE status = 'Pending_Recipient') AS recipient_pending,
       count(*) FILTER (WHERE status = 'Pending_Initiator') AS initiator_pending,
       count(*) FILTER (WHERE status = 'Renegotiating') AS renegotiating,
       count(*) FILTER (WHERE status = 'Pending_Admin') AS admin_pending,
       count(*) FILTER (WHERE status = 'Expired') AS expired,
       round(100.0 * count(*) FILTER (WHERE status = 'Approved') /
         NULLIF(count(*) FILTER (WHERE status IN ('Approved', 'Rejected', 'Cancelled', 'Expired')), 0), 1)
         AS terminal_approval_pct
FROM exchange_requests GROUP BY 1 ORDER BY 1;

-- 9. 出貨處理速度與積壓，依出貨單建立月份及台北時區分組
-- 以出貨時間減去建單時間計算耗時，單位為小時。
-- P90 只計入已出貨且有出貨時間的訂單。待出貨和已取消的筆數另列。
SELECT date_trunc('month', created_at AT TIME ZONE 'Asia/Taipei')::date AS cohort,
       count(*) FILTER (WHERE status = 'Pending') AS pending,
       count(*) FILTER (WHERE status = 'Cancelled') AS cancelled,
       count(*) FILTER (WHERE status = 'Shipped' AND shipped_at IS NOT NULL) AS shipped_with_time,
       round((percentile_cont(0.9) WITHIN GROUP (ORDER BY extract(epoch FROM (shipped_at - created_at)) / 3600)
         FILTER (WHERE status = 'Shipped' AND shipped_at IS NOT NULL))::numeric, 1) AS p90_ship_hours
FROM shipments GROUP BY 1 ORDER BY 1;

-- 附錄。統計 public 各表的實際筆數（含 0 筆）。\gexec 是 psql 指令。
SELECT string_agg(format('SELECT %L AS table_name, count(*) AS row_count FROM %I.%I',
         tablename, schemaname, tablename), ' UNION ALL ' ORDER BY tablename) || ' ORDER BY table_name'
FROM pg_tables WHERE schemaname = 'public' \gexec

COMMIT;
