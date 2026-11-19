BEGIN;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS manual_submission_key UUID;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS created_by_admin_id BIGINT REFERENCES members(member_id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_manual_submission
  ON orders(created_by_admin_id, manual_submission_key) WHERE manual_submission_key IS NOT NULL;
COMMENT ON COLUMN orders.manual_submission_key IS '管理員手動建單識別碼；同一管理員同一份送出資料重試不重複建立';
COMMENT ON COLUMN orders.created_by_admin_id IS '手動建立訂單的管理員；會員申請訂單的審核者記錄於 order_applications';
COMMIT;
