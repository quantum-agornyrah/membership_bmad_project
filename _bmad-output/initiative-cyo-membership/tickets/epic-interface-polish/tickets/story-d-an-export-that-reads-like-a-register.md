---
id: 4
type: story
title: "An export that reads like a register"
parent: epic-interface-polish
covers: [E04-REQ-12, E04-REQ-13]
okrs: [OKR-1]
invariants: [INV-1, INV-5]
context: ["server/api/members/export.get.ts", "public/cyo-logo.png"]
after: [3]
refined: true
hitl: true
risk: low
---

# An export that reads like a register

## Description

The PDF export is rebuilt to the DESIGN.md export template — logo and title header, a table whose column heads repeat on every page, nothing above 13pt, a "Total: N members" line, and the motto footer with page numbers — and the epic closes on its human step: the secretaries walk every page on phone and laptop, confirm the result, and one digitize and one approval are timed as courtesy re-times against the KR-1.2 and KR-1.3 bands.

## Requirements

- **E04-REQ-12 — Register-clean export:** The PDF export shall follow the DESIGN.md export template, with nothing above 13pt.
- **E04-REQ-13 (OKR-1) — Secretary walkthrough and re-times:** WHEN E04's live check runs, the secretaries shall walk every page on phone and laptop, and time one digitize and one approval, recording both.

The template fixes columns, repeating heads, the totals line, and the motto footer with page numbers; the two timings are recorded against the KR-1.2 and KR-1.3 bands.

## Invariants & Boundaries

- Binding invariants: `INV-1` (export stays secretaries-only), `INV-5` (export contents unchanged in substance — same member data the E01 export served; only layout changes).
- Must not change: WHO may export and WHICH members/fields the export contains (E01-REQ accepted: full active list with contacts); the E01 export verify-script's data assertions stay green — its layout assertions, if any, follow the new template.
- Template authority: DESIGN.md § PDF Export Template — A4 portrait, 40pt margins; logo 36pt left; title 13pt Helvetica-Bold deep green; sub-line parish · generated date · N members; heads 9pt bold white on CYO green `No. · Name · Section · Phone · Guardian · Activities`; body 8.5–9pt, 0.5pt row separators, alternating `#F6F8F6`; "Total: N members" last; footer every page: motto 7.5pt centered + `{i}/{n}` right. The roundel sits directly on the white page (allowed by the logo rule) at 36pt.
- Walkthrough is the epic's acceptance evidence — never invented: the record names who walked, on which devices, and the two timings with their bands.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-12 | Export the full register (enough members to spill to page 2) | Page header with logo/title/sub-line; head row repeats on page 2; nothing over 13pt; totals line; motto footer + {i}/{n} on both pages | Manual, PDF inspection |
| E04-REQ-12 (data kept) | Compare row contents to today's export | Same members and fields; row count matches "Total: N members" | CLI diff of row text |
| E04-REQ-12 (INV-1) | Request export unauthenticated | Rejected as today | Negative test |
| E04-REQ-13 (OKR-1) | Secretaries walk all pages (roster, member, new/edit, digitize, submissions, login) on phone AND laptop; then time 1 real digitize and 1 real approval | Walkthrough confirmed, noted per device; timings recorded against the KR-1.2 (<5 min) and KR-1.3 (<1 min) bands | Human, recorded in Notes |
| Regression | `scripts/verify-e01-*.sh` export assertions; `npx nuxi typecheck` | Green; clean | CLI |

Verify: Download the PDF — it reads like the mock's register page: repeating heads, quiet type, totals, motto footer; then the secretaries' walkthrough and the two re-time values sit in this file's Notes.

## References

- parent — _bmad-output/initiative-cyo-membership/tickets/epic-interface-polish/epic-interface-polish.md, section Requirements and OKRs
- design — _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/DESIGN.md, section PDF Export Template
- experience — _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/EXPERIENCE.md, section PDF Export
- precedent — _bmad-output/initiative-cyo-membership/tickets/epic-online-registration-approval/tickets/story-a-submission-becomes-a-member.md (Notes: how timing runs are recorded)

## Notes

- Human steps (hitl): the walkthrough and the courtesy re-times are recorded in this file's Notes exactly as the E01/E02/E03 runs were — real values, real devices, named runner. Re-times are courtesy checks that the refresh didn't slow the secretaries down; the formal KR evidence stays in the E02/E03 stories.
- pdfkit is already the server-side generator; `public/cyo-logo.png` is the logo source (36pt header use is within the logo rule — white page underneath).
- Evidence: deploy merge 01fc8a6 (PR #19); PDF = No./Name/Phone/Age/Guardian, bracketed phones, section groupings; owner reviewed the export on the localhost preview during the Dec 2026 rounds.
- 2026-12-16 — **Accepted by the owner** ("okay i have accepted the E04 and i have merged the improvements-pass-1 PR"); status marked done.
