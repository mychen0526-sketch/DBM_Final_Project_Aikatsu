-- 會員編號改回 PostgreSQL sequence；允許跳號，保留所有既有編號及發號進度。
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE members IN ACCESS EXCLUSIVE MODE;

CREATE SEQUENCE IF NOT EXISTS members_member_id_seq AS BIGINT;
ALTER SEQUENCE members_member_id_seq OWNED BY members.member_id;

DROP TRIGGER IF EXISTS assign_member_id ON members;
DROP FUNCTION IF EXISTS assign_member_id();

ALTER TABLE members ALTER COLUMN member_id
  SET DEFAULT nextval('members_member_id_seq'::regclass);

DO $$
DECLARE
  highest_id BIGINT;
  sequence_id BIGINT;
  sequence_used BOOLEAN;
BEGIN
  SELECT COALESCE(MAX(member_id), 0) INTO highest_id FROM members;
  IF to_regclass('public.member_id_counter') IS NOT NULL THEN
    SELECT GREATEST(highest_id, COALESCE(MAX(last_id), 0))
      INTO highest_id FROM member_id_counter;
  END IF;

  SELECT last_value, is_called INTO sequence_id, sequence_used
    FROM members_member_id_seq;
  IF sequence_used THEN
    highest_id := GREATEST(highest_id, sequence_id);
  END IF;
  PERFORM setval('members_member_id_seq'::regclass,
    GREATEST(highest_id, 1), highest_id > 0);
END;
$$;

DROP TABLE IF EXISTS member_id_counter;
COMMIT;
