-- 卡面品牌。沒有官方品牌的卡寫「無品牌」，欄位不可為 NULL 或空白。
ALTER TABLE card_catalog
  ADD COLUMN IF NOT EXISTS brand VARCHAR(50);

UPDATE card_catalog
SET brand = '無品牌'
WHERE brand IS NULL OR btrim(brand) = '';

ALTER TABLE card_catalog
  ALTER COLUMN brand SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'card_catalog_brand_not_blank'
  ) THEN
    ALTER TABLE card_catalog
      ADD CONSTRAINT card_catalog_brand_not_blank
      CHECK (char_length(btrim(brand)) BETWEEN 1 AND 50);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_catalog_brand
  ON card_catalog (brand);
