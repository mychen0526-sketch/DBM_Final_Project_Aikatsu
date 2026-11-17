-- 僅供本機開發，使用虛構識別碼；重跑不覆寫既有會員狀態。
INSERT INTO members (name, nickname, line_user_id, phone, approval_status, role)
VALUES
  ('示範會員甲', '小櫻（示範帳號）', 'demo:sakura', 'demo-phone-sakura', 'Approved', 'User'),
  ('示範會員乙', '小葵（示範帳號）', 'demo:aoi', 'demo-phone-aoi', 'Approved', 'User'),
  ('示範管理員', '管理員（示範帳號）', 'demo:admin', 'demo-phone-admin', 'Approved', 'Admin')
ON CONFLICT (line_user_id) DO NOTHING;
