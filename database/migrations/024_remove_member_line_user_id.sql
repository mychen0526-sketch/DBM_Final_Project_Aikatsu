-- 會員使用帳號密碼登入；移除尚未接入功能的 LINE 登入識別欄位。
BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE members DROP COLUMN IF EXISTS line_user_id;

COMMIT;
