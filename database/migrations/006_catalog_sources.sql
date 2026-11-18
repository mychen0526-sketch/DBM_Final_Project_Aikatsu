-- 保留官方卡號與查核來源；同系列、同卡號只保留一筆款式。
ALTER TABLE card_catalog
  ADD COLUMN IF NOT EXISTS card_code VARCHAR(50),
  ADD COLUMN IF NOT EXISTS source_url VARCHAR(500);

CREATE UNIQUE INDEX IF NOT EXISTS idx_catalog_series_card_code
  ON card_catalog (series_id, card_code)
  WHERE card_code IS NOT NULL;
