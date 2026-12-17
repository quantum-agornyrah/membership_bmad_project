-- 0007_login_attempts — login flood guard (docs/IMPROVEMENTS.md item 9,
-- Dec 2026). Failed sign-ins are counted per client IP; five within fifteen
-- minutes answers 429 until the window passes, and a successful sign-in
-- clears the IP's history. Failure-only rows — a good login never adds one.
CREATE TABLE IF NOT EXISTS login_attempts (
  id           bigserial PRIMARY KEY,
  ip           text NOT NULL,
  attempted_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_time
  ON login_attempts (ip, attempted_at);
