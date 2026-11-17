-- 會員基礎；不依賴卡片資料表。與 docs/database.md 的 MEMBERS 對齊。
CREATE TABLE IF NOT EXISTS members (
  member_id BIGSERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  nickname VARCHAR(100) NOT NULL UNIQUE,
  line_user_id VARCHAR(100) NOT NULL UNIQUE,
  phone VARCHAR(20) NOT NULL UNIQUE,
  contact_url VARCHAR(500),
  approval_status VARCHAR(20) NOT NULL DEFAULT 'Pending'
    CHECK (approval_status IN ('Pending', 'Approved', 'Rejected')),
  account_status VARCHAR(20) NOT NULL DEFAULT 'Active'
    CHECK (account_status IN ('Active', 'Suspended', 'Blacklisted')),
  role VARCHAR(10) NOT NULL DEFAULT 'User'
    CHECK (role IN ('User', 'Admin'))
);
