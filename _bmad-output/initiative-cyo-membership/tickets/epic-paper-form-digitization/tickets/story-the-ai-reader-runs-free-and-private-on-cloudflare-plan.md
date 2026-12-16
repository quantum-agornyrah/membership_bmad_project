---
title: 'Story 2.5 — The AI reader runs free and private on Cloudflare'
type: feature
ticket: '5'
created: '2026-12-15'
status: done
baseline_revision: '722f2dcd5858ae602cec057cbdee0e2df0b9fa2a'
route: 'full'
route_source: auto
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - _bmad-output/initiative-cyo-membership/tickets/epic-paper-form-digitization/arch-epic-paper-form-digitization/arch-epic-paper-form-digitization.md
  - server/utils/extraction.ts
  - server/api/digitizations/[id]/extract.post.ts
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E02-REQ-02, E02-REQ-09 (OKR-1); INV-1, INV-4, INV-5

**Problem:** The live AI read must be free, need no credit card, and never train on children's photos. The shipped Google path cannot meet all three (free tier may train; paid needs a card — owner declined both). The owner chose Cloudflare Workers AI (free 10k neurons/day, written no-training + no-retention commitment); the 2026-12-14 spike read the synthetic form with every field correct in 7.4 s via `@cf/meta/llama-4-scout-17b-16e-instruct`.

**Approach:** Vendor selection inside the existing adapter: `EXTRACTION_VENDOR=cloudflare|google` (default **google**, so story 2.4 semantics and verify-e02-s4 are untouched). The kill switch, daily cap, ≤4 MB re-check, 25 s timeout, `extracted_at` idempotence and `normalizeProposals` all stay exactly as they are and bind BOTH vendors; a new Cloudflare module becomes the only module that talks to Cloudflare.

## Boundaries & Constraints

**Always:** INV-1 — route gating and auth order unchanged. INV-4 — confirmed rows still refused (409) before any vendor call. INV-5 — scan bytes leave the server only through the adapter, in the one vendor request; nothing logged beyond status codes. Unknown vendor value → 503 config error, never a silent fallback to another vendor. Vendor `cloudflare` with missing `CF_ACCOUNT_ID`/`CF_API_TOKEN` → 503 with NO network call. Google remains the default vendor; the Google code path keeps byte-identical behavior. The five frozen `scripts/verify-*.sh` AND `scripts/verify-e02-s4.sh` stay green UNMODIFIED.

**Never:** no new npm dependencies (global `fetch` only); no use of `@cf/meta/llama-3.2-11b-vision-instruct` (agreement flow 500s) or of native `/ai/run/{model}` for chat+vision (silently ignores images → hallucination) or of moondream (empty results); never accept a vendor answer for the photo when the image part was not actually attached — zero scan bytes or empty mime is a hard error before any request, and an empty/non-JSON answer is a failure, never an empty success; no changes to extract.post.ts, confirm, the review page, the daily-cap query, or `normalizeProposals` rules; no real Cloudflare call from verify scripts; nothing in logs beyond status codes. Live enablement gates are unchanged (parish sign-off + live correction-rate check; 30% rule).

**Decisions (owner, 2026-12-14/15):** live vendor = Cloudflare Workers AI (free, no card, no training); Google paid declined, Gemini free tier rejected for training on children's data; the Google adapter stays as the gated-off alternative; one vendor per deployment, selected by env.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E02-REQ-02 | vendor=cloudflare, CF vars set, flag ON, photo | review opens | one CF call to `…/ai/v1/chat/completions` with the image attached as a data-URL part; proposals normalized + stored with `extracted_at`; corrections machinery (E02-REQ-09) unchanged | — |
| E02-REQ-02 | `EXTRACTION_VENDOR` unset/empty | review opens | Google path exactly as story 2.4 (s4 green) | — |
| E02-REQ-02 | `EXTRACTION_VENDOR=azure` | extract | 503 "not set up correctly"; no call | never a silent vendor fallback |
| E02-REQ-02 | vendor=cloudflare, `CF_ACCOUNT_ID` or `CF_API_TOKEN` empty | extract | 503, message names Cloudflare; NO network call; nothing stored | config error, not this photo's fault |
| INV-5 | CF 401/403 (bad token) | extract | 503 "not set up correctly" | setup problem |
| E02-REQ-02 | CF 429 (free quota spent) | extract | 429 today's-limit message; manual entry unaffected | — |
| E02-REQ-02 | timeout / DNS / CF 4xx-other / 5xx | extract | ≤25 s, 502, Try again re-calls (nothing stored on failure) | — |
| E02-REQ-02 | answer empty or contains no JSON object | extract | 502 "unreadable reply"; NEVER stored as a completed empty read | hallucination/empty-result trap |
| spike finding | scan has 0 bytes or mime empty | adapter call | hard error BEFORE any request — a photo-less question must never be sent | hard precondition |
| INV-1 | anonymous extract | no session | 401 | unchanged |
| Idempotence | `extracted_at` set, CF config missing | extract | 200 with stored proposals — short-circuit runs before any vendor work | — |
| Daily cap | ≥50 reads stored today (any vendor) | extract | 429 regardless of vendor | unchanged shared check |
| INV-4 | confirmed row | extract | 409 before any vendor call | unchanged |

</frozen-after-approval>

## Code Map

- `server/utils/extraction.ts` (EDIT) — shared adapter. Keep untouched: `extractionEnabled()`, `normalizeProposals()`, `enumValue`, `realDate`, `extractionsToday(tx)`, prompt/schema builders, `MAX_SCAN_BYTES`/`REQUEST_TIMEOUT_MS`/`DAILY_CALL_CAP`. Export `buildPrompt` (CF reuses the same prompt — it already demands the exact SECTIONS/ACTIVITIES strings). Add `extractionVendor()` ('' /google → 'google'; 'cloudflare' → 'cloudflare'; else 503). Refactor `extractProposals()` into shared preflight (4 MB re-check → vendor resolve → daily cap) then dispatch to a private `extractViaGoogle(scan, mime)` (the current fetch/parse code verbatim) or `extractViaCloudflare(scan, mime)`. Google ordering keeps key-check inside the Google branch (s4's 503-without-key unchanged).
- `server/utils/extraction-cloudflare.ts` (NEW) — the ONLY module that talks to Cloudflare. Exports `extractViaCloudflare(scan, mime)` and pure `parseJsonAnswer(text)` (fenced ```json blocks, leading prose, plain JSON → object; none → null). Endpoint `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/ai/v1/chat/completions` (NOT `ai/compat` — 404; NOT native `/ai/run` — ignores images). Bearer `CF_API_TOKEN`; body `{ model: CF_AI_MODEL || '@cf/meta/llama-4-scout-17b-16e-instruct', temperature: 0, max_tokens: 1024, messages: [{ role:'user', content:[{type:'text',text:buildPrompt()},{type:'image_url',image_url:{url:`data:${mime};base64,…`}}]}] }`, `AbortSignal.timeout(REQUEST_TIMEOUT_MS)`. Hard precondition first: `scan.byteLength === 0 || mime.trim() === ''` → 502. Missing config → 503 'The Cloudflare AI reader is not set up on this server' (the word Cloudflare lets verify-e02-s5 prove the CF path was taken). Map: fetch throw → 502 reach; 401/403 → 503 setup; 429 → 429 cap message; other !ok → 502; `choices[0].message.content` → `parseJsonAnswer` → null → 502 unreadable; else `normalizeProposals`.
- `server/api/digitizations/[id]/extract.post.ts` — DO NOT CHANGE (auth/switch/id/409/marker/cap call sites already vendor-neutral).
- `.env.example` (EDIT) — add `EXTRACTION_VENDOR=`, `CF_ACCOUNT_ID=`, `CF_API_TOKEN=`, `CF_AI_MODEL=` (names only) and refresh the stale "Google PAID tier" comment to the owner's Cloudflare decision + unchanged enablement gates.
- `scripts/verify-e02-s5.sh` (NEW) — see Verification. The five frozen scripts + s4 stay untouched.
- `server/utils/db.ts` — lazy pool, safe to import offline (proves the strip-types test below needs no DB).

## Tasks & Acceptance

**Execution:**
- [x] `server/utils/extraction.ts` — export `buildPrompt`; add `extractionVendor()`; split preflight/dispatch with `extractViaGoogle` verbatim — vendor-neutral caps, google path unchanged
- [x] `server/utils/extraction-cloudflare.ts` — new CF adapter per Code Map incl. hard image precondition and error map — only module reaching Cloudflare, hallucination traps fenced
- [x] `.env.example` — new names + comment refresh — secrets policy: names only
- [x] `scripts/verify-e02-s5.sh` — offline helper checks + gated e2e (Verification) — deterministic proof, no real CF call
- [x] Run full suite: five frozen scripts + s4 (server, flag ON, vendor unset) + s5 — no regression on story 2.4
- [x] LIVE proof (interactive, recorded values only): dev server `EXTRACTION_ENABLED=1 EXTRACTION_VENDOR=cloudflare` with real CF vars, dummy-form upload → headless-Chrome prefill check; record outcome in Implementation Notes — the spike already proved the endpoint; this proves the integration

**Acceptance Criteria:**
- E02-REQ-02: WHEN `EXTRACTION_VENDOR` is unset the system shall behave exactly as with story 2.4 (s4 script passes UNMODIFIED)
- E02-REQ-02: WHEN vendor=cloudflare with credentials set and flag ON the system shall complete at most one CF read per digitization and store normalized proposals with `extracted_at`
- E02-REQ-02: WHEN vendor=cloudflare and credentials are missing the system shall return 503 mentioning Cloudflare without any network call
- E02-REQ-02: WHEN the vendor value is unknown the system shall return 503 and call no vendor
- INV-5: the system shall talk to Cloudflare from exactly one module and log nothing beyond status codes
- OKR-1: the correction-rate machinery (E02-REQ-09) shall remain unmodified and green under both vendors

## Implementation Notes

Built 2026-12-15 at baseline `722f2dc` (vendor dispatch in `extractProposals`, `server/utils/extraction-cloudflare.ts` new, `.env.example` refreshed, `scripts/verify-e02-s5.sh` new).

**Verified here (offline-only environment — DB/dev server owned by the requester):**

- `bash scripts/verify-e02-s5.sh` PART 1 (offline helper checks): **17/17 PASS** on Node 22.23.5, zero network / zero DB / zero server. Covers the Design Notes cases (fenced/prose/plain JSON → object, garbage → null, empty-scan/blank-mime → 502 before any request, missing CF config → 503 naming Cloudflare, vendor resolve ''/` CLOUDFLARE `/`azure`) plus empty-answer ≠ empty-success, array-answer → null, `extractProposals` unknown-vendor 503 before any DB/vendor call, and `normalizeProposals`/`extractionEnabled` intact.
- PART 2 (gated e2e) **NOT run** — no dev server/DB in this environment (by design; the requester runs it). Same for the five frozen scripts + `verify-e02-s4.sh` and the live CF proof.
- `npm run typecheck` green (nuxi typecheck, exit 0).
- `git diff` touches only the four files in the Code Map (plus this plan's checkboxes); the five frozen scripts, `verify-e02-s4.sh`, `extract.post.ts`, confirm, the review page, the daily-cap query and `normalizeProposals` rules are unmodified.

**Offline-test deviation (mechanical, no behavior change):** plain `node --experimental-strip-types` cannot load the Nitro modules because their mutual imports are bundler-style extensionless (`./db`, `./numbers`), which Node ESM rejects (`ERR_MODULE_NOT_FOUND`). s5 PART 1 therefore registers a ~10-line resolve hook that retries those specifiers with `.ts` appended (the plan's "db.ts lazy pool" note still holds — the pool is never built, no `DATABASE_URL` needed). The s5 header states this.

**Google-order fix (review pass, 2026-12-15):** preflight now runs size → vendor → **key (google only)** → cap, restoring the baseline `722f2dc` order (size → key → cap) byte-identically — a key-less Google deployment keeps answering the 503 config error even on an over-cap day (frozen s4's read-failure checks accept only 502/503). The duplicated key check was removed from `extractViaGoogle` (it keeps reading the key for the header). Cloudflare adapter untouched. Pinned offline by an added s5 PART 1 check: `extractProposals` with vendor=google and no key must throw 503 BEFORE the cap query (offline a cap query would surface 500 — 503 proves the order).

**Pending (requester, server):** PART 2 of s5 (`EXTRACTION_ENABLED=1 EXTRACTION_VENDOR=cloudflare`, CF creds unset) and s4 + the five frozen scripts with `EXTRACTION_VENDOR` unset. Live-enablement gates unchanged (parish sign-off + correction-rate check; 30% rule) — the LIVE browser proof below is recorded only when the requester runs it.

**Requester extension (matrix audit, 2026-12-15):** s5 PART 1 gained a stubbed-`fetch` error-map section (CF 401/403→503, 429→429, 5xx→502, transport throw→502 "reach", JSON-less/empty/wrong-shape 200→502 unreadable, and a full success loop proving normalization end-to-end — dash-folded section, folded gender, off-enum activity dropped, fake date dropped) — 10 more offline checks, still zero real network. PART 2 gained the daily-cap row: 49 seeded read-marked fixtures + the seeded marker → a fresh upload's extract is 429 and stores nothing, while the completed read keeps returning stored proposals. `psqlq` gained `-q` (psql prints a command tag next to `RETURNING` rows even under `-tA`, which polluted the captured id list); the RETURNING capture is additionally filtered to numeric ids.

**s5 verified on a live server (2026-12-15):** `bash scripts/verify-e02-s5.sh` → **42 passed, 0 failed** (server started `EXTRACTION_ENABLED=1 EXTRACTION_VENDOR=cloudflare` with `CF_ACCOUNT_ID`/`CF_API_TOKEN` unset — PART 1 offline 26/26, PART 2 e2e 16/16: 401 anonymous, junk/>int4 id 400, metadata flag, 503 naming Cloudflare with nothing stored, seeded-marker short-circuit 200 twice byte-equal, daily-cap 429 on a fresh read while the completed read still returns stored proposals).

**LIVE Cloudflare browser proof (2026-12-15) — PASSED, recorded verbatim, real network:** dev server `EXTRACTION_ENABLED=1 EXTRACTION_VENDOR=cloudflare` with the owner's real `CF_ACCOUNT_ID`/`CF_API_TOKEN` from `.env`. Synthetic form only (`/tmp/opencode/dummy-form.png`, fictional "Ama Serwaa Mensah", not a real child).
- Direct `POST /api/digitizations/487/extract` → **HTTP 200 in 7.15 s**, proposals stored: `full_name "Ama Serwaa Mensah"`, `dob "2012-03-14"`, `gender "Female"`, `section "Infant Jesus (6–11)"`, `member_phone "0245571183"`, `home_address "Adenta Housing Down, Accra"`, `guardian_name "Comfort Mensah"`, `guardian_relationship "Mother"`, `guardian_phone "0209914402"`, `activities ["Choir","Drama"]`. Every legible field correct; blank fields stayed blank; section dash-folded to the canonical en-dash value.
- Headless-Chrome review screen for #487 (stored read) and #488 (**browser-triggered** live read) both mounted **pre-filled 9/9**, activity checkboxes Choir+Drama ticked, and the "AI reader filled in what it could — please check every field" strip shown. `psql` confirmed #488 `extracted_at` set once with `full_name "Ama Serwaa Mensah"` — one real read, stored, served back.
- Test rows #487/#488 removed after the proof (fixtures, not real records). The live-enablement gates are UNCHANGED: parish sign-off + a live real-handwriting correction-rate check (<30%) must pass before `EXTRACTION_ENABLED=1` ships ON.

**Full suite (2026-12-15, no story-2.4 regression):** flag-OFF server (`EXTRACTION_ENABLED=0 npm run dev`): `verify-e02-s1` 38/38, `verify-s1` 23/23, `verify-s2` 43/43, `verify-s3` 27/27, `verify-e03-s1` 52/52, `verify-e02-s4` 17/17 — exactly the counts recorded for story 2.4. Flag-ON no-key server (`EXTRACTION_ENABLED=1 GEMINI_API_KEY=`): s4 21/21 (its flag-ON branch, incl. the 503-without-key and 409-on-confirmed checks). Flag-ON cloudflare server: s5 42/42 (above).
**Suite convention discovered:** `verify-e02-s1`'s "review screen renders the blank form" check greps the SSR HTML, and since story 2.4 the form mounts only after the (client-side) extract settles — so the frozen suite runs against the flag-OFF server and s4's flag-ON branch runs separately, exactly as in story 2.4. Observed while proving this is pre-existing: with flag ON and no key, that e02-s1 check fails identically at the story-2.4 baseline — this story changed no page/route, verified by the untouched-files diff.

**Post-patch full re-verification (2026-12-15, after review findings 1+2):** Server flag-OFF: `verify-e02-s1` 38, `verify-s1` 23, `verify-s2` 43, `verify-s3` 27, `verify-e03-s1` 52, `verify-e02-s4` 17 — 0 failed. Server flag-ON, `GEMINI_API_KEY` empty, vendor unset (google default): s4 21/21 (flag-ON branch). Server flag-ON, `EXTRACTION_VENDOR=cloudflare`, CF creds unset: s5 **43/43** (offline 27 — incl. the new Google ordering pin: no-key must answer 503 before the cap query — plus e2e 16) and **s4 21/21 UNMODIFIED under the cloudflare vendor** (finding #4: the E02-REQ-09 correction machinery is now proven green under BOTH vendors). The live Cloudflare browser proof above was recorded on the pre-patch tree; the patch moved only the Google key check and cannot affect the CF path (CF ordering unchanged: vendor → cap → adapter preconditions), and s5's stubbed success loop re-proves the CF pipeline end-to-end post-patch.

**ENABLEMENT GATES — live status (2026-12-15):**
- (a) Owner decisions: DONE (Cloudflare free tier, no card, no-training — recorded in the 2.4 plan's Change Log).
- (b) **Parish sign-off: GIVEN 2026-12-15** — the owner reports the parish priest gave the okay for the AI reader to process members' form photos (process-only: Cloudflare reads and returns text, keeps nothing, trains on nothing; the secretary still reviews every field before saving). Recorded as reported (verbal, relayed by the owner); exact words to be appended if supplied.
- Deployed-site check (the owner, 2026-12-15): "discard check passed" — on the live Vercel site, discarding a scan took it off the pending list. Real-staff-on-real-site evidence toward Epic 02 acceptance.
- (c) Live real-handwriting correction-rate check (<30%, OKR-1): **PASSED — 2026-12-16, 19.6%.** Batch run on the local app (`EXTRACTION_ENABLED=1 EXTRACTION_VENDOR=cloudflare`, owner's real CF creds from `.env`) against real drive forms; the owner worked them honestly (no cherry-picking, different hands). Corrections counted from `digitizations.corrections` (proposed-then-changed only, per the OKR counter-metric); AI-blank fields the secretary filled are reported separately and NOT in the rate:
  | Form | Date | Proposed | Corrected | Rate |
  |---|---|---|---|---|
  | 554 (→member 367) | 12-15 | 16 | 5 | 31.3% |
  | 555 (→368) | 12-16 | 15 | 0 | 0% |
  | 556 (→369) | 12-16 | 20 | 0 | 0% |
  | 557 (→370) | 12-16 | 19 | 7 | 36.8% |
  | 559 (→371) | 12-16 | 22 | 6 | 27.3% |
  | **Total** | | **92** | **18** | **19.6%** |
  Missed (AI blank, secretary filled): 11 across the four 12-16 forms (2–3 each); zero proposed values cleared. Recurring corrected fields: `emergency_name` (all three corrected forms), `guardian_name` ×2, `dob` ×2, phone digits ×3. Pattern: neat handwriting → zero corrections; the rate concentrates in the hard forms, exactly the distribution the 30% rule assumes. **19.6% < 30% → gate (c) PASSED.**
- (d) Merge + deploy: **DONE** — PR #15 merged to `main` 2026-12-15 (`71f9e55`); the reader stays OFF in production until `EXTRACTION_ENABLED=1` is set there.

**Enablement runbook (only after (c) passes) — set these four in Vercel → Settings → Environment Variables:** `EXTRACTION_ENABLED=1`, `EXTRACTION_VENDOR=cloudflare`, `CF_ACCOUNT_ID`, `CF_API_TOKEN` (values from the owner's `.env`, never committed), then redeploy. Google path stays unused (`EXTRACTION_MODEL`/`GEMINI_API_KEY` not needed).

**Gate status 2026-12-16: (a) ✓ · (b) ✓ · (c) ✓ (19.6%) · (d) ✓ — all gates clear; awaiting the four Vercel variables from the owner.**

**ENABLED IN PRODUCTION 2026-12-16 (owner):** all four variables set on Vercel (`EXTRACTION_ENABLED=1`, `EXTRACTION_VENDOR=cloudflare`, `CF_ACCOUNT_ID`, `CF_API_TOKEN`); owner report verbatim: "is done and everything works on live now" — the AI reader is ON on the deployed site and working. Same day: docs/backup branch merged as PR #17 (`bb9ee30`) — today's 02:30 UTC run predated the merge, so the **first scan-excluded backup runs 2026-12-17 02:30 UTC**. Anonymous probes of `https://cyo-membership.vercel.app` (2026-12-16): `/login` 200, `/join` 200, `/api/members` unauthenticated 401 (INV-1 intact).

## Plan Change Log

- 2026-12-15 (build): none — implemented as planned; offline-test mechanism deviates mechanically as noted in Implementation Notes.
- 2026-12-15 (review pass 1, triage row 1+2 patch): `extractProposals` preflight gained the google key check BETWEEN vendor resolve and the daily-cap query (restores baseline size→key→cap, 503 wins over 429 on over-cap days); duplicate key check removed from `extractViaGoogle`; s5 PART 1 +1 pin check. No plan-intent change — correction of the build to the frozen "Google path byte-identical" constraint.

## Review Triage Log

Pass 1 (quick lens, 2026-12-15): 0 high / 2 medium / 1 low / 1 medium-unverified-style → grouped: 1 medium entry (patch), 1 medium verification gap (patch), 1 low rejected.

| # | Finding (loc + claim) | Verdict | Route | Evidence |
|---|----------------------|---------|-------|----------|
| 1+2 | `server/utils/extraction.ts` extractProposals preflight — daily-cap query runs before the Google key check, so an over-cap day with `GEMINI_API_KEY` missing answers 429 where story 2.4 answered 503, and frozen s4's 502|503 expectation would fail on an over-cap day | medium (real; grouped — one root cause: cap ahead of key check; concrete named harm = frozen s4 fragility + frozen "Google path byte-identical" breach) | patch | Verified against `git show 722f2dc:server/utils/extraction.ts` (baseline order size→key→cap) vs new code (size→vendor→cap→branch-internal key). Fixed by checking `GEMINI_API_KEY` in the preflight when vendor is google, before the cap query — restores baseline order for the Google path exactly; CF matrix rows unaffected. |
| 3 | `scripts/verify-e02-s5.sh` — 49 cap fixtures rely on the EXIT trap; a kill -9 leaves them and locks the daily cap to 429 until midnight | low — REJECTED | — (rejected) | Real but only reachable when the cleanup trap cannot fire (SIGKILL/session death); post-#1 s4 is immune (key check precedes the cap); self-heals at UTC midnight; the fix adds a guard mechanism, not a direct correction — rejection rule applies. |
| 4 | OKR-1 AC "correction machinery green under BOTH vendors" — s4's E02-REQ-09 checks were only run on default-vendor/flag-OFF servers | medium (real evidence gap; code itself verified vendor-neutral — no diff hunks in confirm/corrections) | patch (verification completion) | Run s4 UNMODIFIED against the cloudflare-vendor no-credentials server (its failed-read checks accept the CF 503) and record the count in Implementation Notes. |

Pass 1 outcome: #1+2 PATCHED (Google key check moved into the preflight before the cap query — baseline order restored; regression pinned offline in s5 PART 1) and #4 CLOSED (s4 UNMODIFIED passed 21/21 on the cloudflare-vendor no-credentials server). Full re-verification post-patch: 38+23+43+27+52+17 flag-OFF, s4 21/21 flag-ON no-key, s5 43/43, s4-CF 21/21 — all 0 failed (Implementation Notes). No intent_gap/bad_plan → no loopback.

## Design Notes

Vendor dispatch lives in `extractProposals` (shared preflight then one adapter call), NOT inside extract.post.ts — post already holds auth/idempotence/marker; caps stay counted once, by `extracted_at`, vendor-agnostic. Offline unit checks use `node --experimental-strip-types` (Node 22) on a temp `.ts` importing the pure helpers — `parseJsonAnswer('prefix … ```json {…} ```')` → object; garbage → null; `extractViaCloudflare(new Uint8Array(0), 'image/jpeg')` throws statusCode 502; `extractionVendor()` default/`' CLOUDFLARE '`→cloudflare/`'azure'`→503.

## Verification

**Commands:**
- `node --experimental-strip-types <tmp>/helpers.ts` (embedded in s5) -- expected: parse/precondition/vendor checks PASS, zero network
- `bash scripts/verify-e02-s5.sh` (server up with `EXTRACTION_ENABLED=1 EXTRACTION_VENDOR=cloudflare`, CF creds unset) -- expected: all PASS: 401 anonymous, junk id 400, flag true in metadata, extract 503 mentioning Cloudflare + nothing stored (psql), seeded-marker extract 200 stored proposals (short-circuit before vendor)
- `bash scripts/verify-e02-s4.sh` and the five frozen `verify-*.sh` (server, `EXTRACTION_VENDOR` unset) -- expected: unchanged counts (23/43/27/38/52/17 style) all green

**Manual checks (if no CLI):**
- Live browser proof (dummy data only): open a fresh dummy-form digitization with vendor=cloudflare → review screen mounts pre-filled; record the observed fields + timing in Implementation Notes verbatim (never invented).

## Acceptance

- 2026-12-16 — Accepted by the owner. Gate evidence on record: correction-rate batch PASSED 19.6% (18/92, 5 real forms, 2026-12-16, ticket note); parish sign-off 2026-12-15; deployed-site checks passed. Reader ships OFF-by-default (EXTRACTION_ENABLED kill switch). Status marked done.
