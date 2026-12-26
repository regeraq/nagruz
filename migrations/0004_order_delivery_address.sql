-- Retain delivery addresses from new checkout requests; historical orders remain NULL.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_address text;
