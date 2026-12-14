-- 0004_member_signature — finger-drawn signatures on members (E04 story 4.3)
-- The secretary draws their signature on the four secretary forms; the pad's
-- PNG ships as a dataURL, the server decodes it and stores the BYTES here
-- (digitizations.scan precedent: bytes live in Postgres, minors' data never
-- leaves). Served only through the gated members/{id}/signature route (INV-5).
-- declared_by keeps its NOT NULL text: whenever a drawing arrives the server
-- writes "Signed by {secretary name}" itself — legacy typed declarations stay
-- untouched until a member is re-saved with a drawing.

ALTER TABLE members
  ADD COLUMN IF NOT EXISTS signature bytea NULL,
  ADD COLUMN IF NOT EXISTS signature_mime text NULL;
