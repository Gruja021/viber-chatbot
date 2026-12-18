-- Fix #1: INTEGER max ~2.1 GB is too close to the 2 GB global limit.
-- BIGINT safely supports file sizes well beyond any practical limit.
-- Transaction is handled by the migrate.ts runner.
ALTER TABLE media_attachments ALTER COLUMN file_size_bytes TYPE BIGINT;
