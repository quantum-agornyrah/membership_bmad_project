# The Journey — CYO Membership App

*Written 2026-12-15. The full story of what this project started with, how it
was built, what was tested, what was learned, and how the app is designed
today. Plain language first, with the details where they matter.*

---

## 1. Why this project exists

The secretaries of St. John the Baptist Parish CYO (Catholic Youth Organization,
Archdiocese of Cape Coast — Akweley, Kasoa) kept their membership records as
**photographed paper registration forms** from the membership drive. About 15
forms. No database, no search.

- Finding one member's details meant opening scanned files one by one.
- There was no single source of truth for who is a member, their section, or
  their activities.
- New signups had no online path — paper forms waited in a pile.

**The two people who use the app** are the two secretaries. They log in, they
add and find members, they approve online registrations, they digitize paper
forms. The members (mostly minors) and their parents have **no accounts at all**
— that is a deliberate boundary, not an oversight.

## 2. How the work was done (the process)

The project was run with the **BMad method**: a set of specialist "agents"
(personas) that each own a stage, plus a paper trail that survives the
conversation.

| Role | Name | What they did in this project |
|---|---|---|
| Analyst | Mary | Turned the problem into a PRD (the "what and why" document) |
| Product Manager | John | Refined requirements into testable stories |
| Architect | Winston | Wrote the architecture designs (the "arch-epic" documents) and the decision records |
| Product Owner | Sofia | Cut epics into stories, ran the ticket board, recorded plans |
| Developer | Amelia | Built the code, story by story |
| UX Designer | Sally | Designed the visual system (the green "office" look, the parish roundel) |

Every story followed the same loop:

1. **Ticket** — a plain-English description of the outcome (`_bmad-output/.../tickets/*.md`)
2. **Plan** — the detailed build plan, EARS contract (IF/THEN requirements), a
   verification matrix, and — after the build — *Implementation Notes* that
   record what actually happened, verbatim, including timings and evidence
3. **Build** — one branch, one PR, reviewed before merging
4. **Verify** — automated checks (below) *and* human acceptance on the real app
5. **Record** — notes written verbatim; nothing invented, nothing smoothed over

**House rules that never changed:**

- Never push to `main` directly — everything went in as a PR, merged by the owner.
- Never commit real secrets — `.env` holds them and is untracked; `.env.example`
  lists variable *names* only.
- Real acceptance evidence only — timings and walkthroughs are measured with
  real forms and a real clock, recorded verbatim.

## 3. The road, step by step

### Day 0 — From idea to paper (2026-12-10)

The project started from a photo of the real CYO registration form
(`_bmad-output/.../prd-cyo-membership/CYO-FORM.jpg`, sections A–H) and a setup
conversation. Out of it came:

- **The PRD** — the problem, the users, the scope (in now / later / never),
  five invariants, and the success measures (OKRs).
- **The Initiative** — the overall goal, OKRs with passable/good/excellent
  bands (confirmed by the owner on 2026-12-10), and four capabilities:
  - **CAP-1** Member registry (add, search, filter, edit, export)
  - **CAP-2** Secretary access (login, internal-only pages)
  - **CAP-3** Paper form digitization (upload, review, confirm)
  - **CAP-4** Online registration and approval
- **The five invariants** — rules that never break:
  - INV-1 — Members-only access (secretary login for everything except the public form)
  - INV-2 — Human-confirmed digitization (a scan is never "confirmed" without a secretary's eyes)
  - INV-3 — Unique sequential membership numbers, never reused
  - INV-4 — The original scan/submission stays linked to the member it produced
  - INV-5 — Sensitive data (medical, guardian info) is served only to a logged-in secretary

The **OKRs** are the project's scoreboard:

| KR | Measure | Passable | Good |
|---|---|---|---|
| KR-1.1 | Time to find a member's contact | under 30s | under 10s incl. filters |
| KR-1.2 | Paper form → confirmed record | under 5 min | under 2 min, 80%+ auto-prefill |
| KR-1.3 | Online submission → approved member | under 1 min | under 30s |
| KR-2.1 | Drive forms digitized | 15/15 in 2 weeks | 15/15 in 1 week |
| KR-2.2 | Number integrity | zero reused/missing | gapless series, visible on every record |

One rule that shaped everything: **if the AI reads forms wrong more than 30%
of the time, extraction must fall back to manual entry** — the AI is a helper,
never a trust.

### Epic 1 — The foundation (member registry) — *accepted, done*

Three stories, built in order:

1. **"A secretary adds a member"** — login (scrypt-hashed passwords, signed
   session cookies), the full registration form (sections A–H), and the
   single-row number series that hands out CYO numbers without ever reusing
   one.
2. **"A secretary finds and fixes a member"** — search by name/phone, filter by
   section/activity/status, edit, and **soft delete with restore** (a deleted
   member can come back, and keeps their number).
3. **"The roster is exported and live"** — PDF export of the full member list,
   secure cookies over HTTPS, and the **deployment**: Vercel (free) for the
   app, Neon (free) for Postgres, nightly backups.

A real bug was found and fixed in this epic: the **age field broke every
member save** (a production bug, logged in the story notes, fixed, re-verified).

**What was measured:** after E01 shipped, 5 real lookups were timed on the
deployed site. All under 10 seconds → **KR-1.1 at Good**. The epic was
**accepted** with a written acceptance note, and a **retrospective** was run
(see §5) that found three latent issues (recorded, not all yet fixed):
a partial-update gap in the member edit endpoint, a race in the number-integrity
check, and the backup schedule never having fired on its own.

### Epic 2 — The paper forms (digitization) — *accepted, done (v1)*

The big epic. Its architecture design (the "arch-epic") made one key call:
**AI text extraction would be deferred to a v2**, behind a triple gate:
(a) proof that manual entry is the bottleneck, (b) volume ≥ 100 forms/year,
(c) explicit parish sign-off for processing children's photos in the cloud.

v1 shipped **"A drive is digitized"**: photograph a paper form → the browser
resizes and compresses it → upload → a review screen with every field →
Confirm → the member is saved **with the scan attached** (INV-4). Mistaken
uploads could initially not be removed — that became story 2.3 in v2.

**What was measured:** 5 real drive forms, entered manually on the deployed
site from a phone, timed end-to-end: **3:40, 4:10, 2:55, 4:04, 5:40 — median
4:04 → KR-1.2 at Passable**. Epic **accepted**.

The **E02 retrospective** was the project's most valuable moment. An
adversarial review of the actual diff found, among other things:

- **The nightly backup was shipping minors' photographs** into GitHub
  artifacts (90-day retention) — while the architecture claimed scans would
  never leave Neon. Decided the same day (ADR-0003 amendment, owner's call):
  backups **exclude the scans**; photos stay in Neon; in a disaster, members
  can be relinked to rescans. The workflow line itself shipped a few days
  later (2026-12-15 — `docs/IMPROVEMENTS.md` item 1, verified by diffing two
  dumps).
- A 4 MB wire-size risk on the production database connection (measured later
  with real uploads).
- Several smaller hardening items, all logged as action items (AI-E2-1…13).

Then the owner **reopened the epic for v2**, adding:

- **2.3 "A mistaken upload can go away"** — discard a pending scan (with a
  confirm step); a confirmed one is protected.
- **2.4 "The form reads itself"** — the AI reader: upload → the AI proposes
  every field → the secretary fixes → Confirm. Shipped **off by default**
  behind a config switch, on Google Gemini, with correction tracking
  (how many proposed fields the secretary had to change — the 30% honesty
  meter). A fix also landed so phones get **two clear buttons: Camera or
  Gallery** (they were merging confusingly).

### Epic 3 — Online registration and approval — *accepted, done*

One story: **"A submission becomes a member."** A public form (no login,
`/join`) mirrors the paper form; submissions land in a **pending list**; a
secretary reviews and **approves** (a CYO number is assigned and a member
record is born) or **rejects** (kept, marked, approvable later — no one is
notified in v1, that is "Later").

**What was measured:** 5 real submissions, secretary time timed:
**41s, 38s, 52s, 29s, 45s — median 41s → KR-1.3 at Passable**. A **human
walkthrough** of the whole flow was logged step by step. Epic **accepted**.

### Epic 4 — The polished interface — *built, acceptance evidence pending*

The app "looked raw" after the functional epics, so the owner commissioned a
proper design pass (a 7-point brief). Sally (UX) produced an approved design
system — green parish identity, the roundel logo, consistent type and spacing
(`_bmad-output/.../ux-system-cyo-ui-refresh/`) — and four stories shipped:

1. **4.1** — the new skin for every page (design tokens, shared header with a
   "pending" badge, the roundel as favicon, the login card)
2. **4.2** — the roster became a **real register**: paginated table, live
   member count, card layout on phones
3. **4.3** — the secretary **signs with a finger** on a drawing pad (the typed
   signature was dropped from the public form)
4. **4.4** — the PDF export **reads like a register page** (parish header,
   roundel, ruled columns)

All four merged (PRs #11–#14). Remaining: the two **timings** and the
final **walkthrough** on the deployed site — part of tomorrow's batch session.

### The AI vendor saga (the story behind story 2.5)

This is the decision with the most turns, kept in full in the 2.4/2.5 plans:

1. **Gemini free tier** — free, but Google may *train* on the images it sees.
   The photos are children's forms. **Rejected.**
2. **Gemini paid tier** — no-training, but costs money monthly and the owner
   has no credit card for it. **Rejected.** (Costs were bounded and recorded,
   then the door was closed.)
3. **Cloudflare Workers AI** — free tier (10,000 "neurons"/day, far above the
   ~15 forms a drive produces), **no training on inputs, no retention** in
   writing, no card. **Chosen.**

Story **2.5 "The AI reader runs free and private on Cloudflare"** built the
Cloudflare adapter behind a second switch (`EXTRACTION_VENDOR`): the Google
path stays byte-for-byte as shipped, Cloudflare is the new optional vendor.
A spike proved it reads a dummy form correctly in ~7 seconds; the build was
reviewed (two findings patched, one low-risk finding logged and rejected),
verified (43/43 checks, plus the frozen suites still green), and **merged as
PR #15 on 2026-12-15**.

### Live, today (2026-12-15)

- **Parish sign-off: GIVEN** (the owner reports the parish priest gave the
  okay; recorded verbatim in the 2.5 plan).
- On the live site: the **discard check passed** (a scan discarded, gone from
  the pending list — real acceptance evidence).
- **First real form through the Cloudflare reader:** 16 fields proposed, 5
  corrected by the secretary → **31% correction rate on one sample — a yellow
  light, not a verdict**. The member saved correctly (number assigned,
  guardian name right).
- **Batch complete (2026-12-16):** four more real forms worked honestly by
  the owner (different hands, no cherry-picking). Totals: **18 corrected of
  92 proposed = 19.6% — under the 30% line. Gate (c) PASSED.** Neat
  handwriting read at 0% corrections; the rate concentrates in the hard
  forms. All four enablement gates now clear; live enablement awaits the
  four Vercel variables (runbook in the 2.5 plan).

## 4. What the app can do today (the full feature list)

| Area | What works |
|---|---|
| **Access** | Secretary login/logout (2 accounts, full rights); everything internal is login-walled; the public `/join` form is the only open page; 12-hour signed sessions; cookies locked down (httpOnly, same-site, secure over HTTPS) |
| **Members** | Add a member with the full A–H form; search by name/phone; filter by section, activity, status; edit; soft delete + restore (number kept); member detail page with scan, activities, and drawn signature |
| **Numbers** | One CYO-NNNN series, gapless and never reused, visible on every record, with an integrity check page |
| **Digitization** | Photograph/upload (camera *and* gallery), in-browser resize/compress, pending queue, field-by-field review, discard a pending upload, confirm → member born with scan attached; **AI prefill (off by default, vendor-switchable: Gemini or Cloudflare) with correction tracking** |
| **Online** | Public registration form; pending list; approve (assigns number, creates member) / reject (kept, re-approvable) |
| **Export** | Full member list as a register-style PDF (parish header, roundel, ruled columns) |
| **Identity** | The parish roundel everywhere: header, favicon, PDFs; the approved green design system |
| **Ops** | Hosted on Vercel + Neon (free tiers); nightly pg_dump backups (scans excluded by design — ADR-0003 amendment, shipped 2026-12-15); deploy runbook in `docs/DEPLOYMENT.md` |

## 5. The tests — what "verified" means in this project

There is no single test framework; there is a **discipline**, with five layers:

1. **Frozen verification suites** — `scripts/verify-*.sh`, eight of them,
   **262 scripted checks** in total. Each one spins up the real app against a
   local Postgres and drives the real HTTP API: auth, validation, number
   integrity, soft delete/restore, the digitize flow, extraction error paths,
   the AI switch off *and* on, the vendor switch. The suites from earlier
   epics are frozen — a new story must not break an old one.
   - `verify-s1/s2/s3.sh` (E01: 32 + 45 + 28 checks)
   - `verify-e02-s1.sh` (digitize flow: 38)
   - `verify-e02-s4.sh` (extraction switch: 21, run both flag-off *and* with the Cloudflare vendor)
   - `verify-e02-s5.sh` (Cloudflare adapter: 43, offline with a stubbed vendor + live when creds exist)
   - `verify-e03-s1.sh` (online submission: 55)
2. **Typecheck** — `npm run typecheck` (strict TypeScript + vue-tsc) on every story.
3. **Human walkthroughs** — a real person drives the real UI step by step,
   and the session is logged verbatim (`_bmad-output/.../walkthrough-3-1-.../`).
4. **Timed measurements** — the OKR numbers above, all with real forms, a
   real clock, recorded verbatim in the plans.
5. **Retrospectives** — after each accepted epic, an independent review of the
   *actual diff* with adversarial, edge-case, and verification-gap lenses.
   Findings are graded, triaged (fixed / logged / rejected-with-reason), and
   carried as action items. This is how the "photos in the backup" problem
   was caught — by re-reading the code with fresh eyes, not by trusting that
   tests passing means everything is safe.

## 6. The design, as it stands today

**Stack (fixed on day 0):** Nuxt 3 + TypeScript · Pinia (client state) ·
Nitro server API · Postgres · Vercel + Neon hosting.

```
Browser (10 pages)
  /login / / /join /digitize /digitize/:id
  /members/new /members/:id /members/:id/edit
  /submissions /submissions/:id
        │  fetch
        ▼
Nitro API (28 routes under /api)
  auth · members · numbers · digitizations · submissions · export
        │
  server/utils
    auth.ts            scrypt + salted hashes, HMAC-signed session cookies
    numbers.ts         the single-row CYO series (INV-3)
    validation.ts      every form's rules in one place
    extraction.ts      the AI switch: vendor resolve, daily caps, error map
    extraction-cloudflare.ts   the Cloudflare Workers AI adapter (2.5)
        │
        ▼
Postgres — 7 tables
  secretaries · members · activities · member_activities
  number_series (one row) · digitizations (holds the scan) · submissions
```

**How a digitization flows today (with the reader on):**

1. Phone photographs the form → the browser resizes it to ≤1600px and
   compresses it to JPEG (nothing leaves the phone that doesn't need to).
2. Upload → a `digitizations` row, status *pending*, scan attached.
3. If the reader is on, the server asks the chosen vendor (Cloudflare) to
   read the image and propose every field. The AI is told to **never guess**:
   blank fields come back blank. Proposals are stored — and *only* the
   server ever talks to the vendor, so no key or photo ever touches the
   browser.
4. The secretary opens the review screen: every proposed field, editable,
   with the scan beside it. They fix what's wrong.
5. **Confirm** → validation runs, a CYO number is assigned, the member is
   saved, the scan stays linked (INV-4). Every field they changed is counted
   — that count *is* the 30% honesty meter.

**Feature switches (the AI is always off unless explicitly turned on):**

| Variable | Meaning | Default |
|---|---|---|
| `EXTRACTION_ENABLED` | master switch for the AI reader | off |
| `EXTRACTION_VENDOR` | `google` or `cloudflare` | google |
| `CF_ACCOUNT_ID` / `CF_API_TOKEN` | Cloudflare credentials (only the Cloudflare module reads them) | — |

**Privacy posture:** the reader is process-only (image in, text out); the
chosen vendor has written no-training/no-retention; the parish gave sign-off;
backups exclude the photos; and INV-2 means the AI never confirms anything on
its own.

## 7. Where everything lives

| What | Where |
|---|---|
| The PRD and the form photo | `_bmad-output/initiative-cyo-membership/prd-cyo-membership/` |
| Initiative, OKRs, invariants | `_bmad-output/initiative-cyo-membership/initiative-cyo-membership.md` |
| The ticket tree (epics → stories → plans) | `_bmad-output/initiative-cyo-membership/tickets/` |
| The design system + logo | `_bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/` |
| Retrospectives (the deep post-mortems) | `.../tickets/epic-*/epic-*-retrospective.md` |
| Deferred decisions, with their fates | `_bmad-output/initiative-cyo-membership/deferred-work.md` |
| Architecture decisions (ADR-0001…0003) | `docs/decisions/` |
| How to deploy and run backups | `docs/DEPLOYMENT.md` |
| The improvement wish-list | `docs/IMPROVEMENTS.md` |
| The test suites | `scripts/verify-*.sh` |
| Database shape | `server/db/migrations/0001…0006` |
| **This document** | `docs/JOURNEY.md` |

## 8. The numbers

| Measure | Value |
|---|---|
| Days from first idea to today | 5 (2026-12-10 → 12-15) |
| Git commits | 60 |
| Merged pull requests | 15 (never a direct push to `main`) |
| Epics | 4 (3 accepted-and-done, 1 built with final acceptance pending) |
| Stories built | 12 |
| Scripted verification checks | 262 across 8 suites — all green |
| Typecheck | strict, green on every merge |
| Retrospectives run | 2 (E01, E02) — every finding triaged, nothing hand-waved |
| Real-form timings recorded | 10 (KR-1.2: median 4:04 · KR-1.3: median 41s) |
| KR-1.1 | Good (all 5 lookups under 10s) |
| Live AI correction rate | 18/92 = 19.6% across 5 real forms (12-15/16) — **under the 30% line, gate passed** |
| Known open items | tracked, none hidden (see `docs/IMPROVEMENTS.md`) |

---

*The project's habit, in one sentence: nothing is "done" until it is built,
checked by a machine, accepted by a human on the real app, and written down
verbatim — and when a mistake is found, the mistake and the fix are written
down too.*
