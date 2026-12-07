-- Migration 020: Create escalations table
-- Tracks all escalation events for analytics and knowledge base linking

CREATE TABLE escalations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  escalation_type VARCHAR(50) NOT NULL CHECK (escalation_type IN ('ai_escalation', 'credit_limit', 'handover_keyword', 'off_hours')),
  reason TEXT NOT NULL,
  user_message TEXT,
  resolved BOOLEAN NOT NULL DEFAULT false,
  resolved_at TIMESTAMPTZ,
  knowledge_base_entry_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_escalations_tenant ON escalations (tenant_id, created_at DESC);
CREATE INDEX idx_escalations_tenant_resolved ON escalations (tenant_id, resolved);
