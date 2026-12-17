# Deployment runbook — CYO Membership (Vercel + Neon, per the OQ-3 decision)

The site runs on **Vercel Hobby** with a **Neon Free** Postgres database, and a
nightly `pg_dump` backup ships off-platform through GitHub Actions. Both hosts
are free at this scale. Nothing here needs paid tiers.

## Environment contract

The **deployed app reads exactly two variables** — `DATABASE_URL` and
`SESSION_SECRET` — and those are the only ones Vercel needs. The two
`SECRETARY_*` pairs are **laptop-only, seed-time-only**: `scripts/seed.mjs`
reads them to write the secretary accounts into Postgres; the running app
never reads them. The same names live together in the local `.env`
(untracked); production values are pasted only into the Neon/Vercel
dashboards and the local `.env` — never commit or paste them anywhere else.

| Variable | Where it's needed | What it is |
| --- | --- | --- |
| `DATABASE_URL` | Vercel + laptop | Neon **pooled** connection string (host contains `-pooler`). The app uses this; PgBouncer transaction mode is supported (`prepare: false` in `server/utils/db.ts`). |
| `SESSION_SECRET` | Vercel + laptop | Long random string HMAC-signing the session cookie. Generate one: `openssl rand -hex 32`. Use a *different* value than local dev. |
| `SECRETARY_1_NAME` / `SECRETARY_1_PASSWORD` | laptop, at `npm run db:seed` only | First secretary account written into Postgres by the seed script. |
| `SECRETARY_2_NAME` / `SECRETARY_2_PASSWORD` | laptop, at `npm run db:seed` only | Second secretary account written into Postgres by the seed script. |

Nitro auto-detects the Vercel platform at build time — do **not** pin
`nitro.preset` in `nuxt.config.ts`; local `npm run build` stays a node-server
build and Vercel swaps the preset itself.

## 1. Create the Neon database

1. Sign up at [neon.tech](https://neon.tech) (free tier) and create a project
   (region: whichever is closest, e.g. Frankfurt EU-central).
2. From **Dashboard → Connection details**, copy both strings:
   - **Pooled** (host ends in `-pooler.neon.tech`) → this is the app's `DATABASE_URL`.
   - **Direct** (no `-pooler`) → used from the laptop for migrations and seed
     only (`scripts/migrate.mjs` / `scripts/seed.mjs` open few, long
     connections that PgBouncer transaction mode dislikes).
3. In the **local** `.env`, keep `DATABASE_URL` pointed at local Postgres for
   development. Do **not** try to override it inline
   (`DATABASE_URL='<Neon url>' npm run db:migrate`) — `scripts/lib/env.mjs`
   overlays the project `.env` file on top of the process environment, so an
   inline value is silently ignored and the migration lands on your local
   database. For the one-off production setup, run the scripts from a scratch
   directory that has its own `.env` (the scripts read the `.env` of the
   **current directory**; the migration SQL path is resolved from the script
   file, so the working directory is safe):

   ```bash
   mkdir -p /tmp/cyo-prod-setup && cd /tmp/cyo-prod-setup
   # create .env here with ONLY these lines:
   #   DATABASE_URL=<Neon DIRECT url>
   #   SECRETARY_1_NAME=...   SECRETARY_1_PASSWORD=...
   #   SECRETARY_2_NAME=...   SECRETARY_2_PASSWORD=...
   node '<repo>/scripts/migrate.mjs'
   node '<repo>/scripts/seed.mjs'
   cd -
   shred -u /tmp/cyo-prod-setup/.env   # or: rm -P is not portable — plain rm is fine
   ```

   A fresh Neon database is migrated **empty** — the six laptop demo members
   never reach production, and both secretaries sign in with the seeded
   accounts only.

## 2. Deploy on Vercel

1. Push this repository to GitHub and **Import** it in Vercel (framework
   preset: Nuxt; defaults otherwise fine).
2. In the project's **Settings → Environment Variables**, add **only the two
   runtime variables** from the contract above: `DATABASE_URL` = the **pooled**
   Neon URL (the one marked non-secret/"connection string" in Neon so Vercel
   injects it unquoted) and `SESSION_SECRET`. The `SECRETARY_*` values do not
   belong on Vercel — they are laptop-only seed-time inputs.
3. Pin the build/runtime **Node.js version to 22** under **Settings →
   General → Build & Development Settings** (matching local development):
   pdfkit's dependency chain requires Node >= 20.19, and Vercel's default
   image otherwise decides the version for you.
4. Deploy. HTTPS is automatic; Vercel sets `x-forwarded-proto`, which the app
   uses to mark the session cookie `Secure` (localhost dev over plain HTTP
   keeps working without any flag).
5. Do **not** enable Vercel Analytics or any third-party monitoring — member
   data must not touch analytics (PRD risk line).
6. **Delete any Vercel cron/job** suggestions — backups deliberately run in
   GitHub Actions, never in Vercel.

**Ongoing deploys:** Vercel redeploys the *app* automatically on every push to
`main`, but database migrations **never run by themselves**. After any merge
that adds a file to `server/db/migrations/`, run the **§8** procedure against
the production database (it is idempotent — already-applied files are skipped,
no data is touched). Symptom when this is missed: the live app loads fine, but
any request touching the new columns fails with a 500 (live bug of
2026-12-15 — `docs/IMPROVEMENTS.md` item 0).

## 3. Post-deploy smoke checks

Run these against `https://<your-vercel-domain>` before handing over:

- [ ] Every page redirects to `/login` when signed out; `curl -i https://…/api/members` returns **401** (INV-1).
- [ ] Both secretaries sign in; the list page, add-member form, search/filters and edit/delete/restore behave exactly as on localhost (S1/S2 parity).
- [ ] `GET /api/numbers/check` reports `ok: true` — gapless series, and record its `statement` line as the KR-2.2 record.
- [ ] **Export PDF** downloads a real PDF with the golden header line.
- [ ] Browser devtools → Application → Cookies: `cyo_session` carries **Secure**.
- [ ] KR-1.1 timing: from a **phone on mobile data**, perform 5 real lookups
      (by name, by phone digits, with a section filter, with an activity
      filter, mixed) and record each time in the story ticket's Notes — the
      Good band is under 10 s each.
- [ ] In the repo's **Actions** tab, run **Nightly database backup** once via
      *Run workflow* and confirm the artifact downloads (it holds the text
      registry only — `digitizations` data, including scans, is excluded by
      design; see §4).

Record the KR-1.1 timings and the KR-2.2 statement line in the story ticket's
Notes section (they are acceptance evidence, not code).

## 4. Backups (GitHub Actions)

`.github/workflows/nightly-backup.yml` runs `pg_dump` every night at 02:30 UTC
in a `postgres:18-alpine` container (client version must match Neon's PG18
server — a 17 client refuses the dump) and uploads the custom-format dump as a
GitHub Actions **artifact with 90-day rolling retention** (frozen decision of
2026-12-11; Google Drive remains a possible later addition).

**What the dump does and does not carry (ADR-0003 amendment, 2026-12-11):**
the dump **excludes the data of the `digitizations` table** (its schema still
restores; the rows — including minors' form photographs in
`digitizations.scan` — stay inside Neon only). The 90-day artifact therefore
holds the text registry: names, phones, medical fields. Repository read
access equals registry PII — the repo must stay private, and the workflow's
`permissions:` pin, a confirmed scheduled run, and a restore rehearsal are
tracked as improvements item 7. Verified 2026-12-15 against the local
database: with the flag, the custom dump's table-of-contents drops exactly
the `digitizations` TABLE DATA entry and keeps every other table's data.

Setup:

1. Repo → **Settings → Secrets and variables → Actions** → add
   `NEON_DATABASE_URL` = the Neon **direct** connection string.
2. A failed scheduled run emails the repo owner — the workflow doubles as the
   backup alarm. Check the Actions tab if you get nothing for a week.

## 5. Restore procedure

1. GitHub → Actions → latest **Nightly database backup** run → download the
   `cyo-membership-backup-*` artifact, unzip it to get
   `cyo-membership-backup.dump`.
2. Restore into a **fresh, empty** Neon database (a new project or branch)
   **from the laptop**, with the Postgres **18** client tools installed
   locally (the dump is PG18 output — a 17 client refuses to restore it; E01
   retro R2).
   Do **not** run `npm run db:migrate` first: the dump carries the schema
   itself, and its `CREATE TABLE` statements would collide with a migrated
   database. One command, on the empty database:

   ```bash
   pg_restore --no-owner --no-privileges --dbname='<Neon DIRECT url>' cyo-membership-backup.dump
   ```

   `--no-privileges` drops the `GRANT`s to the old role names the dump
   carries, which would fail against a new Neon project's roles.

   **Restore consequence (accepted, ADR-0003 amendment):** the dump carries
   no `digitizations` rows, so a restored database has every member but no
   scans — the pending queue is empty and "View scan" links on confirmed
   members dangle until a form is re-photographed. The paper originals still
   exist; that is the accepted loss behind the exclusion.
3. Sign in as a secretary and open `/api/numbers/check` — the series and
   members should match the night of the dump.

## 6. Local development (unchanged)

```bash
npm install
npm run db:migrate && npm run db:seed   # local Postgres via .env
npm run dev                              # http://localhost:3000
bash scripts/verify-s3.sh                # plus verify-s1.sh / verify-s2.sh
```

## 7. Managing secretary accounts (live and demo) — the cheat sheet

There is no admin screen on purpose; the terminal tool does the same jobs in
one command each. It writes **straight into the database** — no Vercel
redeploy is involved, and changes work on the live site immediately. A
device already signed in stays signed in up to 12 hours (or until sign out).

**Live = run from the scratch folder** (same pattern as §1 migrations, and
the same **DIRECT** Neon URL — never the `-pooler` one). **Demo database =
run from the project folder** (it reads the project `.env`).

```bash
# 1. Open the control room (live only):
mkdir -p /tmp/cyo-prod-setup
cd /tmp/cyo-prod-setup
nano .env            # ONE line:  DATABASE_URL=<Neon DIRECT url>
                     # save: Ctrl+O, Enter  ·  exit: Ctrl+X

# 2. The commands (REPO = your project folder; keep the quotes around it):
REPO="/home/eagornyrah/Desktop/QUANTUM TOOLS/BMAD-METHOD/inventory-withNUXT-webapplication"
node "$REPO/scripts/secretaries.mjs" list
node "$REPO/scripts/secretaries.mjs" add      "Grace Boateng" 'their new password'
node "$REPO/scripts/secretaries.mjs" password "Grace Boateng" 'a new long password'
node "$REPO/scripts/secretaries.mjs" rename   "Grace Boateng" "Grace Ofori"
node "$REPO/scripts/secretaries.mjs" remove   "Grace Boateng"   # only without history
node "$REPO/scripts/secretaries.mjs" disable  "Grace Boateng"   # retire: history kept, sign-in blocked

# 3. Lock up:
rm /tmp/cyo-prod-setup/.env
```

The five rules:

1. **Direct URL, never `-pooler`** (same as migrations).
2. **Names are exact and case-sensitive** — run `list` and copy the name from its output.
3. **Single-quote the password**: `'like this'` (double quotes if it contains a `'`).
4. `remove` **refuses** with a count of scans/decisions when the account has
   history — that is the register protecting its record. Use `disable`.
5. Forgot everything? Start with `list`. It is read-only, and it always tells
   you the truth about who exists and what they have done.

For the **demo database** only (never live), the quick password refresh
remains: edit `SECRETARY_1/2_PASSWORD` in the project `.env` (keep **both**
pairs in the file) and run `npm run db:seed`. Never use it to add a third
person or to remove anyone — that is §7's job.

## 8. Running migrations on the live site — the cheat sheet

**When:** whenever a merged PR added a file to `server/db/migrations/`.
Vercel redeploys the app by itself; the database is the one thing it can
never update by itself. Miss it and the site still loads — but the feature
the file adds answers 500.

**The one-time setup in §1 was `migrate + seed` with four `.env` lines.
This routine is just the migration — the `.env` holds ONE line and the
seed script is never run against production again.**

Same control room as §7:

```bash
# 1. Open the control room:
mkdir -p /tmp/cyo-prod-setup
cd /tmp/cyo-prod-setup
nano .env            # ONE line:  DATABASE_URL=<Neon DIRECT url>
                     # save: Ctrl+O, Enter  ·  exit: Ctrl+X

# 2. Run it (REPO = your project folder; keep the quotes around it):
REPO="/home/eagornyrah/Desktop/QUANTUM TOOLS/BMAD-METHOD/inventory-withNUXT-webapplication"
node "$REPO/scripts/migrate.mjs"

# 3. Confirm from any browser:  https://<your-site>/api/health  -> "ok": true

# 4. Lock up:
rm /tmp/cyo-prod-setup/.env
```

Reading the output — one line per migration file, oldest first:

```
skip    0001_init.sql (already applied)
skip    0002_digitization.sql (already applied)
…
applied 0007_login_attempts.sql
migrations complete
```

(You may also see a small multi-line `NOTICE … "schema_migrations" already
exists, skipping` block before these lines — **harmless noise**, the database
answering its own bookkeeping question. Judge the run only by the
`skip`/`applied` lines and the final word.)

- `skip` = already on the database; nothing was touched.
- `applied` = this run added it. Newer than the last run? Exactly the new
  files should say `applied`, everything older says `skip`.
- `migrations complete` = success. Anything else = it stopped at a bad
  file; nothing half-ran (each file applies in a single transaction), so
  fix the cause and simply run it again.

The five rules:

1. **DIRECT URL, never `-pooler`** (same as §7).
2. **Re-running is always safe** — applied files are skipped and no command
   here deletes data. When unsure, run it once more and read the output.
3. **Old files are sacred:** the tool remembers them by name, so an edited
   old file would NOT re-run. Any new change is always a NEW numbered file.
4. **Order:** merge the PR first (the file must exist in your checkout),
   then run §8. Vercel's own redeploy needs no waiting — our migrations are
   additive, so either finishes first without harm.
5. All migrations are applied to production as of 2026-12-17 — the owner
   ran §8 and `0007_login_attempts.sql` (the login flood guard) landed, so
   the guard is awake. The next §8 run is due only when a future PR adds
   `0008_….sql`.
