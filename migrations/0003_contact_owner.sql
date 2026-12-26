-- Leave historical requests unassigned. An email address is not proof of ownership.
ALTER TABLE contact_submissions
  ADD COLUMN IF NOT EXISTS user_id varchar REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS product_id varchar;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS contact_owner_created_idx ON contact_submissions(user_id, created_at DESC, id DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS proposal_owner_idx ON commercial_proposal_files(user_id, proposal_id);
