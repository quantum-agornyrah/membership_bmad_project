-- 0005_extraction — AI pre-fill (story 2.4 "The form reads itself", v2).
-- The AI's work gets its OWN columns, deliberately NOT form_data: the shipped
-- verify-e02 script pins form_data = '{}' on pending rows, and keeping the
-- proposals/corrections out of the human history JSON keeps the E02-REQ-09
-- correction diff honest. Both columns are append-only facts:
--   proposals   — normalized values the vendor proposed, persisted once per
--                 digitization on the first successful extract ('{} = none).
--   corrections — names of the fields the secretary changed at confirm
--                 (E02-REQ-09); NULL when there were no proposals at all.

ALTER TABLE digitizations
  ADD COLUMN IF NOT EXISTS proposals   jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS corrections jsonb;
