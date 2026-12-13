-- Track when password was last changed for session invalidation
ALTER TABLE tenant_users
  ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ;
