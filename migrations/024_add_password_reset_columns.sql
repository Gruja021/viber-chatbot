-- Add password reset columns to tenant_users
ALTER TABLE tenant_users
  ADD COLUMN IF NOT EXISTS reset_token_hash VARCHAR(64),
  ADD COLUMN IF NOT EXISTS reset_token_expires_at TIMESTAMPTZ;

-- Partial index for fast token lookup (only non-null tokens)
CREATE INDEX IF NOT EXISTS idx_tenant_users_reset_token_hash
  ON tenant_users (reset_token_hash)
  WHERE reset_token_hash IS NOT NULL;
