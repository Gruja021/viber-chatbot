-- Add WhatsApp Cloud API support
ALTER TABLE tenants ADD COLUMN whatsapp_phone_number_id VARCHAR(50);
ALTER TABLE tenants ADD COLUMN whatsapp_access_token BYTEA;

-- Unique index for fast lookup by phone_number_id (used for webhook routing)
CREATE UNIQUE INDEX idx_tenants_whatsapp_phone ON tenants(whatsapp_phone_number_id) WHERE whatsapp_phone_number_id IS NOT NULL;
