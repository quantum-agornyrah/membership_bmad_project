# How It All Fits — the CYO Membership system explained

*Written 2026-12-15 for the owner, who asked: "take me through how all of
these are aligned and how each works." Plain language throughout; every claim
points at the real files in this repo. Companion to `docs/JOURNEY.md` (the
story of how we got here) and `docs/DEPLOYMENT.md` (the operating manual).*

---

## 1. The whole system in one picture

Your web application is really **five things working together**:

```
                        ┌────────────────────────────────────────────┐
                        │                GITHUB                       │
                        │  the CODE lives here (this repository)     │
                        │  + the planning papers (_bmad-output/)     │
                        │  + the nightly backup runs here (Actions)  │
                        └──────────────┬─────────────────────────────┘
                          push to main │ auto-deploy (Vercel watches the repo)
                                       ▼
   ┌──────────┐   HTTPS request   ┌──────────────────────────────────┐
   │  PHONE / │ ─────────────────▶│  VERCEL  (hosts the running app) │
   │  LAPTOP  │                   │  your Nuxt app, as a "serverless" │
   └──────────┘ ◀─────────────────│  program that wakes per request  │
        ▲                         └───────┬──────────────┬───────────┘
        │  JSON answers                   │              │ (only when the
        │  (search results,               │              │  AI reader is on)
   ┌────┴────────────────────┐            ▼              ▼
   │      THE BROWSER        │    ┌──────────────┐ ┌─────────────────────┐
   │  runs the app's pages   │    │    NEON      │ │ CLOUDFLARE WORKERS  │
   │  (Vue pages in app/)    │    │  (Postgres in│ │ AI — reads one form │
   └─────────────────────────┘    │   the cloud) │ │ image, returns text │
                                  │  members,    │ │  — keeps nothing,   │
                                  │  scans,      │ │  trains on nothing  │
                                  │  numbers…    │ └─────────────────────┘
                                  └──────────────┘
```

The golden rule of the whole design: **the browser never talks to the
database, and never talks to the AI.** The browser only ever talks to *your
app* (on Vercel); your app talks to everything else. That's what keeps the
children's data private — there is no shortcut around the middleman.

## 2. Your "backend" — what Nuxt 3 actually is

A common confusion (you asked about the "backend framework"): **you don't
have two apps. You have one app with two halves, built by one framework.**

- **Nuxt 3** is a framework for building web apps with Vue. In this project
  it organizes the code into two folders:
  - `app/` — the **browser half**: the 10 pages (login, member list,
    digitize, join…), the shared header, the signature pad. This code is
    *shipped to each secretary's phone* and runs in their browser.
  - `server/` — the **server half**: 28 small "route handlers" under
    `server/api/` (login, member search, save, digitize, approve…) plus
    helper modules in `server/utils/` (the auth logic, the number series,
    the AI adapters). This code *runs on Vercel*, never on the phone.
- The trick that makes it feel like one app: Nuxt's **Nitro** engine turns
  `server/api/members.get.ts` automatically into the URL
  `GET /api/members` — the file path *is* the route. No separate "backend
  project" to maintain, no separate deployment.
- **Pinia** (`app/stores/auth.ts`) is the browser half's little memory: it
  remembers "this phone is logged in as {secretary}" between page changes so
  the app doesn't have to re-ask on every navigation.

**Where the real "thinking" happens:** on Vercel, in the `server/` half.
The browser sends plain questions ("search members for 'Kofi'"), the server
answers with plain JSON, the browser displays it.

## 3. How authentication works (login, in your own words)

There is no third-party login service (no Firebase, no Auth0). You built a
small, self-contained one in `server/utils/auth.ts`. Here is the whole
mechanism:

**The secretaries' passwords** — when the database was first set up, a seed
script (`scripts/seed.mjs`) wrote the two secretary accounts from the
`SECRETARY_1_*` / `SECRETARY_2_*` values (laptop-only, used once, never read
by the running app again). A password is **never stored** — instead each
secretary's row holds a *hash*: the password scrambled with **scrypt** plus a
random salt (stored as `salt:hash`). Scrambling is one-way: the server can
check "does this password produce that hash?" but can never read the
password back — not even you.

**Logging in** — the phone posts the name + password to
`POST /api/auth/login`. The server:

1. finds the secretary row,
2. scrambles the submitted password with *that row's* salt and compares it to
   the stored hash (using a comparison that can't be timed to cheat),
3. if it matches, creates a **session**: a small piece of data — just the
   secretary's id and a 12-hour expiry — that is **signed with
   `SESSION_SECRET`** (a long random string you generated; it exists only in
   Vercel's settings and your local `.env`).
4. That signed string travels back to the phone as a **cookie** named
   `cyo_session`.

**Every request after that** — the phone automatically sends the cookie back
along with every API call. Each protected route calls `requireAuth`, which:

- re-computes the signature with `SESSION_SECRET` — if *any* character of the
  cookie was tampered with, the signature won't match and the request is
  rejected (this is what makes the cookie **tamper-proof**: it's a signed
  note, like a stamped official letter; anyone can copy it, but they can't
  forge it without your stamp),
- checks the 12-hour expiry,
- loads the secretary from the database.

**Logout** just deletes the cookie. That's the entire system — which is
exactly the point: no third party ever sees your data, and the only secret
in play is one random string you control.

**The cookie's safety flags** (set in the same file): `httpOnly` (the
browser's own scripts can't read it — defense against script-theft),
`sameSite=lax` (a random website can't attach it to its requests — defense
against cross-site tricks), and `secure` on the live site (only ever travels
over HTTPS). The `secure` flag is switched on automatically because Vercel
tells the app "this request came in over HTTPS" (see §4).

**Honest limits** (tracked, not hidden): there's no password *reset* flow
(the two secretaries' passwords were set at seed time — a lost password
means a one-time re-seed), and no login *throttling* yet (improvements
item 9). With two known users and a login wall on everything, those are
accepted v1 limits.

## 4. Vercel — where the app runs

**What it is:** a hosting platform that runs your app for you. You never
touch a server.

**How it works in practice, for you:**

- **Auto-deploy.** Vercel watches the GitHub repository. The moment a PR is
  merged into `main`, Vercel builds the app and puts the new version live.
  That's why "you merge the PR" is the only deploy step — and why the
  database migrations, which Vercel *can't* do for you, had to be the manual
  half (the live-edit bug of 2026-12-15 was exactly this seam: new code
  deployed automatically, old database structure).
- **Serverless.** Your app isn't sitting on one always-on computer. Each
  request *wakes* your code, handles the request, and the code goes back to
  sleep. For two secretaries this is cheap and self-maintaining — no server
  to patch, no uptime to babysit. It does mean the app code can't hold
  long-lived connections (which is why the database connection is configured
  for "many short trips" — see §5).
- **HTTPS is automatic**, and Vercel adds a header saying "this request came
  in over HTTPS" — your app reads that header and marks the session cookie
  `secure` on the live site, while plain-HTTP localhost dev keeps working.
- **Environment variables** are how Vercel hands your app its secrets. You
  set exactly **two** in Vercel's dashboard (Settings → Environment
  Variables): `DATABASE_URL` (the Neon **pooled** address) and
  `SESSION_SECRET` (a different value from your local one). Nothing else
  belongs on Vercel — the Cloudflare keys stay off Vercel entirely in v1
  because the reader is off there until you enable it.

## 5. Neon — where the data lives

**What it is:** a Postgres database in the cloud. Postgres is the actual
database engine (the mature, open-source one); Neon is a company that runs
Postgres for you, serverlessly, with a free tier.

**Your data, concretely:** seven tables — `secretaries`, `members`,
`activities`, `member_activities`, `number_series` (the one-row table that
hands out CYO numbers), `digitizations` (form records, **including the scan
photos as raw bytes**), and `submissions`. That's the entire membership
record of the parish, in one place.

**The two connection strings** (this trips people up, so the distinction is
worth it):

- **Pooled** (the address contains `-pooler`): there's a queue-manager in
  front of the database (a "pool" — think of one door with a waiting queue
  instead of a private lift per visitor). The *running app* uses this: it
  makes many short queries from many phones, and the pool keeps them
  orderly. This is the `DATABASE_URL` on Vercel.
- **Direct** (no `-pooler`): a private, long-lived line straight to the
  database, for the *setup tools* — the migration script and the seed script
  need a few long connections, which the pool's queue dislikes. You only use
  it in a terminal, from your laptop, and in the nightly backup.

**Serverless behaviour worth knowing:** on the free tier, a database that's
been idle for a few minutes *goes to sleep*, and the first request after
that pays a small wake-up delay (a second or two). If the app ever feels
"slow the first time," that's usually Neon waking up — not a bug.

**Migrations are how the database grows.** `server/db/migrations/` holds six
numbered SQL files (the original tables, then digitizations, submissions,
signatures, extraction). `npm run db:migrate` applies any not-yet-applied
ones and remembers which are done (in a `schema_migrations` table), so it's
safe to rerun. The app code and the database structure are **two artifacts
that must be kept in step** — code deploys itself, migrations don't, and
that seam is now explicitly written in the runbook.

## 6. The local setup — the same app, a different address book

Your laptop runs an identical copy of the system, with **local stand-ins**:

| In production | On your laptop |
|---|---|
| Vercel runs the app | `npm run dev` runs it (http://localhost:3000) |
| Neon Postgres | a Docker container named `cyo-pg` (same Postgres version) |
| Vercel's `DATABASE_URL` = Neon pooled | `.env`'s `DATABASE_URL` = the Docker container |
| Vercel's `SESSION_SECRET` (value A) | `.env`'s `SESSION_SECRET` (value B — deliberately different) |
| Cloudflare keys (not set yet) | `.env` already has them, so you can test the reader |

That's why the same code behaves the same on both: **the only thing that
differs is the address book** (the `.env` file, which is never committed).
And it's why the live-edit bug of 2026-12-15 appeared on the live site but
not on localhost: the *code* was the same, the *database structure* was not.

## 7. The two side systems

**Cloudflare Workers AI** (the AI reader) — a third party, used only when
you turn the reader on. One module in the whole codebase
(`server/utils/extraction-cloudflare.ts`) can ever talk to it; it sends one
form image, receives one JSON answer, keeps nothing, trains on nothing
(written terms — the reason it beat the free Google tier, which *may*
train). Free tier: 10,000 "neurons" per day, far more than a drive needs.
Its two keys live in your laptop's `.env` only, until you decide to enable
the reader on the live site (then they go into Vercel's settings — the
enablement runbook is in the story-2.5 plan).

**GitHub Actions** (the nightly backup) — a job that runs every night at
02:30 UTC on GitHub's own computers: it connects to Neon with the *direct*
address (stored as a GitHub secret), makes a compressed database dump, and
keeps it as a 90-day rolling artifact. Since 2026-12-15 the dump excludes
the `digitizations` *data* — so the artifact holds the text registry, and
the children's photos never leave Neon. A failed run emails you (the
workflow doubles as the backup alarm).

## 8. A day in the life — one search, end to end

The secretary opens the app on her phone and searches "Kofi":

1. The phone asks Vercel for the members page. Vercel wakes the app, the app
   checks the `cyo_session` cookie (signed ✓, not expired ✓) and renders the
   page.
2. The page's JavaScript calls `GET /api/members?search=Kofi` — a plain
   question, with the same cookie.
3. On Vercel, `server/api/members.get.ts` runs: `requireAuth` re-verifies
   the cookie, then a short query goes through the **pool** to Neon.
4. Neon answers with matching member rows; the app shapes them into JSON;
   the phone draws the list. Total: well under a second once Neon is awake.

Every one of those steps sits inside *your* system's boundary. The database
and the AI never see the phone, and the phone never sees them.

## 9. A small glossary (the words that kept coming up)

| Word | In plain words |
|---|---|
| **Serverless** | "No server to keep." Code wakes per request, handles it, sleeps. You pay for requests, not idle machines. |
| **Environment variable** | A named setting a program reads at start ("where's the database?", "what's the signing stamp?"). Set per environment: laptop `.env`, Vercel dashboard, GitHub secrets. |
| **Cookie** | A small note the browser stores and sends back with every request. Yours is *signed*, so it can't be forged, and *httpOnly*, so scripts on the page can't read it. |
| **Hash (scrypt)** | A one-way scramble of the password. Checkable, not reversible — the server can verify a password without ever knowing it. |
| **Migration** | A numbered, one-way SQL change that grows the database. Applied in order, remembered, safe to rerun. |
| **Pooled connection** | One shared doorway with a queue in front of the database — fine for many short queries. |
| **Direct connection** | A private long line to the database — for the setup tools and the nightly backup. |
| **Artifact** | A file a GitHub Actions job keeps (here: the nightly backup, 90 days rolling). |
| **Auto-suspend** | Neon's free tier puts an idle database to sleep; the next query wakes it (small delay). |

## 10. Who holds what (the custody map)

| Place | What it holds | What it must NOT hold |
|---|---|---|
| **GitHub repo** (this folder) | The code, the planning papers, the test suites | Real secrets (`.env` is untracked — `.env.example` holds names only) |
| **Vercel** | The running app + 2 variables (`DATABASE_URL`, `SESSION_SECRET`) | Member data at rest, backups, Cloudflare keys (until enablement) |
| **Neon** | **All** the data, including the scan photos | — (it's the vault; the backup deliberately copies everything *except* the photos) |
| **Cloudflare** | Nothing — one image in, one answer out | Retained images, training data (written terms) |
| **GitHub Actions artifacts** | Nightly text-registry dumps (90 days) | Photos (excluded since 2026-12-15) |
| **Your laptop** | A full local copy of everything for development | Production secrets *except* what dev needs (the `.env` holds local values + the Cloudflare test keys) |

**The one-sentence summary:** GitHub holds the code, Vercel runs it, Neon
keeps the data, Cloudflare does odd jobs it forgets, GitHub Actions makes
the nightly copies — and the only bridge between all of it is a handful of
named settings you control.
