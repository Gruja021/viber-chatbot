-- Track media attachments uploaded to Chatwoot for per-tenant storage quota management
CREATE TABLE IF NOT EXISTS media_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  chatwoot_account_id INTEGER NOT NULL,
  chatwoot_conversation_id INTEGER NOT NULL,
  chatwoot_message_id INTEGER,
  file_size_bytes INTEGER NOT NULL,
  file_name TEXT,
  mime_type TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_media_attachments_tenant ON media_attachments(tenant_id);
CREATE INDEX IF NOT EXISTS idx_media_attachments_created ON media_attachments(tenant_id, created_at);

-- Per-tenant media storage quota in MB (default 100MB, NULL = no limit)
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS media_storage_quota_mb INTEGER DEFAULT 100;
