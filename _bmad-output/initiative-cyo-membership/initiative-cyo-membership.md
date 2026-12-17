---
type: initiative
title: CYO Membership
okrs: ["OKR-1", "OKR-2"]
sources:
  - _bmad-output/initiative-cyo-membership/prd-cyo-membership/prd-cyo-membership.md
  - _bmad-output/initiative-cyo-membership/prd-cyo-membership/CYO-FORM.jpg
  - _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/ux-system-cyo-ui-refresh.md
companions:
  - _bmad-output/initiative-cyo-membership/prd-cyo-membership/prd-cyo-membership.md
  - _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/ux-system-cyo-ui-refresh.md
status: in-progress
risk: medium
---

# CYO Membership

## Description

When this initiative completes, the two secretaries of St. John the Baptist Parish CYO (Catholic Youth Organization, Archdiocese of Cape Coast — Akweley, Kasoa) manage membership from a hosted web app instead of a pile of photographed paper forms: the ~15 forms from the membership drive are digitized and searchable, every member carries a sequential membership number, and new members can register online through a secretary approval step. The contract derives from the [initiative PRD](prd-cyo-membership/prd-cyo-membership.md) and the [CYO registration form](prd-cyo-membership/CYO-FORM.jpg).

## Outcome

The two secretaries find any member, their guardian, and their activities in the app in seconds instead of rummaging through scanned files, and the membership record stays complete, numbered, and trustworthy across drives.

## OKRs

Bands confirmed by the user 2026-12-10.

### OKR-1 — The secretary manages members from the app, not the paper pile

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Children |
| --- | --- | --- | --- | --- | --- | --- | --- |
| KR-1.1 | Time to find a member's contact by name or phone | Rummaging through files; unmeasured | Under 30s for any member | Under 10s, including filter by section or activity | One screen shows member, guardian and activities in under 10s | Time 5 real lookups after E01 ships; re-read per epic | E01 |
| KR-1.2 | Paper form to confirmed searchable record | Manual: form unread until opened | Under 5 min per form | Under 2 min, extraction pre-fills 80% or more of fields correctly | Under 1 min | Time 5 real drive forms during E02 | E02 |
| KR-1.3 | Online submission to approved member | No online path | Under 1 min of secretary time per approval | Under 30s | Same, and the applicant is told the outcome | Time 5 submissions during E03 | E03 |

Counter-metrics:

- Correction rate on extracted fields (keeps KR-1.2 honest): the share of fields a secretary changes in review. If it exceeds 30%, extraction is not pre-filling and E02 falls back to blank entry with the scan attached.
- Active members missing a usable contact (member phone or guardian phone) (keeps KR-1.1 honest): under 5% of active members.

### OKR-2 — The membership data is complete and trustworthy

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Children |
| --- | --- | --- | --- | --- | --- | --- | --- |
| KR-2.1 | Drive forms digitized | 0 of 15 | 15 of 15 within 2 weeks of E02 shipping | 15 of 15 within 1 week | Every future drive's forms digitized within 1 week | App count vs drive count | E02 |
| KR-2.2 | Membership number integrity | No numbers held in one place | Zero reused or missing numbers (INV-3) | Same, number visible on every record | Same, gapless series | App check at any time | E01, E03 |

## Capabilities

| ID | Capability / Workstream | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | Member registry: record, search, filter, manual add/edit, full-list export | E01 | OKR-1, OKR-2 |
| CAP-2 | Secretary access: login, internal-only pages | E01 | OKR-1 |
| CAP-3 | Paper form digitization: upload, review, confirm (extraction deferred to v2 — decision 2026-12-11) | E02 | OKR-1, OKR-2 |
| CAP-4 | Online registration and approval: public form, pending list, approve/reject | E03 | OKR-1, OKR-2 |

## Invariants

- **INV-1 — Members-only access:** The app shall require an authenticated secretary for every page except the public registration form.
- **INV-2 — Human-confirmed digitization:** The app shall not mark a scanned form confirmed until a secretary reviews and confirms its extracted fields.
- **INV-3 — Unique sequential numbers:** The app shall assign each approved member exactly one membership number from one sequential series without reusing or reassigning a number.
- **INV-4 — Source of record:** The app shall keep the original scan or online submission linked to the member record it produced.
- **INV-5 — Sensitive data stays internal:** IF member record data (including medical and guardian information) is requested, THEN the app shall serve it only to an authenticated secretary.

## Done when

- KR-1.1 at Good: after E01 ships, 5 real lookups each find a member's contact by name or phone in under 10s, including filter by section or activity.
- KR-1.2 at Passable: during E02, 5 real drive forms each become a confirmed searchable record in under 5 min of secretary time (Good band deferred to v2 with the extraction module — decision 2026-12-11).
- KR-1.3 at Good: during E03, 5 online submissions each become an approved member in under 30s of secretary time.
- KR-2.1 at Passable: 15 of 15 drive forms digitized within 2 weeks of E02 shipping.
- INV-3 holds throughout: zero reused or missing membership numbers, the number visible on every record (KR-2.2).
- The app is live at a hosted address and both secretaries work it from a phone and a laptop.

## Boundaries

- Non-goal: no desktop or mobile app — hosted responsive web only.
- Non-goal: no member or parent accounts or logins — strictly internal; only the two secretaries log in.
- Non-goal: no payments or billing of any kind.
- Non-goal: no notification to online applicants on approval or rejection in v1 — Later.
- Non-goal: no filtered-subset or DOCX export in v1 — full member list to PDF only.
- Non-goal: no multi-organization support, no audit logs, no member portal.
- Touch point: hosting (app, Postgres, file storage) — deploys and serves the app, stores scans; chosen before E01 deployment (OQ-3); owner: E01.
- Touch point: text extraction for handwritten forms — deferred to version 2 (decision 2026-12-11, arch-epic AD-4 triple gate); owner: E02.

## References

- prd — _bmad-output/initiative-cyo-membership/prd-cyo-membership/prd-cyo-membership.md (OKRs, Capabilities Matrix, Epic map, Invariants)
- source — _bmad-output/initiative-cyo-membership/prd-cyo-membership/CYO-FORM.jpg (registration form, sections A–H)

## Notes

- Decision: OKR bands confirmed by the user 2026-12-10 (KR-1.1 under 10s Good; KR-1.2 under 2 min with 80%+ pre-fill Good; KR-1.3 under 30s Good; KR-2.1 15 of 15 forms within 2 weeks Passable).
- Decision: a manual addition is an already-approved member and receives its membership number on save (user confirmed 2026-12-10).
- Decision: stack fixed 2026-12-10: Nuxt 3 + TypeScript, Pinia, Nitro + Postgres; hosted responsive web, no desktop or mobile app (AGENTS.md).
- Assumption: the member-list export is PDF-first in v1; DOCX and filtered-subset exports stay Later (proposed 2026-12-10, not yet confirmed).
- Open question: OQ-1 what a manual lookup costs today (time, missed follow-ups) — owner: user — needed before E01 story refinement.
- Decision: 2026-12-11 (user) text extraction for handwritten forms deferred to version 2 (E02 story 2.2 dropped; arch-epic AD-4 triple gate: manual-entry bottleneck + ≥ 100 forms/year + parish consent for process-only cloud OCR). KR-1.2 ships v1 at Passable; the Good band and OQ-2 settle with the v2 module.
- Open question: OQ-3 hosting provider and budget — owner: user, with Winston — needed before E01 deployment.
- Decision: 2026-12-10 member record deletion is a soft delete with restore: a secretary can bring a deleted member back, and the membership number is kept (OQ-4, user confirmed).
- Decision: 2026-12-11 (user) OQ-5 settled — a rejected online submission is marked rejected and kept, secretaries-only, approvable later; no applicant notification in v1 (E03 epic Notes carry the detail). OQ-6 settled — membership drives repeat at least annually.
- Open question: OQ-7 filtered-subset or DOCX export (rosters for events, editable lists) — owner: user — v2 consideration.
- Decision: 2026-12-11 (user) E04 "Polished interface" added as post-PRD scope — the UI polish deferred at story 1.3 (deferred-work.md), driven by the user's 7-point brief and the approved UX system `ux-system-cyo-ui-refresh` (DESIGN.md + EXPERIENCE.md + approved mock). Its one deliberate change to accepted behavior: the signature moves from typed-on-/join to drawn-on-secretary-forms.
