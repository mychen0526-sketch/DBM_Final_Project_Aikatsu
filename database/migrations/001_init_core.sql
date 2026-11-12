-- 本機／未來 Neon 共用的核心 Schema（第一批）
-- 對齊 docs/database.md；之後可再加 002_*.sql 擴充其餘表
-- 狀態碼存英文；介面顯示繁中

CREATE TABLE IF NOT EXISTS card_series (
  series_id       BIGSERIAL PRIMARY KEY,
  series_no       VARCHAR(20) NOT NULL,
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  description     VARCHAR(500)
);

CREATE TABLE IF NOT EXISTS draw_batches (
  batch_id            BIGSERIAL PRIMARY KEY,
  batch_name          VARCHAR(100) NOT NULL,
  series_id           BIGINT NOT NULL REFERENCES card_series (series_id) ON DELETE RESTRICT,
  open_at             TIMESTAMPTZ NOT NULL,
  close_at            TIMESTAMPTZ,
  exchange_start_at   TIMESTAMPTZ NOT NULL,
  exchange_end_at     TIMESTAMPTZ NOT NULL,
  status              VARCHAR(20) NOT NULL
                      CHECK (status IN ('Scheduled', 'Open', 'Closed', 'Cancelled')),
  unit_price          INTEGER NOT NULL CHECK (unit_price >= 0),
  unit_draw_cnt       INTEGER NOT NULL CHECK (unit_draw_cnt > 0)
);

CREATE INDEX IF NOT EXISTS idx_draw_batches_status ON draw_batches (status);
CREATE INDEX IF NOT EXISTS idx_draw_batches_series ON draw_batches (series_id);

COMMENT ON TABLE card_series IS '卡片系列（第幾彈）';
COMMENT ON TABLE draw_batches IS '代抽批次；交換窗口也放在此表，不另建 EXCHANGE_WINDOWS';
