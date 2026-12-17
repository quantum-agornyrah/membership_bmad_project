# CYO Membership

A hosted, responsive web app for the two secretaries of St. John the Baptist
Parish CYO (Archdiocese of Cape Coast — Akweley, Kasoa). It replaces the pile
of photographed paper registration forms with a searchable, numbered member
registry, paper-form digitization (with an opt-in AI reader), and online
registration with secretary approval.

The full story of the project — process, tests, decisions, design — is in
[`docs/JOURNEY.md`](docs/JOURNEY.md).

## Stack

- **Nuxt 3 + TypeScript** (strict), app source in `app/`
- **Pinia** for client state
- **Nitro** server API in `server/`
- **Postgres** (`postgres.js`) — schema in `server/db/migrations/`
- **pdfkit** for the register-style PDF export
- Hosted: Vercel (app) + Neon (Postgres), free tiers

## Running locally

Node 22, npm.

```bash
# 1. database (Docker container named cyo-pg; start it if the daemon is down)
docker start cyo-pg

# 2. environment — names only in .env.example; values live in .env (never committed)
cp .env.example .env   # then fill in the real values

# 3. dependencies
npm install

# 4. schema + demo data
npm run db:migrate
npm run db:seed        # optional: demo secretaries/members

# 5. the app
npm run dev            # http://localhost:3000
```

Other commands:

```bash
npm run build          # production build
npm run preview        # serve the production build locally
npm run typecheck      # strict TypeScript + vue-tsc
```

### Environment variables

See `.env.example` for the full list (names only). The AI reader is
**off by default** and only runs when both of these are set:

```
EXTRACTION_ENABLED=1
EXTRACTION_VENDOR=cloudflare   # or google
```

## Verification suites

Eight frozen suites drive the real app over HTTP against a local Postgres —
**262 checks** in total. Each prints PASS/FAIL per check:

```bash
bash scripts/verify-s1.sh        # E01: registry core (32)
bash scripts/verify-s2.sh        # E01: search/edit/soft-delete (45)
bash scripts/verify-s3.sh        # E01: export + deployment (28)
bash scripts/verify-e02-s1.sh    # digitize flow (38)
bash scripts/verify-e02-s4.sh    # extraction switch, flag OFF (21)
bash scripts/verify-e02-s5.sh    # Cloudflare adapter (43)
bash scripts/verify-e03-s1.sh    # online submission (55)
```

The suites create and clean up their own fixture rows. **Run them against a
local database only.**

## Deployment and backups

`docs/DEPLOYMENT.md` covers Vercel/Neon deployment, the nightly `pg_dump`
backup workflow (scans are excluded by design), and the post-deploy
checklist. **Adding, removing, renaming secretaries or changing their
passwords: §7 of that file — copy-paste commands, nothing to memorise.
A merged PR changed the database? Apply it to the live site: §8.**

## House rules

- Never push to `main` directly — open a PR; the owner merges.
- Never commit real secrets — `.env` is untracked; `.env.example` holds names only.
- Real acceptance evidence only — timings and walkthroughs are measured with
  real forms, recorded verbatim.

## Documentation map

| Document | What it is |
|---|---|
| [`docs/JOURNEY.md`](docs/JOURNEY.md) | The whole project story: process, timeline, tests, design |
| [`docs/IMPROVEMENTS.md`](docs/IMPROVEMENTS.md) | The improvement wish-list, prioritized |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Deployment runbook + backups + secretary accounts (§7) + live migrations (§8) |
| [`docs/decisions/`](docs/decisions/) | Architecture decision records (ADR-0001…0003) |
| `_bmad-output/` | Planning artifacts: PRD, initiative, epics, stories, plans, retrospectives |
