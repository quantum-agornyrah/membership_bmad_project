---
id: 3
type: story
title: "The secretary signs with a finger"
parent: epic-interface-polish
covers: [E04-REQ-10, E04-REQ-11]
invariants: [INV-1, INV-2, INV-5]
context: ["app/components/MemberForm.vue", "app/pages/join.vue", "server/utils/validation.ts", "server/utils/registry.ts"]
after: [2]
refined: true
hitl: false
risk: medium
---

# The secretary signs with a finger

## Description

The four secretary forms — new member, edit, submission approval, digitize confirm — trade today's typed declaration field for a draw-with-finger signature pad: the drawing is stored with the record and shown on the member record, and saving without one is blocked with a field error. The public `/join` form drops the signature field entirely and the server accepts a submission without it — the epic's one deliberate change to accepted behavior (user decision 2026-12-11, inverting the original UX proposal).

## Requirements

- **E04-REQ-10 — Secretary signature pad:** The four secretary forms shall require a drawn signature and show it on the member record.
- **E04-REQ-11 — Public form drops signature:** The public registration form shall show no signature field and accept submissions without one.

The four forms are new member, edit, submission approval, and digitize confirm; the pad replaces today's typed declaration field, and the drawing is stored with the record.

## Invariants & Boundaries

- Binding invariants: `INV-1` (`/join` stays the only unauthenticated surface — dropping its signature field adds no new public behavior), `INV-2` (digitize confirm still runs only after secretary review — the pad is added evidence, not a replacement of the review gate), `INV-5` (signature images are member data: served only to a signed-in secretary, through the same auth as the member record).
- Must not change: the approval state machine and one-member-per-submission guard (E03); the digitize confirm path through `createMemberInTx` (E02); E01 numbering; every other field of the A–H form.
- The swap touches accepted E02/E03 behavior on purpose — the ONLY place this epic may change accepted behavior. The five verify scripts must stay green with exactly one exception: the assertion that `/join` requires a signature is updated to assert the new rule (submit succeeds without one).
- Pad behavior (EXPERIENCE.md): touch-draw must not scroll the page (`touch-action: none`); Clear empties; empty pad on save → "Draw the signature before saving." with the pad border flashing red, no submit; drawing outside the pad never hijacks page scroll.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-10 | Add a member from a phone: draw on the pad, save | Member saved; the drawing shows on the member record; reload — still there | Manual, phone + DB check |
| E04-REQ-10 | Try to save new/edit/approve/confirm with an empty pad | "Draw the signature before saving."; pad border flashes; nothing submitted | Negative test |
| E04-REQ-10 | Approve a submission drawn-signed; confirm a digitization drawn-signed | Member created as before (number, section, scan link); signature stored with the record and shown | Manual + existing E02/E03 verify scripts |
| E04-REQ-11 (INV-1) | Open /join | No signature field anywhere in the form or markup | Manual + grep |
| E04-REQ-11 | Submit /join anonymously with no signature | Success receipt; row lands pending exactly as before | Negative test (updated script assertion) |
| E04-REQ-11 (regression) | Run all five `scripts/verify-*.sh` | Green — with only the /join signature assertion updated for the new rule | CLI |
| INV-5 | Anonymous request for the stored signature bytes | 401 / redirect; nothing served | Negative test |
| Quality gate | `npx nuxi typecheck`; drawing on the pad while scrolling the page | Clean; page does not scroll while stroking inside the pad | CLI + manual, phone |

Verify: Draw a signature approving a submission on a phone — it lands numbered and its record shows the drawing; new/edit/confirm all block an empty pad; /join has no signature field and still submits; the five verify scripts are green with the single updated assertion.

## References

- parent — _bmad-output/initiative-cyo-membership/tickets/epic-interface-polish/epic-interface-polish.md, section Requirements and Notes (signature-swap decision)
- experience — _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/EXPERIENCE.md, sections Component Patterns (signature pad), State Patterns, Key Flows (Flow 2)
- design — _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/DESIGN.md, section Components (signature pad)
- ux — _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/ux-system-cyo-ui-refresh.md, section Open questions (OQ-UI-1 — storage shape is this story's plan decision)

## Notes

- Risk note: the only medium-risk story in the epic because it touches accepted E02/E03 flows and the server-side requirement (`server/utils/validation.ts` rejects a missing declaration today; `members.declared_by text NOT NULL`, migration 0001). Guard: the five verify scripts, one changed assertion only.
- Plan must settle OQ-UI-1 (storage shape) before coding — e.g. signature PNG (dataURL-captured canvas) stored as bytea like E02's scans precedent, new migration; `declared_by NOT NULL` satisfied by an auto-derived "signed by {secretary name}" the server writes. Keep it inside the story; escalate to a Winston seam only if the schema decision outgrows it.
- `/join` server path: submissions already store the applicant's typed name; the declaration requirement simply leaves the public validation — no data deleted, nothing historical rewritten.
- Evidence: deploy merge 01fc8a6 (PR #19); finger pad on the four secretary forms, /join declaration requirement removed; frozen matrix green on merged main (no migration)
- 2026-12-16 — **Accepted by the owner** ("okay i have accepted the E04 and i have merged the improvements-pass-1 PR"); status marked done.
