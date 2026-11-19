BEGIN;

CREATE TABLE IF NOT EXISTS draw_results (
  result_id BIGSERIAL PRIMARY KEY,
  order_id BIGINT NOT NULL REFERENCES orders(order_id) ON DELETE RESTRICT,
  drawn_at TIMESTAMPTZ NOT NULL,
  published_at TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Published')),
  card_count INTEGER NOT NULL CHECK (card_count BETWEEN 1 AND 1000),
  draft_items JSONB,
  submission_key UUID NOT NULL,
  request_hash VARCHAR(64) NOT NULL,
  created_by_admin_id BIGINT REFERENCES members(member_id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (created_by_admin_id, submission_key),
  CHECK ((status = 'Draft' AND published_at IS NULL AND jsonb_typeof(draft_items) = 'array'
      AND jsonb_array_length(draft_items) > 0 AND draft_items IS NOT NULL)
    OR (status = 'Published' AND published_at IS NOT NULL AND draft_items IS NULL))
);

CREATE TABLE IF NOT EXISTS card_instances (
  instance_id BIGSERIAL PRIMARY KEY,
  catalog_id BIGINT NOT NULL REFERENCES card_catalog(catalog_id) ON DELETE RESTRICT,
  result_id BIGINT NOT NULL REFERENCES draw_results(result_id) ON DELETE CASCADE,
  current_owner_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT,
  original_owner_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE RESTRICT,
  exchange_status VARCHAR(20) NOT NULL DEFAULT 'Available'
    CHECK (exchange_status IN ('Available', 'Locked', 'Exchanged')),
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE IF NOT EXISTS draw_result_photos (
  photo_id BIGSERIAL PRIMARY KEY,
  result_id BIGINT NOT NULL REFERENCES draw_results(result_id) ON DELETE CASCADE,
  photo_url VARCHAR(500) NOT NULL,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS idx_draw_results_order ON draw_results(order_id, result_id);
CREATE INDEX IF NOT EXISTS idx_card_instances_result_catalog ON card_instances(result_id, catalog_id);
CREATE INDEX IF NOT EXISTS idx_card_instances_current_owner ON card_instances(current_owner_id, acquired_at DESC, instance_id DESC);
CREATE INDEX IF NOT EXISTS idx_card_instances_original_owner ON card_instances(original_owner_id);
CREATE INDEX IF NOT EXISTS idx_draw_result_photos_result ON draw_result_photos(result_id);

COMMENT ON COLUMN draw_results.draft_items IS '僅草稿暫存卡面及數量；發布後清空，正式明細由 CARD_INSTANCES 統計，不建 DRAW_RESULT_ITEMS';
COMMENT ON TABLE card_instances IS '發布抽卡結果後建立的實體卡；原始持有者不因後續交換而改變';

COMMIT;
