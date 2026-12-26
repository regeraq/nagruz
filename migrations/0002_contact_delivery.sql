-- Existing submissions are never scheduled for retrospective delivery.
ALTER TABLE contact_submissions
  ADD COLUMN IF NOT EXISTS mail_status text NOT NULL DEFAULT 'legacy',
  ADD COLUMN IF NOT EXISTS mail_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS mail_next_at timestamptz;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS contact_mail_queue_idx ON contact_submissions (mail_next_at)
  WHERE mail_next_at IS NOT NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS contact_created_id_idx ON contact_submissions (created_at DESC, id DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS order_reserves_idx ON orders (reserved_until) WHERE payment_status = 'pending';
