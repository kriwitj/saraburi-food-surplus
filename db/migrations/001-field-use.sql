CREATE TABLE IF NOT EXISTS auth_credentials (
  user_id UUID PRIMARY KEY REFERENCES users(id),
  username VARCHAR(80) NOT NULL UNIQUE CHECK (username = lower(username)),
  password_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash CHAR(64) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON auth_sessions(expires_at);
CREATE TABLE IF NOT EXISTS login_attempts (
  attempt_key CHAR(64) PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 1,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS evidence_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id),
  purpose VARCHAR(20) NOT NULL CHECK (purpose IN ('pickup','delivery')),
  content_type VARCHAR(30) NOT NULL DEFAULT 'image/jpeg',
  data BYTEA NOT NULL CHECK (octet_length(data) <= 10485760),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_evidence_owner ON evidence_photos(owner_id);
ALTER TABLE branches ADD COLUMN IF NOT EXISTS source_ref TEXT;
ALTER TABLE subdistricts ADD COLUMN IF NOT EXISTS source_ref TEXT;
ALTER TABLE communities ADD COLUMN IF NOT EXISTS source_ref TEXT;
