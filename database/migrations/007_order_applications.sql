-- 申請與付款回報一起寫入；尚未核准時不建立正式訂單。
BEGIN;

CREATE TABLE IF NOT EXISTS order_applications (
  application_id BIGSERIAL PRIMARY KEY,
  member_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT,
  batch_id BIGINT NOT NULL REFERENCES draw_batches(batch_id) ON DELETE RESTRICT,
  submission_key UUID NOT NULL,
  draw_cnt INTEGER NOT NULL CHECK (draw_cnt > 0),
  unit_price_snapshot INTEGER NOT NULL CHECK (unit_price_snapshot >= 0),
  status VARCHAR(20) NOT NULL DEFAULT 'Pending'
    CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Revision_Required')),
  applied_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  approved_at TIMESTAMPTZ,
  last_admin_response_at TIMESTAMPTZ,
  rejected_at TIMESTAMPTZ,
  rejection_reason VARCHAR(500),
  reviewed_by_admin_id BIGINT REFERENCES members(member_id) ON DELETE SET NULL,
  UNIQUE (member_id, submission_key)
);

CREATE TABLE IF NOT EXISTS payments (
  payment_id BIGSERIAL PRIMARY KEY,
  application_id BIGINT NOT NULL REFERENCES order_applications(application_id) ON DELETE RESTRICT,
  transfer_last_five VARCHAR(5) NOT NULL CHECK (transfer_last_five ~ '^[0-9]{5}$'),
  transfer_amount INTEGER NOT NULL CHECK (transfer_amount >= 0),
  transfer_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_order_applications_member
  ON order_applications(member_id, applied_at DESC, application_id DESC);
CREATE INDEX IF NOT EXISTS idx_order_applications_batch ON order_applications(batch_id);
CREATE INDEX IF NOT EXISTS idx_payments_application ON payments(application_id, payment_id DESC);

COMMENT ON TABLE order_applications IS '會員代抽申請；保存申請抽數與當時單價。有申請後不得改批次單位抽數';
COMMENT ON COLUMN order_applications.submission_key IS '同一會員同一送出識別碼只能建立一次申請';
COMMENT ON TABLE payments IS '匯款回報，不代表已確認收款；零元批次允許零元回報';

COMMIT;
