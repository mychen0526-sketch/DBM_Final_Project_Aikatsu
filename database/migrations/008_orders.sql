BEGIN;

CREATE TABLE IF NOT EXISTS orders (
  order_id BIGSERIAL PRIMARY KEY,
  member_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT,
  batch_id BIGINT NOT NULL REFERENCES draw_batches(batch_id) ON DELETE RESTRICT,
  application_id BIGINT UNIQUE REFERENCES order_applications(application_id) ON DELETE RESTRICT,
  draw_cnt INTEGER NOT NULL CHECK (draw_cnt > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'Pending_Draw'
    CHECK (status IN ('Pending_Draw', 'Drawing', 'Completed')),
  unit_price_snapshot INTEGER NOT NULL CHECK (unit_price_snapshot >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  total_price INTEGER NOT NULL CHECK (total_price >= 0)
);

-- Earlier shipping databases already have orders without a source application.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS application_id
  BIGINT UNIQUE REFERENCES order_applications(application_id) ON DELETE RESTRICT;
ALTER TABLE orders ALTER COLUMN created_at SET DEFAULT clock_timestamp();

CREATE INDEX IF NOT EXISTS idx_orders_member ON orders(member_id, created_at DESC, order_id DESC);
CREATE INDEX IF NOT EXISTS idx_orders_batch ON orders(batch_id);
COMMENT ON TABLE orders IS '正式代抽訂單；核准申請時建立，保留申請當時單價，來源申請只能建單一次';

COMMIT;
