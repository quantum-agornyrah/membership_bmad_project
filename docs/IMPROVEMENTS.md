# Improvements — CYO Membership

*Written 2026-12-15, after a full scan of the codebase, the test suites, the
retrospectives, and a week of live use. Prioritized: P0 = do soon (privacy or
safety), P1 = latent correctness, P2 = operations, P3 = secretary comfort,
P4 = explicitly "Later".*

Every item names **what**, **why it matters in plain words**, and the
**effort** (S ≈ an afternoon, M ≈ a day or two, L ≈ a story).

---

## P0 — Privacy and safety (do soon)

### 0. LIVE BUG — production database missing migrations 0004–0006 *(new, 2026-12-15)* — S (10–15 min, operational)
**What:** the live Neon database was last migrated when only 0001–0003 existed; the
E04-era migrations (`0004_member_signature`, `0005_extraction`,
`0006_extraction_marker`) were never run against production, even though the
deployed code expects the columns.
**Why:** editing any pre-signature member on the **live site fails on save**
(the PATCH writes the `signature` column, which doesn't exist there — the page
*loads* fine because the read is `SELECT *`); localhost is unaffected because
its local Postgres is fully migrated. Also latent: enabling the AI reader in
production would hit the same wall on `0005`/`0006`.
**Fix:** run `scripts/migrate.mjs` against the production Neon DIRECT url via
the scratch-directory procedure in `docs/DEPLOYMENT.md` §1 (idempotent —
already-applied files are skipped, no data touched). Reported by the owner
2026-12-15 ("live edit shows the new signature feature and errors on save;
localhost is fine") — diagnosis confirmed against the code the same day.
**Root cause (process):** Vercel auto-deploys code on merge, but migrations
are manual; the deploy runbook now carries an explicit "re-run migrations
after every merge that adds one" step (added 2026-12-15).

### 1. Exclude scans from the nightly backup *(tracked: AI-E2-5)* — S
**What:** add `--exclude-table-data=public.digitizations` to
`.github/workflows/nightly-backup.yml`.
**Why:** this is already a *made decision* (ADR-0003 amendment, 2026-12-11,
your call) — but the workflow code was never changed, so today's nightly dump
still ships **children's form photographs** into GitHub artifacts, 90-day
retention, unencrypted. Until this line is added, the app's privacy promise
("photos never leave Neon") is not true. This is the single most important
open item in the project.
**DONE 2026-12-15** — flag shipped in the workflow; DEPLOYMENT.md §3/§4/§5
updated (including the restore consequence and the stale PG-17 client note);
verified on the local database by diffing two custom dumps — with the flag the
dump's table-of-contents drops exactly the `digitizations` TABLE DATA entry
and keeps every other table's data plus the full schema. E02 retro AI-E2-5
closed with the same evidence.

### 2. Guard the test suites against the production database *(tracked: AI-E2-3)* — S
**What:** make each `scripts/verify-*.sh` check its `DATABASE_URL` and refuse
to run against any non-local database (fail loudly).
**Why:** the suites create and delete fixture rows. If one day a script is
run with the *production* connection string, it would happily write test data
into the real registry. A two-line guard makes that impossible.
**Note:** the suites are "frozen" by house rule — this item needs your
explicit go-ahead before we touch them (one pass across all scripts).

## P1 — Latent correctness (found by the retrospectives, never surfaced)

### 3. Member edit: partial updates blank out fields *(tracked: E01 R1)* — S/M
**What:** `PATCH /api/members/:id` currently overwrites all 27 fields from
whatever the request sends; a request that omits fields silently blanks them.
Fix: fetch the stored row and merge the submitted values over it.
**Why:** today only the fact that the UI *always* sends the full form
prevents a bug from wiping a member's guardian or medical data. Any future
caller (or a flaky form submission) hits this. Latent, not live.

### 4. Number-integrity check can misreport *(tracked: E01 R7)* — S
**What:** `/api/numbers/check` runs two statements without a shared lock, so
a member added between them makes the "zero gaps" proof lie; the gap query
also has no upper bound.
**Why:** this endpoint is the *evidence* for KR-2.2 ("numbers never reused or
missing"). The evidence should be bulletproof.

### 5. Confirmed-duplicate recovery on the digitize screen *(tracked: AI-E2-2)* — M
**What:** when Confirm races a duplicate click, the 409 error should carry
`{alreadyConfirmed, memberId}` and the screen should open the existing member
instead of showing a dead error.
**Why:** a double-tap on a slow phone currently ends in a confusing message
instead of "this one was already saved — here it is."

### 6. Size precheck before reading uploads *(tracked: AI-E2-4)* — S
**What:** check the `content-length` header *before* reading the multipart
body in the upload and extraction routes.
**Why:** today an oversized upload is only discovered after the server has
already spent memory reading it. The 5 MB rule should be enforced at the
door, not in the room.

## P2 — Operations

### 7. Prove the backup actually runs on its own *(tracked: E01 R10)* — S
**What:** (a) let one *scheduled* (not manual) nightly run land and record it;
(b) add `permissions: contents: read` to the workflow; (c) rehearse the
*restore* side once, end to end.
**Why:** so far only manual "drill" runs have happened — the real 02:30 UTC
schedule has never fired, and GitHub *silently* disables schedules on repos
idle 60 days. A backup you have never seen run on its own is a hope, not a
backup. (A freshness alarm is the alternative: it tells you if a night is
missed.)

### 8. Measure the production upload limit once and for all *(tracked: AI-E2-6)* — S
**What:** upload a real ~2–4 MB photo to the *deployed* site (which uses the
pooled database connection) and record whether it lands.
**Why:** local runs and production use different database connections; a size
that works on your laptop can fail invisibly in production. One measured
upload closes the question.

### 9. Slow down login brute-forcing *(new)* — S
**What:** a small rate limit on `/api/auth/login` (e.g. N failures → wait).
**Why:** passwords are hashed properly (scrypt), but there is no throttling —
an attacker could guess the two secretaries' passwords indefinitely. The app
is login-walled, so the login box is the front door.

### 10. Health-check endpoint *(new)* — S
**What:** a tiny `GET /api/health` that checks the database and returns ok.
**Why:** a free way for Vercel (or you) to tell "the app is up and can reach
its database" without guessing from the UI.

## P3 — Secretary comfort (the nice stuff)

### 11. Duplicate-member warning when digitizing *(new)* — M
**What:** when a digitization is about to confirm, compare name + date of
birth against existing members and say "this looks like CYO-0367 — are you
sure?" if there is a match.
**Why:** this week a real form of an already-registered child produced a
second pending scan (the Gemini-era trial of the same form is still sitting
in the queue). The app would happily create member #2 for the same child;
a one-line warning stops it.

### 12. Search by membership number *(new)* — S
**What:** let the search box also match CYO-0NNN.
**Why:** "find me CYO-0142" is how a secretary speaks when someone quotes a
number; today that requires remembering the child's name.

### 13. Tighten the AI reader's prompt *(new — batch result in, no longer gate-blocking)* — S
**What:** harden the extraction prompt against the failure patterns seen in
the first real forms: never fill a blank field (it guesses gender/section),
keep the guardian's phone out of the member's phone field, and handle
tick-box activities like "Marching/Drill".
**Why:** the 2026-12-16 batch PASSED at 19.6% (18/92), so this is optional
quality tuning, not a gate. The pattern data: `emergency_name` was the most
corrected field (all three corrected forms), then `guardian_name`, `dob`, and
phone digits — neat handwriting read at 0% corrections.

### 14. See production errors without guessing *(new)* — S
**What:** either the free tier of an error monitor (e.g. Sentry) or a
deliberate weekly 5-minute look at the Vercel logs.
**Why:** the app is live for real users now; an error happening at 9 pm
should be findable in the morning.

### 15. Audit trail on member records *(tracked: E01 AI-15)* — M
**What:** a small log per member: who changed what, when.
**Why:** two epics of evidence say a registry benefits from it — when a
guardian phone number "changed somehow", you'd like to know by whom and when.

## P4 — Explicitly "Later" (on the PRD's Later list, or retro action items waiting their turn)

- **Filtered-subset or DOCX export** (OQ-7) — a section roster for an event.
- **Notify online applicants** of the outcome — needs a channel decision first.
- **Image-pipeline rewrite** (AI-E2-9): orientation-safe in-browser resizing,
  honest "resized in your browser" copy.
- **Magic-byte validation** (AI-E2-10): prove an uploaded file really is what
  it claims to be.
- **Schema hardening pack** (AI-E2-11): state checks, `confirmed_by`,
  unique-index → friendly 409 mapping.
- **Board hygiene** (AI-E2-12): park the two deferred E02 requirement rows so
  the ticket tree reports "clean" again.
- **Verify-all runner** (E01 AI-8): one command that runs all eight suites.
- **PDF layout assertions** (E01 AI-13) and **enum consolidation** (E01 AI-14).
- **Browser-level UI tests** (Playwright) — optional; the API suites plus
  human walkthroughs currently cover the UI.
- **Data tidy-up:** the pending duplicate scan from the Gemini-era trial
  (digitization row 279) — your call to discard it in the app.

## Deliberately NOT doing (the PRD's "Never", kept for the record)

- No payments or billing of any kind.
- No member or parent accounts — strictly internal.
- No desktop or mobile app — hosted responsive web only.
- No multi-organization support, no member portal (Later at best).

---

### Suggested order if you want them done

Status 2026-12-15: **item 0 DONE** (owner ran the three migrations against
production) · **item 1 DONE** (flag shipped + verified + docs synced).

1. **Tomorrow's session next** (it unblocks the most): batch correction
   rate → enablement decision; E04 walkthrough + timings.
2. **Items 3, 4, 9** — the three latent/security fixes, each small.
3. **Item 11** (duplicate warning) — the one live use-case that hurt this
   week.
4. The rest as appetite allows; nothing in P4 is urgent.
