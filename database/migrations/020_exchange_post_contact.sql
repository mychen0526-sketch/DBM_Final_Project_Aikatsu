-- 貼文上的聯絡方式選擇。既有貼文預設為「請直接發起交換申請」，不公開會員的 contact_url。
ALTER TABLE exchange_posts
  ADD COLUMN IF NOT EXISTS contact_mode VARCHAR(20) NOT NULL DEFAULT 'request'
    CHECK (contact_mode IN ('link', 'comment', 'request')),
  ADD COLUMN IF NOT EXISTS contact_url VARCHAR(500);

ALTER TABLE exchange_posts DROP CONSTRAINT IF EXISTS exchange_posts_contact_check;
ALTER TABLE exchange_posts ADD CONSTRAINT exchange_posts_contact_check CHECK (
  (contact_mode = 'link' AND contact_url IS NOT NULL AND length(btrim(contact_url)) > 0 AND length(contact_url) <= 500)
  OR (contact_mode IN ('comment', 'request') AND contact_url IS NULL)
);

COMMENT ON COLUMN exchange_posts.contact_mode IS 'link 公開聯絡連結；comment 顯示請留言；request 顯示請直接發起交換申請';
COMMENT ON COLUMN exchange_posts.contact_url IS '這則貼文公開的聯絡連結，僅 contact_mode = link 時有值';
