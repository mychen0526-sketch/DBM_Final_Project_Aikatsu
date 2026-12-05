-- 僅供本機開發，使用虛構識別碼；重跑不覆寫既有會員狀態。
INSERT INTO members (name, nickname, phone, approval_status, role)
VALUES
  ('示範會員甲', '小櫻（示範帳號）', 'demo-phone-sakura', 'Approved', 'User'),
  ('示範會員乙', '小葵（示範帳號）', 'demo-phone-aoi', 'Approved', 'User'),
  ('示範管理員', '管理員（示範帳號）', 'demo-phone-admin', 'Approved', 'Admin')
ON CONFLICT DO NOTHING;
