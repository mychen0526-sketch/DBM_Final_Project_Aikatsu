BEGIN;

CREATE TABLE IF NOT EXISTS site_settings (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  bank VARCHAR(50) NOT NULL CHECK (char_length(btrim(bank)) BETWEEN 1 AND 50),
  bank_code VARCHAR(20) NOT NULL CHECK (char_length(btrim(bank_code)) BETWEEN 1 AND 20),
  account VARCHAR(40) NOT NULL CHECK (char_length(btrim(account)) BETWEEN 1 AND 40),
  recipient VARCHAR(50) NOT NULL CHECK (char_length(btrim(recipient)) BETWEEN 1 AND 50),
  reply_hours INTEGER NOT NULL CHECK (reply_hours BETWEEN 1 AND 720)
);

INSERT INTO site_settings (singleton, bank, bank_code, account, recipient, reply_hours)
VALUES (TRUE, '示範銀行（不可匯款）', '000', '000-0000-0000-0000', '展示帳戶', 48)
ON CONFLICT (singleton) DO NOTHING;

COMMENT ON TABLE site_settings IS '全站收款帳戶與交換回覆時限；只保留一列';

COMMIT;
