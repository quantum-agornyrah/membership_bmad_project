---
id: 2
type: story
title: "The roster becomes a register"
parent: epic-interface-polish
covers: [E04-REQ-06, E04-REQ-07, E04-REQ-08, E04-REQ-09]
invariants: [INV-1, INV-5]
context: ["app/pages/index.vue", "app/assets/main.css", "server/api/members.get.ts"]
after: [1]
refined: true
hitl: false
risk: low
---

# The roster becomes a register

## Description

The member list becomes a real data table — Number pill (`CYO-NNNN`), Name, Contact, Section badge, tabular numerals — paginated at 20 per page, newest first, with a "1–20 of N" position readout and page controls, a live "N members" count beside the title, and stacked cards below 720px. Search and Section/Activity/Status filters keep today's server behavior and reset to page 1 on change.

## Requirements

- **E04-REQ-06 — Roster table:** The app shall list members in a data table: Number, Name, Contact, Section, with tabular numerals.
- **E04-REQ-07 — Pagination:** The roster shall paginate at 20 members per page, newest first, resetting to page 1 when a filter changes.
- **E04-REQ-08 — Member count:** The app shall show the listed members' count beside the roster title, live with active filters.
- **E04-REQ-09 — Phone layout:** BELOW 720px the app shall render each roster row as a stacked card, never scrolling sideways.

Design detail: Number renders as the `CYO-NNNN` pill (format per E01-REQ-03); the pager reads "1–20 of N" with numbered controls; stacked cards keep the same order and pagination; existing search and filter behavior is otherwise unchanged.

## Invariants & Boundaries

- Binding invariants: `INV-1` (roster stays behind the login), `INV-5` (no new data served — same fields the list endpoint already returns).
- Must not change: the member list/search server semantics accepted in E01 (search by name/phone, Section/Activity/Status filters, deleted exclusion, export contents) — pagination rides the existing query as page/pageSize parameters plus a total count; the row tap opens `members/[id]` exactly as today.
- Real `<table>` with `scope="col"` heads, one row = one link, keyboard Tab reaches each row; pager buttons ≥44px; live count announced via `aria-live="polite"`; loading shows 6 skeleton rows; no search match reads "No members match "{term}"." per EXPERIENCE.md state patterns.
- Infinite scroll is banned (EXPERIENCE.md interaction primitives).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-06 | Open the roster with seeded members | Table shows Number pill · Name · Contact · Section badge; digits align (tabular); row tap opens the member | Manual |
| E04-REQ-07 | Seed 23 members; open the roster; go to page 2 | Page 1: 20 rows newest first, "1–20 of 23"; page 2: 3 rows; ‹ disabled on page 1, › on the last | Manual + DB-seeded |
| E04-REQ-07 (behavior kept) | Search a name; change Section filter while on page 2 | Server-narrowed results, reset to page 1; same rows today's filters produce | Manual + existing list verify script |
| E04-REQ-08 | With filters active and cleared | "N members" beside the title matches the filtered total, live; empty search shows the no-match state | Manual |
| E04-REQ-09 | Open the roster at <720px (device emulation and a real phone) | Rows render as stacked cards, same order and pager; page never scrolls sideways | Manual, phone |
| Regression | `scripts/verify-e01-*.sh` list/search assertions; `npx nuxi typecheck` | Green; clean | CLI |

Verify: With 23 members seeded, page 1→2 pages exactly, the count line reads "23 members", searching narrows rows and count together and snaps back to page 1, a row tap opens the member, and on a phone the rows stack with no sideways scroll.

## References

- parent — _bmad-output/initiative-cyo-membership/tickets/epic-interface-polish/epic-interface-polish.md, section Requirements
- experience — _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/EXPERIENCE.md, sections Roster Table, State Patterns, Interaction Primitives, Responsive & Platform
- design — _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/DESIGN.md, section Components (data table, pagination, badges)
- mock — _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/mockups/ui-refresh-mock.html (approved roster card)

## Notes

- Plan note: pagination is client-visible but must be server-side (page/pageSize params on `GET /api/members` plus a total) so the count and "1–20 of N" are true for the whole register, not the loaded page.
- Newest first = today's default list order; if the current order differs, the story follows the contract (newest first) and says so in its plan — this is a deliberate roster default, not a regression (E01 accepted "each member's number visible", not an order).
- Evidence: deploy merge 01fc8a6 (PR #19); register pattern live on Members/Submissions/Birthdays incl. phone card stack, owner reviewed each round on localhost and asked for the fixes shipped in this branch; frozen matrix green on merged main
- 2026-12-16 — **Accepted by the owner** ("okay i have accepted the E04 and i have merged the improvements-pass-1 PR"); status marked done.
