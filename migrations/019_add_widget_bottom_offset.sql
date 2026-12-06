-- Add widget_bottom_offset column for web chat widget positioning
ALTER TABLE tenants ADD COLUMN widget_bottom_offset INTEGER DEFAULT NULL;
