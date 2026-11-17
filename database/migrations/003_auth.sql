CREATE TABLE IF NOT EXISTS member_credentials (
  member_id BIGINT PRIMARY KEY REFERENCES members(member_id) ON DELETE CASCADE,
  username VARCHAR(100) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS member_sessions (
  token_hash VARCHAR(64) PRIMARY KEY,
  member_id BIGINT NOT NULL REFERENCES members(member_id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_member_sessions_member ON member_sessions(member_id);
CREATE INDEX IF NOT EXISTS idx_member_sessions_expiry ON member_sessions(expires_at);
