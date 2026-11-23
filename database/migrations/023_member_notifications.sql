-- 站內通知。menu_key 為空代表只出現在通知區，不點亮選單紅點。
CREATE TABLE IF NOT EXISTS member_notifications (
  notification_id BIGSERIAL PRIMARY KEY,
  member_id BIGINT NOT NULL REFERENCES members (member_id),
  kind VARCHAR(40) NOT NULL,
  title VARCHAR(120) NOT NULL,
  body VARCHAR(500) NOT NULL,
  href VARCHAR(200) NOT NULL,
  menu_key VARCHAR(40)
    CHECK (menu_key IS NULL OR menu_key IN (
      'order', 'orders', 'exchange', 'exchange-requests', 'shipments', 'admin-approvals'
    )),
  dedupe_key VARCHAR(160),
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE UNIQUE INDEX IF NOT EXISTS member_notifications_dedupe
  ON member_notifications (member_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS member_notifications_member_created
  ON member_notifications (member_id, created_at DESC);

COMMENT ON TABLE member_notifications IS '會員與管理員的站內通知；紅點依 menu_key 計未讀';
