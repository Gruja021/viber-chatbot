-- Replace non-unique index with unique index on reset_token_hash
DROP INDEX IF EXISTS idx_tenant_users_reset_token_hash;

CREATE UNIQUE INDEX idx_tenant_users_reset_token_hash
  ON tenant_users (reset_token_hash)
  WHERE reset_token_hash IS NOT NULL;
