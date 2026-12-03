-- Add widget_color column for web chat widget customization
ALTER TABLE tenants ADD COLUMN widget_color VARCHAR(7) DEFAULT NULL;
