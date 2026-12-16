---
epic: epic-paper-form-digitization
date: 2026-12-11
verdict: accepted
criteria: declared
headless: false
---

# Retrospective — Paper form digitization

> Working document, filled phase by phase. `verdict` is set in Phase 4 and kept in sync with the Acceptance verdict section.

## Epic summary

**Epic:** [epic-paper-form-digitization](epic-paper-form-digitization.md) — Paper form digitization (E02), initiative `cyo-membership`. Covers CAP-3; OKR-1, OKR-2; INV-1..INV-5. Gated by, and built after, `epic-foundation-member-registry` (E01).

| Ticket | Ref | Title | Status | State |
| --- | --- | --- | --- | --- |
| S1 | 2.1 | The drive, digitized (entry; no story file) | done | done |
| S2 | 2.2 | The form reads itself (entry; no story file) | dropped | dropped |

All tickets finished (one built-and-done, one deliberately dropped); `pending_tickets` empty. The human accepted 2.1 and deferred 2.2 in the replan commit `e8e160b` ("replan(E02): accept 2.1 done, defer extraction (2.2) to v2 per AD-4"). The epic file carries **no epic-level acceptance note** (unlike E01).

Note: 2.1 is marked `refined: false` in the ticket rows although a full plan exists and was built — board-hygiene drift, recorded as found.

### Plan ranges (from `baseline_revision`, on HEAD's history)

| Ticket | Range | Commits | Note |
| --- | --- | --- | --- |
| 2.1 | `60e2b35..e8e160b` | 4: `f9612dc` feat (15 code files, +913/−51); `22286e7`, `ea2019a`, `e8e160b` docs/replan | recorded cut at `e8e160b` — HEAD later moved with E03 docs work (`a5762cd`), not part of this epic |
| 2.2 | none | 0 | dropped before planning: its plan file is a 5-line stub (`status: dropped`), no baseline — no commit or diff evidence, by design |

Per-file change volume captured via `git_evidence.py` (no merges, no binary revisions).

### Trace summary (`tickets.py trace`)

**`clean: false`** — `uncovered_ids: E02-REQ-02, E02-REQ-09`. Both belong to dropped ticket 2.2 and are deferred to v2 per AD-4 ([arch-epic §Invariants and decisions](arch-epic-paper-form-digitization/arch-epic-paper-form-digitization.md)); the epic titles mark them "(deferred to v2)" but the board was **not re-sliced or parked**, so trace keeps flagging them — the arch doc itself assigns that board change to the Product Owner. Otherwise clean: no dangling covers/invariants, OKR-1/OKR-2 mapped to 2.1, plan link present for 2.1.

### Evidence inventory

- **Epic file** — read in full; Requirements, Invariants, OKR rows, `Done when` all present → verdict criteria **declared**.
- **Entries** — `status`/`find` for 2.1–2.2 read. No story files exist for either ticket (`file: null`): the entries carry the full `description`/`verify`, and 2.2's entry carries the landing-contract note (`22286e7`). Inventory note, not a defect — the record is intact.
- **Trace report** — above.
- **Story files** — none exist for this epic (built from entry + plan directly); recorded as such.
- **Plans** — [2.1 plan](tickets/story-the-drive-digitized-plan.md) read in full (frozen block with I/O matrix and Never-list, Code Map, Implementation Notes empty but Build Notes at the end, Review Triage Log 7 findings, Design Notes, Verification). [2.2 plan](tickets/story-the-form-reads-itself-plan.md) is a dropped stub.
- **Diff ranges + commits** — measured above.
- **Run folders** — one: [arch-epic-paper-form-digitization.md](arch-epic-paper-form-digitization/arch-epic-paper-form-digitization.md) (`status: final`), read in full — story seam contracts, schema, state flows, AD-1..AD-4, open questions. `tickets.py` lists it as an **unadopted run** (not linked from the epic file) — recorded.
- **Companions** — the [initiative PRD](../../prd-cyo-membership/prd-cyo-membership.md); not opened — the epic restates everything it carries.
- **Previous retrospective** — [E01's retrospective](../epic-foundation-member-registry/epic-foundation-member-registry-retrospective.md), produced in this same run immediately before this one; its action items were routed hours earlier — follow-through is recorded below and can only be "too fresh to have landed" or checked against E02's commits.
- **Session logs** — not available to this run → dedicated process-lesson analysis **skipped**; the plan's Build Notes and triage log are the surviving process record.
- **Environment note** — during this retro the user committed `a5762cd` (E03 refinement), which swept the E01 retrospective working file at an intermediate state; HEAD moved mid-run and the 2.1 range was cut accordingly.
- **Referenced auxiliary** — [`deferred-work.md`](../../deferred-work.md) AD-4 entry read (the drop's tracking home).

## Findings

### Scrutiny: dropped ticket 2.2 "The form reads itself" (requested explicitly)

2.2 (OCR text extraction, E02-REQ-02 prefill + E02-REQ-09 search-with-scan) was dropped before planning and deferred to v2 per AD-4 (`ea2019a`, `e8e160b`). What the drop actually cost, item by item:

1. **KR-1.2 timing evidence — the one hard loss.** 2.2's entry was the only artifact scheduled to produce the per-field timing benchmark ("record per-field completion times over 5 forms" — the arch's own input to AD-4's gate (a): "median paper time shows manual entry is the bottleneck"). With the ticket dropped, the obligation passed to story 2.1's plan as an HITL task — which remains **unchecked** and no number exists anywhere. AD-4's gate (a) has no measurement path right now, and the epic's first Done-when criterion (under 5 minutes of secretary time) is unproven for the same reason. The drop was defensible for code scope; the evidence obligation evaporated with it. Remedy: re-file the benchmark as its own small ticket (owner: Sofia) — it is user time-study work, not dev work.
2. **E02-REQ-02 (prefill)** — v1 needs no prefill (a blank photographed form has nothing to prefill); the arch's v2 contract re-homes prefill at draft-record + registry (E03 surface, which exists). Structurally recovered downstream; only the v1 board row is uncovered.
3. **E02-REQ-09 (search returns records including the scan)** — deliberately false in v1 by the AD-4 privacy design (scans gated behind `/digitize` until gate opens); the requirement as literally worded belongs to post-gate v2. Parked, not lost.
4. **Board hygiene** — the epic titles mark both requirements "(deferred to v2)" but the tree was never re-sliced/parked, so `tickets.py trace` reports `clean: false` permanently until Sofia parks them. Recorded; assign at acceptance.

**Verdict on the drop:** sound for what it removed (no code was owed in v1); unsound in that nothing inherited its *measurement* duty. That is a planning-process lesson for E03+: **when dropping a ticket, re-file its verification obligations on a surviving carrier.**

### Aggregate views (cross-epic, this retro's own pass)

- **Duplication:** the verify-harness preamble is now four copies (`get_env`, port-wait loop, `check` helper, cookie-jar curl) with **three different isolation idioms** across them (tokenized-fixture deletes in s1/s2; snapshot-and-restore trap in s3; delete-created-ids trap in e02). `fmtDateTime` was copied from `members/[id]/index.vue` into `digitize/index.vue` verbatim (second copy; both share the R17 UTC-slice flaw from E01's retro). `createMemberInTx` extraction into `server/utils/registry.ts` was this epic actively *paying down* E01's duplication debt — recorded as a strength.
- **Server-handler idiom:** E2's five new handlers follow E1's conventions faithfully (`requireAuth` throws, no bespoke catch shapes; 401 client guard stays centralized in `plugins/auth.ts`). No new divergence found here — the earlier suspicion was checked and rejected.
- **Divergence that matters:** E2 records `digitizations.created_by` while E1's member mutations record no actor — the same dispute-evidence gap (E01 retro R15) now has a working in-repo pattern to copy.
- **Workflow gap found in review (not lens-sourced):** the confirm state machine has no discard path — neither spec nor implementation offers reject/delete for a bad upload (blurry, duplicate, wrong member), and the only delete in the whole codebase is the verify script's raw `psql DELETE` cleanup. Pending rows can only accumulate in the review queue. Medium.

### Code-lens findings (bmad-review on `60e2b35..e8e160b` code)

Lenses: adversarial (13), edge-case-hunter (3), verification-gap (9) — merged, deduplicated, **each surviving finding re-verified against source**. The lenses also correctly ignored the review harness's own bad hints (several referenced files that do not exist in this diff); nothing was fabricated. Reconciliations with the plan's own review triage (7 findings, 4 rejected) are marked.

| ID | Sev | Finding | Disposition | Sources |
|----|-----|---------|-------------|---------|
| V1 | high | **AD-1 is falsified by the diff**: scans now live in `digitizations.scan`, and the nightly `pg_dump` ships the whole database — minors' photographs — into GitHub artifacts, 90-day retention, unencrypted, while AD-1 states "Prevents: third-party storage of children's photos" (verified `arch-epic:122` vs `nightly-backup.yml:44`). No artifact — epic, plan, runbook, migration — acknowledges the backup path now carries photographs | **Decided 2026-12-11: exclude scans from dumps** (ADR-0003 amendment) → implementation AI-E2-5 | adversarial · `f9612dc` |
| V2 | high | No discard/reject path anywhere: wrong photo, duplicate, or withdrawn consent → row + scan are permanent, review queue grows unbounded (its query has no LIMIT); the verify script's raw `psql DELETE` is the de facto production deletion procedure. Also found independently in this retro's review | Fix now | adversarial + review-found · `f9612dc` |
| V3 | high | Confirm has no recovery path: a lost response or racing confirm yields 409 with **no payload and no client branch** — the copy says "Please try again" forever while the form A typed stays on screen as if nothing happened; invites a second upload+confirm of the same paper form (duplicate numbered member). The plan's triage #3 rejection ("review screen renders confirmed rows read-only") is undermined by its own premise: that read-only view comes from page-load metadata — exactly what both triggers make stale | Fix now | adversarial · `f9612dc` |
| V4 | high | `verify-e02-s1.sh` cleanup **hard-deletes a member and rewinds `number_series`** — the one operation INV-3 forbids — against whatever `.env` points at; DEPLOYMENT.md §1 walks the operator into a `.env` pointing at production Neon. Its own comment admits it mutates the series "so the gapless checks stay green". Also: `DIG_IDS` overwrites instead of appending (second upload case escapes cleanup); `psqlq` swallows stderr so half-failed cleanup reports success | Fix now (guard all four scripts) | adversarial · `f9612dc` |
| V5 | med | The 4 MB budget was reasoned against Vercel's request cap, never the **storage leg**: postgres.js serializes bytea as hex (2× bytes) in one query packet, and production uses the pooled PgBouncer URL (PgBouncer's default packet limit is 4 MB) — a ~3–4 MB scan may fail only in production, invisibly to every local run. Not reproducible here (no pooled URL in retro scope) — needs the measurement in AI-E2-6 | Measure now | adversarial · `f9612dc` |
| V6 | med | `cache-control: private, no-store` — the one code-level control keeping minors' photos out of shared caches (AD-1's rule's second half) — has **zero assertions** in the whole repo, while the script already captures the response headers and greps only content-type | Fix next | verification-gap · `f9612dc` |
| V7 | med | Audit half-present: `created_by` is written and never read by any route, page, or check; **who confirmed is not recorded at all**; the script asserts `form_data ? 'full_name'` (key presence) but never that stored answers equal what was POSTed | Fix next | adversarial + verification-gap · `f9612dc` |
| V8 | med | Schema does not encode the state machine: `confirmed_at`/`member_id` can disagree; `confirmed` is computed three ways (route, UI, queue filter); the unique index that is the real double-confirm backstop returns an unhandled raw 500 | Fix next | adversarial · `f9612dc` |
| V9 | med | No cheap size precheck: oversized bodies fully buffer before the cap check. The plan's triage rejected this on a true premise (h3 has no limit option) and a false conclusion ("streaming guard is the only fix") — a `content-length` header check is four lines; confirm's `readBody` is likewise uncapped | Fix now | adversarial (re-raises triage #1 with cheaper fix) · `f9612dc` |
| V10 | med | Server trusts declared MIME (client-controlled); no magic-byte check; and the smoke fixture asserts a **fake JPEG (SOI/EOI only) round-trips correctly** — enshrining the gap. Triage #2's rejection holds for XSS (CHECK limits served MIMEs) but not for data integrity: the deliverable is a photograph, the app cannot know it received one, and AD-4's v2 OCR would be contractually fed unvalidated bytes | Fix next | adversarial, edge · `f9612dc` |
| V11 | med | "JSON responses carry no scan bytes" is asserted nowhere; the metadata route returns a `{ ...d }` spread, so the most natural v2 refactor (widen the SELECT) starts shipping photos in routinely-fetched JSON silently | Fix next | verification-gap · `f9612dc` |
| V12 | med | The `FOR UPDATE` double-confirm serialization is claimed in comments and tested only **sequentially**; `verify-s1.sh` already contains the concurrent-firing pattern and it was not applied here. Drop the lock and all 38 checks still pass | Fix next | verification-gap · `f9612dc` |
| V13 | med | Page-level INV-1 unasserted for the two new pages: E01's script pins `302 → /login` for its own pages; E02's checks API 401s only — and E03's public form is precisely a future edit to that exception path | Fix next | verification-gap · `f9612dc` |
| V14 | med | `confirmedCount` counts confirmations, not live members: a soft-deleted digitized member still counts toward the KR-2.1 "app count vs drive count" evidence, and the deleted member's detail page keeps a working "View scan" card (verified: `v-if="m.digitizationId"` ignores `m.deleted`) | Fix next | adversarial · `f9612dc` |
| V15 | med | KR-1.2 timing: accepted with no recorded evidence (HITL task unchecked; no number anywhere). Triage #4's rejection stands as a *code* verdict; as an *acceptance* verdict the criterion is unproven — carried to the verdict section | Acceptance blocker | verification-gap · `e8e160b` |
| V16 | med | Browser upload pipeline (exercised by nothing — triage #5's rejection stands on cost but not on coverage): EXIF orientation depends on the engine baking it into `drawImage` (explicit `createImageBitmap({imageOrientation:'from-image'}) removes the dependency); full base64 intermediate doubles memory on exactly the cheap phones the runbook targets; PNG alpha flattens to **black** (no white fill); the client 4 MB check is dead code that blames the user; PNG/WebP are advertised in copy, CHECK, and allowlist but unreachable from the shipped client | Fix next (one rewrite) | adversarial ×2, edge · `f9612dc` |
| V17 | low | A failed multipart read is collapsed into "Attach a photo of the registration form" — tells a secretary with an attached photo to attach a photo, and bypasses the real 4 MB message | Fix now | edge · `f9612dc` |
| V18 | low | The export-invisibility check greps PDF text for lowercase `digitiz` case-sensitively: a literal leak labeled "Digitized" — or any id/timestamp leak — passes. Pin structure instead (before/after export texts equal) | Fix next | verification-gap · `f9612dc` |

**Strengths recorded** (the lenses found these and the retro confirms): the confirm transaction is genuinely sound (row lock → shared `createMemberInTx` → link, all one transaction — no crash-between window, no burned number on invalid confirm, no server-side duplicate path); `createMemberInTx` extraction actively paid down E01 debt; handler conventions followed E01's faithfully (checked, no new divergence); the verify script's rerun-safety (tokenized names + trap cleanup) is the best isolation idiom of the four scripts.

## Behavior verification

Ran at HEAD `e8e160b` (dev server + the local Postgres that E01's verification left running), after snapshotting the DB (`/tmp/opencode/cyo-pre-retro-e2.dump`) and restoring it to its exact prior state afterwards (10 members, `next=11`, 0 digitizations):

| Signal | Expected | Observed | Evidence | Result |
|--------|----------|----------|----------|--------|
| verify-e02-s1.sh (38 checks) | all pass | **38/38 PASS** | live run: upload→pending; /digitize gating (401/302 unauth); pending label `#PENDING`; pending invisible to members list, search, and export; confirm→200 with member number; confirmed appears as `CYO-NNNN`; reject leaves no member; bad mime (400), oversize (400), missing name (400) | PASS |
| Gating probes at this HEAD | staff-only | `/digitize` unauth → 302 `/login`; `/api/digitizations` GET/POST, `/scan` unauth → 401 | live curl probes | PASS |
| INV-2 — no confirm without review | structural | confirm exists only as an authenticated POST; a pending row never produces a member until it is called (proven by the script's own ordering: pending checks precede confirm) | code + script | PASS |
| INV-4 — confirmed keeps scan linked | structural | `member_id` set in the confirm transaction; `UNIQUE` index binds one member per digitization; no delete path exists for digitization rows; confirmed record's scan retrievable via `/scan` | code (`0002_digitization.sql`, `confirm.post.ts`) + script | PASS |
| KR-1.2 — under 5 minutes of secretary time | measured | **no timing evidence anywhere**: the plan's HITL task ("run 5-timing benchmark, record median in notes") is unchecked; ticket notes carry no number | absence of evidence | UNPROVEN |
| KR-2.1 — 15/15 drive forms in 2 weeks | outcome | window still open (shipped this month); no data yet | n/a — pending | PENDING |
| `npm run typecheck` at `e8e160b` | exit 0 | exit 0 | live run | PASS |
| KR-1.1 (OCR 8/10 fields) | — | not applicable to this epic's shipped code (2.2 dropped; AD-4 gate) | `ea2019a`, `e8e160b` | N/A |

**Machine read:** two Done-when criteria (KR-1.2 timing, KR-2.1) have no evidence at this HEAD; the invariant criteria pass. See Acceptance verdict.

## Previous-retro follow-through

The only previous retro is **E01's, produced hours earlier in this same run** — its action items post-date this epic's commits, so none could have landed in code. Checked anyway against E02's evidence for anything that was already owed:

- **AI-14 (shared `registry.ts`)** — *partially landed by E2's own initiative*, before the retro asked: `createMemberInTx` extracted so confirm cannot drift from add-member (recorded as a strength in Findings). Enums/contact-rule consolidation still open.
- **AI-8 (verify-all runner; deferred-work trigger fired)** — still open; E2's acceptance itself was hand-assembled from four scripts (the verification-gap lens flagged the same, VG-09). The e02 script also repeats E1's hygiene gaps the retro flagged before knowing they'd be copied: passwords in curl argv, no Neon guard — AI-12 should cover all four scripts.
- **E01 R17 (UTC-sliced timestamps)** — *copied*: `fmtDateTime` was duplicated verbatim into `digitize/index.vue`, flaw included. Follow-through lesson: duplicated code inherits duplicated bugs.
- **Deferred-work secure-cookie (closed)** — nothing in E2 reopened it; the scan route adds a *new* unasserted privacy control (see findings) rather than regressing a closed item.

## Action items

- [ ] **AI-E2-1** V2 discard: `DELETE /api/digitizations/[id]` (pending-only, 409 for confirmed) + Discard button with confirm + `LIMIT 50` on the queue query — owner: Amelia — now
- [ ] **AI-E2-2** V3 confirm recovery: 409 carries `{alreadyConfirmed, memberId}`; client branches on it (refresh → read-only card) and on transport loss ("check the list before retrying"); move the state check before validation — owner: Amelia — now
- [ ] **AI-E2-3** V4 + E01 AI-12: refuse non-local `DATABASE_URL` in **all four** verify scripts, fail loudly (`ON_ERROR_STOP`, no `2>/dev/null` in cleanup), accumulate `DIG_IDS`, and add a local-only warning to DEPLOYMENT.md §6 — owner: Amelia — now
- [ ] **AI-E2-4** V9 + V17: `content-length` precheck before `readMultipartFormData` and `readBody`; distinguish read-failure from no-file in the error copy — owner: Amelia — now
- [x] **AI-E2-5** V1 **decided 2026-12-11 (user): exclude scans from dumps.** Implement `--exclude-table-data=public.digitizations` in `nightly-backup.yml` and update AD-1, `docs/DEPLOYMENT.md` §4–§5, and the post-deploy checklist so the documented posture matches (photos stay in Neon; a disaster restore relinks members without scans — AI-E2-6/ADR-0003 record the accepted loss) — owner: Amelia — now — **DONE 2026-12-15**: flag shipped in `nightly-backup.yml`; DEPLOYMENT.md §3/§4/§5 updated (restore consequence, stale PG-17 client note → 18 per R2). Verified on the local DB by diffing two custom dumps (PG18 client): with the flag the TOC drops exactly the `digitizations` TABLE DATA entry; all other tables' data (members, secretaries, number_series, activities, member_activities, submissions, schema_migrations) and the full digitizations schema remain. AD-1 itself is superseded by the ADR-0003 amendment (the living decision record); the archived arch-epic text is left as-is.
- [ ] **AI-E2-6** V5 measurement: upload a real 2000px q0.8 JPEG (~2–4 MB) to the **deployed** site over the pooled URL; record `octet_length(scan)` and outcome; if it fails, lower `MAX_SCAN_BYTES` with the wire budget in the comment — owner: Amelia+Eagornyrah — now
- [x] **AI-E2-7** V15 **HITL timing run (acceptance blocker)**: 5 real forms on the deployed site from a phone, timed end-to-end; median recorded in ticket 2.1 notes; feeds AD-4 gate (a) — owner: Eagornyrah (secretaries) — **DONE 2026-12-11: 3:40, 4:10, 2:55, 4:04, 5:40; median 4:04 (Passable); recorded in the epic's Notes; E02 accepted same day. AD-4 gate (a) data point: manual entry does not look like the bottleneck at ~4 min/form — gate (a) stays closed for now.**
- [ ] **AI-E2-8** Verify-pack: assert `no-store` (V6); assert absence of `scan` key on the three JSON routes (V11); `/digitize` + `/digitize/:id` unauth 302 (V13); concurrent double-confirm mirroring `verify-s1.sh` (V12); `created_by IS NOT NULL` in the row predicate (V7); structural before/after export comparison replacing the `digitiz` needle (V18) — owner: Amelia — next
- [ ] **AI-E2-9** V16 pipeline rewrite: `createImageBitmap(file, {imageOrientation:'from-image'})`, white fill before encode, pre-decode `file.size` guard, honest copy ("resized in your browser, saved as JPEG"), narrow advertised MIMEs to `image/jpeg` (or keep the arms and test them) — owner: Amelia — next
- [ ] **AI-E2-10** V10: magic-byte sniff must equal declared MIME; `x-content-type-options: nosniff` on the scan route; replace the fake-JPEG fixture with a real decodable one and assert garbage-as-image is 400 — owner: Amelia — next
- [ ] **AI-E2-11** V7+V8+V14 schema/data pack: state CHECK (`confirmed_at` ⇔ `member_id`), `created_by NOT NULL`, add `confirmed_by`, map unique-index 23505 → 409, single `isConfirmed` definition, `confirmedCount` JOINs live members, hide the scan card when `deleted` — owner: Amelia — next
- [ ] **AI-E2-12** Board (Sofia): park E02-REQ-02/09 (or re-slice) so trace reports clean; set 2.1 `refined: true`; re-file the KR-1.2 timing benchmark as its own small carrier ticket so the obligation outlives any future drop; link the arch-epic run from the epic file — owner: Sofia — next
- [ ] **AI-E2-13** Shared: E01's AI-8 (verify-all runner), AI-14 (enum/`missingContact` consolidation), AI-15 (member audit trail — now backed by two epics' evidence) remain open; the `fmtDateTime` copy means fixing E01 R17 fixes both pages — see E01 retro

## Decision records

This epic **did** keep its decision trail — in the [arch-epic run doc](arch-epic-paper-form-digitization/arch-epic-paper-form-digitization.md) (`status: final`): AD-1 (scans server-side in Postgres bytea, served only via gated no-store route), AD-2 (pending rows outside `members` by structure, not filter), AD-3 (single-call `createDigitization`/confirm contract, replacing the arch v2 seam), AD-4 (defer text extraction to v2 behind three named gates) — each with alternatives and consequences. This is the practice E01 lacked (its three load-bearing decisions are retroactive ADR proposals in the E01 retro). Two notes:

- The arch-epic doc is an **unadopted run** in the ticket board (not linked from the epic file) — the decisions are real but only discoverable by someone who knows the folder exists. One-line board fix (owner: Sofia).
- **AD-4 gate (a) is currently unfed**: it consumes "recorded KR-1.2 timings" which no artifact contains (see 2.2 scrutiny, VG-02). The gate cannot ever be evaluated until the timing run happens — the deferral is sound but its own re-open mechanism is blocked by the same evidence gap.
- The three E01-retro ADRs (cookie auth, single-row numbering, free-tier hosting/backups) were **approved and written** at this retro's close; ADR-0003 carries the 2026-12-11 amendment (photographs excluded from backup dumps) that resolves V1's posture.

## Acceptance verdict

**Verdict: accepted** (flipped 2026-12-11 by the user once the one named artifact arrived; original machine verdict and reasoning kept below, in sync with the epic file's acceptance note).

**Addendum 2026-12-11 (later the same day):** the named artifact landed. After the prod `0002_digitization` migration revived the feature and the camera/gallery picker fix shipped (PR #10), the secretary digitized **5 real drive forms on the phone on the deployed site**: 3:40, 4:10, 2:55, 4:04, 5:40 → **median 4:04, inside the KR-1.2 Passable band** (4 of 5 forms under 5 minutes; 1 at 5:40 over it, recorded as measured). Full evidence in the epic file's Notes. KR-2.1's 15-form window keeps closing on its own as the drive pile goes through the app — per this retro's own ruling, it does not gate acceptance.

**Original verdict (kept): not accepted** (machine verdict kept; user confirmed 2026-12-11).

The build itself is sound: 38/38 live checks, typecheck clean, both invariant criteria hold, and the confirm transaction survived three hostile review lenses without a server-side defect. But two Done-when criteria are unevidenced, and one of them — **KR-1.2's under-5-minutes timing** — is not waiting on time, it is waiting on a 30-minute task the plan already assigned to itself and never ran (AI-E2-7). Epic 1's acceptance set the house standard: HITL evidence is recorded *before* the word "accepted" is written. Until the five timings are in ticket 2.1's notes (and KR-2.1's 15-form window closes on its own), the epic stays open. Flipping this verdict requires exactly one artifact: the recorded median.

## Open questions

- **Cloud-OCR consent line** (AD-4 gate (c), carried from the arch-epic, owner: user with the priest/parish): does process-only vendor OCR of a scan count as "reaching a third-party service" for minors' data? Until answered, version 2's extraction story cannot be planned — and note the KR-1.2 timing run (AI-E2-7) is the input that decides whether it is even *wanted* (gate (a)).
- **Photo retention after discard**: once the discard route ships (AI-E2-1), should discarding delete immediately or hold briefly? Parish dispute patterns ("undo!") argue for the simpler immediate delete with the paper original as ground truth; revisit at implementation, no decision needed now.
