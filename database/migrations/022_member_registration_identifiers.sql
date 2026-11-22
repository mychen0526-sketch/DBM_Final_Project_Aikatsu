BEGIN;

ALTER TABLE members DROP CONSTRAINT IF EXISTS members_nickname_key,
  DROP CONSTRAINT IF EXISTS members_phone_key;
CREATE UNIQUE INDEX IF NOT EXISTS members_active_nickname_key
  ON members (nickname) WHERE approval_status <> 'Rejected';
CREATE UNIQUE INDEX IF NOT EXISTS members_active_phone_key
  ON members (phone) WHERE approval_status <> 'Rejected';

ALTER TABLE member_credentials ADD COLUMN IF NOT EXISTS registration_rejected BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE member_credentials cr SET registration_rejected = (m.approval_status = 'Rejected')
FROM members m WHERE m.member_id = cr.member_id;
ALTER TABLE member_credentials DROP CONSTRAINT IF EXISTS member_credentials_username_key;
CREATE UNIQUE INDEX IF NOT EXISTS member_credentials_active_username_key
  ON member_credentials (username) WHERE NOT registration_rejected;
CREATE INDEX IF NOT EXISTS member_credentials_login_username_idx
  ON member_credentials (username, registration_rejected, member_id DESC);

CREATE TABLE IF NOT EXISTS member_id_counter (
  singleton BOOLEAN PRIMARY KEY CHECK (singleton),
  last_id BIGINT NOT NULL CHECK (last_id >= 0)
);
INSERT INTO member_id_counter (singleton, last_id)
SELECT TRUE, COALESCE(MAX(member_id), 0) FROM members
ON CONFLICT (singleton) DO UPDATE
SET last_id = GREATEST(member_id_counter.last_id, EXCLUDED.last_id);

CREATE OR REPLACE FUNCTION assign_member_id() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.member_id IS NULL THEN
    UPDATE member_id_counter SET last_id = last_id + 1 WHERE singleton RETURNING last_id INTO NEW.member_id;
  ELSE
    UPDATE member_id_counter SET last_id = NEW.member_id WHERE singleton AND last_id < NEW.member_id;
  END IF;
  RETURN NEW;
END;
$$;

ALTER TABLE members ALTER COLUMN member_id DROP DEFAULT;
DROP TRIGGER IF EXISTS assign_member_id ON members;
CREATE TRIGGER assign_member_id BEFORE INSERT ON members
  FOR EACH ROW EXECUTE FUNCTION assign_member_id();

COMMIT;
