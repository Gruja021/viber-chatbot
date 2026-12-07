-- Migration 022: Add analytics indexes
-- Performance indexes for analytics queries on existing tables

CREATE INDEX IF NOT EXISTS idx_conversations_tenant_created ON conversations (tenant_id, created_at);
CREATE INDEX IF NOT EXISTS idx_conversations_tenant_status ON conversations (tenant_id, conversation_status);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON messages (conversation_id, created_at);
