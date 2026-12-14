---
type: epic
title: Paper form digitization
parent: initiative-cyo-membership
covers: ["CAP-3"]
okrs: ["OKR-1", "OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-4", "INV-5"]
sources:
  - _bmad-output/initiative-cyo-membership/prd-cyo-membership/prd-cyo-membership.md
companions:
  - _bmad-output/initiative-cyo-membership/prd-cyo-membership/prd-cyo-membership.md
after: ["epic-foundation-member-registry"]
refined: true
status: in-progress
risk: high
---

# Paper form digitization

## Description

A photographed paper form becomes a confirmed, searchable member record with the scan attached, in under 5 minutes of secretary time: the secretary uploads the scan, extraction proposes the fields, and a review screen confirms or corrects every field before the record is saved. Derives from the [initiative PRD](../../prd-cyo-membership/prd-cyo-membership.md) — Capabilities (CAP-3), Epic map (E02), Journey (UJ-1).

## Outcome

A secretary turns a real drive form into a searchable record in under 5 minutes, and all 15 drive forms are digitized within 2 weeks of shipping.

## OKRs

Rows this epic moves, verbatim from the initiative PRD's OKRs; stories settle at refinement.

### OKR-1 — The secretary manages members from the app, not the paper pile

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| KR-1.2 | Paper form to confirmed searchable record | Manual: form unread until opened | Under 5 min per form | Under 2 min, extraction pre-fills 80% or more of fields correctly | Under 1 min | Time 5 real drive forms during E02 | — |

### OKR-2 — The membership data is complete and trustworthy

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| KR-2.1 | Drive forms digitized | 0 of 15 | 15 of 15 within 2 weeks of E02 shipping | 15 of 15 within 1 week | Every future drive's forms digitized within 1 week | App count vs drive count | — |

Counter-metric: correction rate on extracted fields — IF it exceeds 30%, THEN extraction is not pre-filling and this epic falls back to blank entry with the scan attached.

## Invariants

- **INV-1 — Members-only access:** The app shall require an authenticated secretary for every page except the public registration form.
- **INV-2 — Human-confirmed digitization:** The app shall not mark a scanned form confirmed until a secretary reviews and confirms its extracted fields.
- **INV-3 — Unique sequential numbers:** The app shall assign each approved member exactly one membership number from one sequential series without reusing or reassigning a number.
- **INV-4 — Source of record:** The app shall keep the original scan or online submission linked to the member record it produced.
- **INV-5 — Sensitive data stays internal:** IF member record data (including medical and guardian information) is requested, THEN the app shall serve it only to an authenticated secretary.

## Requirements

- **E02-REQ-01 — Scan upload:** WHEN a secretary uploads a photographed paper form, the app shall store the scan and start a pending digitization.
- **E02-REQ-02 — Extraction proposals pre-fill (reinstated 2026-12-14 — story 4):** WHEN extraction proposes field values for a scan, the app shall pre-fill the review form with the proposals.
- **E02-REQ-03 — Unfilled fields stay blank:** IF no usable proposal exists for a field, THEN the app shall leave that field blank in review for manual entry.
- **E02-REQ-04 — Review corrects every field:** WHEN a secretary reviews a pending digitization, the app shall let the secretary correct every registration-form field (sections A–H) before confirming.
- **E02-REQ-05 — Confirm creates the member:** WHEN a secretary confirms a review, the app shall create an active member through E01's registry with the next number.
- **E02-REQ-06 — Pending stays out:** IF a digitization is not confirmed, THEN the app shall keep it out of the member list, search, and export.
- **E02-REQ-07 — Scan stays linked:** The app shall serve each digitized form's original scan, from the member record it produced, only to a signed-in secretary.
- **E02-REQ-08 (OKR-2) — Digitized count:** The app shall report the count of confirmed digitizations for the drive batch.
- **E02-REQ-09 (OKR-1) — Correction tracking (reinstated 2026-12-14 — story 4):** WHEN a secretary confirms a review with changed fields, the app shall record which fields changed against the extraction proposals.
- **E02-REQ-10 (OKR-1) — KR-1.2 timing:** WHEN E02's live check runs, the secretary shall record 5 real drive-form digitization timings against the KR-1.2 bands.
- **E02-REQ-11 — Discard a mistaken upload (added 2026-12-14 — story 3):** WHEN a secretary discards a pending (unconfirmed) digitization, the app shall delete that upload's scan and row so it no longer appears in the waiting-for-review list or any count, and shall refuse to discard a digitization already confirmed (INV-4's linked-scan rule stays intact).

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **S1** | A photographed form gets attached, entered, and confirmed into a numbered searchable member; the drive batch count grows | E02-REQ-01, E02-REQ-03, E02-REQ-04, E02-REQ-05, E02-REQ-06, E02-REQ-07, E02-REQ-08, E02-REQ-10 | INV-1, INV-2, INV-3, INV-4, INV-5 | OKR-1, OKR-2 |
| **S2** *(dropped from v1 — deferred to v2 per AD-4, 2026-12-11)* | Extraction reads the handwriting and pre-fills the review; changed fields are tracked against the 30% fallback rule | E02-REQ-02, E02-REQ-09 | INV-1, INV-2, INV-4, INV-5 | OKR-1 |
| **S3** *(added 2026-12-14 — story 3)* | A secretary discards a mistaken upload from the waiting-for-review list; the scan and its pending row are gone and no longer counted; confirmed digitizations are protected | E02-REQ-11 | INV-1, INV-2, INV-4, INV-5 | OKR-1 |
| **S4** *(added 2026-12-14 — story 4)* | Extraction (cloud vision) reads the handwriting and pre-fills the review, gated behind a switch that stays off until parish sign-off; changed fields are tracked against the 30% fallback rule | E02-REQ-02, E02-REQ-09 | INV-1, INV-2, INV-4, INV-5 | OKR-1 |

## Done when

- KR-1.2 at Passable: one real photographed form becomes a confirmed, searchable record in under 5 minutes of secretary time, with the scan attached.
- KR-2.1 at Passable: 15 of 15 drive forms digitized within 2 weeks of shipping.
- INV-2: no scanned form is marked confirmed without a secretary's review.
- INV-4: every confirmed record keeps its scan linked.

## Boundaries

- Non-goal: no online registration (E03), no member portal, no notification of digitization to anyone.
- Waits on epic-foundation-member-registry: the digitized member is created, numbered, and stored through E01's registry, login, and numbering (PRD UJ-1).
- Touch point: text extraction for handwritten forms — REOPENED 2026-12-14 (user, story 4): the owner decided to build the v2 module now with Google Gemini cloud vision, shipped behind a config switch that stays OFF until the parish signs off on member photos being read by a cloud AI service (AD-4 gate (c) honored at launch rather than at build; gates (a)/(b) waived by the owner's decision).

## References

- parent — _bmad-output/initiative-cyo-membership/initiative-cyo-membership.md, section Capabilities
- prd — _bmad-output/initiative-cyo-membership/prd-cyo-membership/prd-cyo-membership.md, sections Epic map (E02), Journeys (UJ-1), OKRs (KR-1.2, KR-2.1)
- source — _bmad-output/initiative-cyo-membership/prd-cyo-membership/CYO-FORM.jpg, registration form sections A–H

## Notes

- Decision: 2026-12-11 epic refined without a `prd-epic` (Sofia's gate call, user approved): the parent PRD settles UJ-1's flow, INV-2/INV-4 duties, the 15-form batch, the time bands, and the 30% correction-rate fallback; requirements above derive from it verbatim in scope.
- Decision: 2026-12-11 (user) slice approved as two ordered stories — S1 "The drive, digitized" (scan attached + manual entry + confirm: the PRD's blank-entry fallback path, which alone reaches KR-2.1 Passable and KR-1.2 Passable without any OCR) then S2 "The form reads itself" (extraction pre-fill + correction tracking for the Good band). Order chosen so the 2-week digitization deadline never waits on handwriting recognition.
- Decision: 2026-12-11 (user) OQ-2 (extraction approach/vendor) and the scan-storage contract are deferred to a fresh Winston (arch-epic) chat immediately before building S2 ("later"); S1 stays inside the app's own $0 stack (no third-party storage touching minors' data, PRD risk line).
- Decision: 2026-12-11 no `ux-epic` pass (user pattern from E01, now extended): the review screen reuses E01's member-form layout; visual styling rides the post-features polish pass in deferred-work.md.

- Dropped: 2026-12-11 story 2.2 "The form reads itself" (E02-REQ-02, E02-REQ-09) — deferred to version 2 per AD-4 (user decision 2026-12-11, "cut it out and focus on what we have now; the module could be added for version 2"). v1 ships drive digitization on 2.1's blank-entry path; the v2 module must build against 2.1's shipped seams (arch-epic, Story seam contracts), not around them.
- Reopened: 2026-12-14 (user) — extraction returns as story 4 "The form reads itself (v2)" covering E02-REQ-02 + E02-REQ-09 (closes the AD-4 deferral; drops the E02 trace gap). Decisions (user, 2026-12-14): vendor Google Gemini (replaces deferred OQ-2); build now but ship behind a config switch that stays OFF until explicit parish sign-off for member photos crossing the cloud-AI line (AD-4 gate (c) honored at launch); AD-4 gates (a)/(b) waived by the owner. Story 3 "A mistaken upload can go away" (E02-REQ-11, user request 2026-12-14) builds first. Epic re-opened `done → in-progress`.
- Decision: 2026-12-11 (user) extraction deferred to v2, triple-gated (arch-epic AD-4): reopen 2.2 only when (a) recorded KR-1.2 timings show manual entry is the bottleneck, (b) expected volume reaches ≥ 100 forms/year, and (c) the parish gives explicit sign-off for process-only cloud OCR of member photos. OQ-2 settles as "not in v1"; KR-1.2 ships v1 at Passable on the manual path — the Good band rides with the v2 module.
- Evidence (ticket 2.1, E02-REQ-01) **defect found & fixed mid-run**: 2026-12-11 — during the timing run the secretary found the Digitize screen only offered "Choose photo": the hidden file input declared `accept="image/jpeg,image/png,image/webp"`, and mobile browsers hide the camera for a MIME list. Fixed with two explicit buttons — **📷 Take photo** (`accept="image/*" capture="environment"`) and **Choose from gallery** (`accept="image/*"`) — upload, resize and validation paths untouched. Browser-verified in headless Chrome (real login): both buttons trigger their own inputs, and a real JPEG through the gallery path uploads and lands on the review screen (test pending row #15 deleted after the check); the camera chooser itself opening the camera is phone-verified (headless has no camera). Aids AI-E2-7: fewer taps per form.
- Decision: 2026-12-11 (user) **E02 accepted** — the retro's one flip artifact is in: KR-1.2 five-form median recorded below; per the retro, "KR-2.1's 15-form window closes on its own". KR-2.1 live measure at acceptance: ~6 of the ~15 drive forms digitized on prod by 2026-12-11 (the app count is the source of truth — "App count vs drive count"); the 2-week window runs to ~2026-12-25. E03 was independently accepted the same day, its gate never covered this epic (verified by search).
- Evidence (ticket 2.1, E02-REQ-10 / KR-1.2) **timing run COMPLETE**: 2026-12-11 — **5 real drive forms digitized end-to-end on the phone on the deployed site** (https://cyo-membership.vercel.app, after the camera/gallery fix shipped in PR #10): **3:40, 4:10, 2:55, 4:04, 5:40**. Sorted: 2:55, 3:40, **4:04**, 4:10, 5:40 → **median 4:04 → KR-1.2 Passable (under 5 min)**. Honest per-form note: 4 of 5 under the line; **1 form took 5:40, over it** — recorded as measured. All five became confirmed, searchable, numbered members with their scans attached.
- Evidence (ticket 2.1, E02-REQ-10 / KR-1.2) **partial run**: 2026-12-11 — production digitization revived and smoke-tested by the user after the `0002_digitization` migration was applied to prod the same day (photograph → enter → confirm → numbered member appears, live at https://cyo-membership.vercel.app). KR-1.2 timing run **underway: 3 of 5 required forms timed on the phone**: **3:40, 4:10, 2:55** — all under 5 min (inside the Passable band so far; interim median 3:40). Verdict stays **not accepted** until 2 more real drive forms are timed and the 5-form median is recorded (retro remedy honored: the obligation is carried here in the epic's Notes until a carrier ticket exists).
- Waits on epic-foundation-member-registry because: a confirmed form creates an active, numbered member through E01's registry.
