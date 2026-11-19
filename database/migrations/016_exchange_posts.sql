BEGIN;
CREATE TABLE IF NOT EXISTS exchange_posts (
  post_id BIGSERIAL PRIMARY KEY,
  member_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE CASCADE,
  title VARCHAR(200) NOT NULL CHECK (length(btrim(title)) > 0),
  description VARCHAR(1000) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS exchange_post_items (
  post_item_id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES exchange_posts(post_id) ON DELETE CASCADE,
  catalog_id BIGINT NOT NULL REFERENCES card_catalog(catalog_id) ON DELETE RESTRICT,
  item_type VARCHAR(10) NOT NULL CHECK (item_type IN ('Offer', 'Want')),
  quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 999),
  UNIQUE (post_id, item_type, catalog_id)
);
CREATE INDEX IF NOT EXISTS idx_exchange_posts_newest ON exchange_posts(created_at DESC, post_id DESC);
CREATE INDEX IF NOT EXISTS idx_exchange_posts_member ON exchange_posts(member_id, created_at DESC, post_id DESC);
CREATE INDEX IF NOT EXISTS idx_exchange_post_items_catalog ON exchange_post_items(catalog_id, post_id);
COMMENT ON TABLE exchange_posts IS '公開交換意願貼文；不鎖實體卡，不移轉所有權';
COMMIT;
