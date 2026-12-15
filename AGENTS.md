<!-- bmad:context -->
<!-- Verified 2026-12-10 against 6d0bf4d. Managed by bmad-project-context; edits inside this block are replaced on refresh. Keep anything you want preserved outside the markers. -->

## inventory-withNUXT-webapplication

Inventory management web application. Nuxt 3 + TypeScript, Pinia for client state, Nitro server + Postgres as the data layer. Planning artifacts and tickets live in `_bmad-output/`.

## Policy

- Never push to `main` directly; open a PR.
- Never commit real secret values: `.env` holds them and stays untracked, `.env.example` lists variable names only.

## Where things are

- Planning artifacts and tickets: `_bmad-output/`

## Running and verifying

- Node 22 with npm. Commands verified 2026-12-15.
- `npm run dev` — dev server at http://localhost:3000.
- `npm run build` / `npm run preview` — production build / serve it locally.
- `npm run typecheck` — strict TypeScript + vue-tsc (run on every story).
- `npm run db:migrate` / `npm run db:seed` — Postgres migrations / demo data.
- Postgres: Docker container `cyo-pg` — `docker start cyo-pg` (start Docker Desktop first if the daemon is down). The connection string lives in the untracked `.env` (`DATABASE_URL`).
- Verification suites — run against a **local** database only; 262 checks in total across eight suites:
  `bash scripts/verify-s1.sh`, `verify-s2.sh`, `verify-s3.sh` (E01),
  `verify-e02-s1.sh`, `verify-e02-s4.sh`, `verify-e02-s5.sh` (E02),
  `verify-e03-s1.sh` (E03). See the README for the per-suite map.

<!-- /bmad:context -->
