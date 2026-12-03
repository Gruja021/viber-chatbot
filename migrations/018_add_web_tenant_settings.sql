-- Web-specific tenant settings: separate timeout and escalation message for web chat widget
ALTER TABLE tenants ADD COLUMN web_agent_timeout_seconds INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tenants ADD COLUMN web_escalation_message TEXT DEFAULT NULL;
