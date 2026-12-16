-- Add per-tenant configurable media response message
ALTER TABLE tenants ADD COLUMN media_response_message TEXT DEFAULT NULL;

-- Extend escalation type CHECK constraint to include media_escalation
ALTER TABLE escalations DROP CONSTRAINT IF EXISTS escalations_escalation_type_check;
ALTER TABLE escalations ADD CONSTRAINT escalations_escalation_type_check
  CHECK (escalation_type IN ('ai_escalation', 'credit_limit', 'handover_keyword', 'off_hours', 'media_escalation'));
