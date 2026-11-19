BEGIN;

CREATE TABLE IF NOT EXISTS shipping_settings (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  fee_per_card INTEGER NOT NULL CHECK (fee_per_card >= 0)
);

INSERT INTO shipping_settings (singleton, fee_per_card)
VALUES (TRUE, 5)
ON CONFLICT (singleton) DO NOTHING;

COMMIT;
