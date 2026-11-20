BEGIN;
ALTER TABLE exchange_requests
  ADD COLUMN IF NOT EXISTS initiator_message VARCHAR(1000) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS recipient_message VARCHAR(1000) NOT NULL DEFAULT '';
COMMENT ON COLUMN exchange_requests.initiator_message IS '發起人選卡時留給對方的交換說明';
COMMENT ON COLUMN exchange_requests.recipient_message IS '接受人最近一次回覆選卡時的留言；重新協商時保留至下次回覆';
COMMIT;
