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

-- Earlier shipping databases allocated card IDs while a result was still a draft.
-- Keep those IDs and reconstruct the draft quantities from the existing cards.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_attribute
    WHERE attrelid = 'draw_results'::regclass AND attname = 'card_count' AND NOT attisdropped
  ) THEN
    ALTER TABLE draw_results
      ADD COLUMN card_count INTEGER,
      ADD COLUMN draft_items JSONB,
      ADD COLUMN submission_key UUID,
      ADD COLUMN request_hash VARCHAR(64),
      ADD COLUMN created_by_admin_id BIGINT REFERENCES members(member_id) ON DELETE SET NULL,
      ADD COLUMN created_at TIMESTAMPTZ;

    WITH quantities AS (
      SELECT result_id, catalog_id, count(*)::int AS quantity
      FROM card_instances GROUP BY result_id, catalog_id
    ), totals AS (
      SELECT result_id, sum(quantity)::int AS card_count,
        jsonb_agg(jsonb_build_object('catalog_id', catalog_id::text, 'quantity', quantity)
          ORDER BY catalog_id) AS items
      FROM quantities GROUP BY result_id
    )
    UPDATE draw_results r SET card_count = t.card_count,
      draft_items = CASE WHEN r.status = 'Draft' THEN t.items END,
      submission_key = gen_random_uuid(), request_hash = 'legacy',
      created_at = r.drawn_at
    FROM totals t WHERE t.result_id = r.result_id;

    ALTER TABLE draw_results
      ALTER COLUMN card_count SET NOT NULL,
      ALTER COLUMN submission_key SET NOT NULL,
      ALTER COLUMN request_hash SET NOT NULL,
      ALTER COLUMN created_at SET NOT NULL,
      ALTER COLUMN created_at SET DEFAULT clock_timestamp(),
      ALTER COLUMN drawn_at DROP DEFAULT,
      ALTER COLUMN status SET DEFAULT 'Draft',
      ADD UNIQUE (created_by_admin_id, submission_key),
      ADD CHECK (card_count > 0 AND (card_count <= 1000 OR request_hash = 'legacy')),
      ADD CHECK ((status = 'Draft' AND published_at IS NULL AND jsonb_typeof(draft_items) = 'array'
          AND jsonb_array_length(draft_items) > 0 AND draft_items IS NOT NULL)
        OR (status = 'Published' AND published_at IS NOT NULL AND draft_items IS NULL));

    ALTER TABLE card_instances
      DROP CONSTRAINT card_instances_result_id_fkey,
      ADD FOREIGN KEY (result_id) REFERENCES draw_results(result_id) ON DELETE CASCADE,
      ALTER COLUMN acquired_at SET DEFAULT clock_timestamp();

    WITH progress AS (
      SELECT order_id, sum(card_count) FILTER (WHERE status = 'Published') AS published
      FROM draw_results GROUP BY order_id
    )
    UPDATE orders o SET status = CASE
      WHEN COALESCE(p.published, 0) = 0 THEN 'Pending_Draw'
      WHEN p.published >= o.draw_cnt THEN 'Completed'
      ELSE 'Drawing'
    END
    FROM progress p WHERE p.order_id = o.order_id;
  END IF;
END $$;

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
