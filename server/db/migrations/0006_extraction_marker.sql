-- 0006_extraction_marker — the "read done" fact for the AI reader (story 2.4).
-- proposals <> '{}' cannot express "read completed, nothing legible": a fully
-- illegible scan stores {}, looks never-read, and every reopen re-calls the
-- vendor with the child's photo. extracted_at marks that exactly one vendor
-- read COMPLETED (it is set only alongside a successful proposals write), and
-- doubles as the daily-cap clock: cap = extractions that HAPPENED today, not
-- rows uploaded today.
ALTER TABLE digitizations
  ADD COLUMN IF NOT EXISTS extracted_at timestamptz;
