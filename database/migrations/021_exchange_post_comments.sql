-- 交換貼文留言。刪除貼文時一併刪除留言，不鎖卡、不建立交換申請。
BEGIN;
CREATE TABLE IF NOT EXISTS exchange_post_comments (
  comment_id BIGSERIAL PRIMARY KEY,
  post_id BIGINT NOT NULL REFERENCES exchange_posts(post_id) ON DELETE CASCADE,
  member_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE CASCADE,
  body VARCHAR(1000) NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS idx_exchange_post_comments_post
  ON exchange_post_comments(post_id, created_at, comment_id);
COMMENT ON TABLE exchange_post_comments IS '交換貼文留言；只供討論，不鎖卡、不移轉所有權';
COMMIT;
