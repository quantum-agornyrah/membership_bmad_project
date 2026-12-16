-- 0007_secretary_email — the sign-in card asks for an Email address (Stitch
-- refresh, Dec 2026). Email is OPTIONAL: name sign-in stays fully supported
-- (the frozen verify suites and both secretaries' muscle memory).

ALTER TABLE secretaries ADD COLUMN IF NOT EXISTS email text;

-- One mailbox, one account — case-insensitive, NULLs never collide.
CREATE UNIQUE INDEX IF NOT EXISTS idx_secretaries_email
  ON secretaries (lower(email)) WHERE email IS NOT NULL;
