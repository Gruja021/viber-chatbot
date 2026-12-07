-- Migration 021: Create knowledge base table
-- Stores Q&A pairs for AI self-learning, linked to escalations

CREATE TABLE knowledge_base (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  keywords TEXT[] DEFAULT '{}',
  is_active BOOLEAN NOT NULL DEFAULT true,
  usage_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_knowledge_base_tenant ON knowledge_base (tenant_id, is_active);
CREATE INDEX idx_knowledge_base_search ON knowledge_base USING gin (to_tsvector('simple', question || ' ' || answer));

ALTER TABLE escalations ADD CONSTRAINT fk_escalations_kb
  FOREIGN KEY (knowledge_base_entry_id) REFERENCES knowledge_base(id) ON DELETE SET NULL;
