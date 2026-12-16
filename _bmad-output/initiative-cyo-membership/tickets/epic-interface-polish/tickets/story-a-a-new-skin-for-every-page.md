---
id: 1
type: story
title: "A new skin for every page"
parent: epic-interface-polish
covers: [E04-REQ-01, E04-REQ-02, E04-REQ-03, E04-REQ-04, E04-REQ-05]
invariants: [INV-1, INV-5]
context: ["app/assets/main.css", "app/app.vue", "app/pages/login.vue"]
refined: true
hitl: false
risk: low
---

# A new skin for every page

## Description

The DESIGN.md token layer replaces today's ad-hoc CSS: one shared green header — roundel chip and wordmark, gold-underlined active nav, pending-submissions gold chip — appears on every signed-in page, the roundel becomes the favicon, and login is rebuilt as the approved centered card with a show/hide password eye. No page's behavior changes: this story lays the foundation skin every later E04 story paints with.

## Requirements

- **E04-REQ-01 — Token skin:** The app shall draw every page's colors, type, and shape from the DESIGN.md token set.
- **E04-REQ-02 — Shared header:** The app shall show the same green header — logo chip, wordmark, nav, Sign out — on every signed-in page.
- **E04-REQ-03 — Logo rule and favicon:** The app shall show the roundel only on white chips at 32px or larger, and as the browser-tab favicon.
- **E04-REQ-04 — Pending count chip:** WHILE pending submissions exist, the app shall show their count in a gold chip kept current on the Submissions nav item.
- **E04-REQ-05 — Login card:** The app shall present login as the approved centered card with a password eye toggle.

Design detail: green dominant, white resting, gold under 5%, no stray one-off styles (REQ-01); active nav gold-underlined, secretary name at right (REQ-02); eye reveals and hides the password without losing the caret (REQ-05); all per DESIGN.md and EXPERIENCE.md.

## Invariants & Boundaries

- Binding invariants: `INV-1` (the login gate is untouched — nav items, pending chip, and sign-out render only for a signed-in secretary; `/join` and `/login` keep today's unauthenticated access), `INV-5` (the pending-count is a count only — no submission data crosses the gate).
- Must not change: any page's data fetching, routing, or submit behavior; `plugins/auth.ts` and the auth endpoints; the verify scripts' asserted behavior (they may need CSS-selector-free assertions if they pin old markup — behavior stays, markup follows the design).
- `/join` shows the header as brand chrome only (roundel chip + wordmark — no nav items, no pending chip, no user area) per EXPERIENCE.md Flow 2.
- The gold chip's count rides an existing secretaries-only endpoint (submissions list) — no new public surface.
- Icons are inline SVG (lucide vocabulary); no emoji, no icon CDN; no Tailwind — the token layer rides `app/assets/main.css` (Raw → Semantic variables, component rules consume them).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-05 | Open /login signed out; type a password; click the eye, click again | Centered card with roundel chip; password toggles text/password, caret stays, `aria-label` flips "Show"/"Hide password" | Manual in browser + headless check |
| E04-REQ-01, E04-REQ-02 | Sign in; visit every page (roster, member detail, new, edit, digitize, digitize review, submissions, submission review) | Identical green header everywhere; active page gold-underlined; colors all from the token set (grep: no hex outside `:root`) | Manual + grep |
| E04-REQ-02 (INV-1) | Visit an app page unauthenticated; open /join | Redirect to /login as today; /join shows the header without nav, chip, or user area — and no submission data | Negative test |
| E04-REQ-03 | Inspect header, login card, and browser tab | Roundel on a white chip only, ≥32px, never on green; favicon shows the roundel | Manual |
| E04-REQ-03 (OQ-UI-2) | Render favicon at 32–64px | Roundel legible, no white fringe halo; clean the source PNG if not | Manual, zoomed screenshot |
| E04-REQ-04 | Create a pending submission via /join; reload an app page | Gold chip on "Submissions" shows the count; approving drops it; zero pending hides the chip | Manual + headless |
| Regression | All five `scripts/verify-*.sh`; `npx nuxi typecheck` | Green; clean | CLI |

Verify: Sign out — the new login greets you and the eye works; sign in — every page wears the new header with the roundel chip and gold active-tab underline, the chip ticks with a real pending submission, and the tab carries the roundel.

## References

- parent — _bmad-output/initiative-cyo-membership/tickets/epic-interface-polish/epic-interface-polish.md, section Requirements
- design — _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/DESIGN.md, sections Colors, Logo Rule, Typography, Components
- experience — _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/EXPERIENCE.md, sections Information Architecture, Component Patterns, Accessibility Floor
- mock — _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/mockups/ui-refresh-mock.html (approved header and login)

## Notes

- Plan note: introduce the header as one component used by every signed-in page (there is no layouts/ directory today — each page renders its own chrome today); deleting per-page headers is part of this story.
- UX open question OQ-UI-2 (favicon fringe on the removebg PNG) is checked here, not deferred: if the roundel halos at 32–64px, clean the PNG in `public/`.
- Evidence: deploy merge 01fc8a6 (PR #19, opencode/ui-refresh); owner walkthrough on localhost, Dec 2026 review rounds; frozen matrix green unmodified on merged main (s1 23, s2 43, s3 27, e02-s1 38, e02-s4 17/21, e02-s5 43, e03-s1 52)
- 2026-12-16 — **Accepted by the owner** ("okay i have accepted the E04 and i have merged the improvements-pass-1 PR"); status marked done.
