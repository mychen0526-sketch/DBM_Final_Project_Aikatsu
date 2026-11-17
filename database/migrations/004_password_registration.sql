-- 帳密註冊不要求 LINE 識別；未綁定時為 NULL，不建立假的 LINE ID。
ALTER TABLE members ALTER COLUMN line_user_id DROP NOT NULL;
