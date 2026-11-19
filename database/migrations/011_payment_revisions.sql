BEGIN;

ALTER TABLE payments ADD COLUMN IF NOT EXISTS submission_key UUID;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS supersedes_payment_id BIGINT REFERENCES payments(payment_id) ON DELETE RESTRICT;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS revision_reason VARCHAR(500);
ALTER TABLE payments ADD COLUMN IF NOT EXISTS revision_requested_by_id BIGINT REFERENCES members(member_id) ON DELETE SET NULL;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS revision_requested_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_submission ON payments(application_id, submission_key) WHERE submission_key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_supersedes ON payments(supersedes_payment_id) WHERE supersedes_payment_id IS NOT NULL;

COMMENT ON COLUMN payments.submission_key IS '會員補正送出識別碼，重試不得重複建立回報';
COMMENT ON COLUMN payments.supersedes_payment_id IS '此次補正取代的回報；舊回報與當時的補正原因保留';

COMMIT;
