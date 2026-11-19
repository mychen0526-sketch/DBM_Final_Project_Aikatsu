-- 卡面屬性（偶像學園四類型）：cute / cool / sexy / pop
ALTER TABLE card_catalog
  ADD COLUMN IF NOT EXISTS attribute VARCHAR(10);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'card_catalog_attribute_check'
  ) THEN
    ALTER TABLE card_catalog
      ADD CONSTRAINT card_catalog_attribute_check
      CHECK (attribute IS NULL OR attribute IN ('cute', 'cool', 'sexy', 'pop'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_catalog_attribute
  ON card_catalog (attribute)
  WHERE attribute IS NOT NULL;
