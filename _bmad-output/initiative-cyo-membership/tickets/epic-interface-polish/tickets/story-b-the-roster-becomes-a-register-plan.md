---
title: 'Story 4.2 — The roster becomes a register'
type: feature
ticket: '2'
created: '2026-12-14'
status: built
baseline_revision: '4a592cc966ad783604b98b6e8f8c62889fb18360'
route: 'full'
route_source: auto
risk: 'low'
review: 'quick'
review_source: pinned
lenses_ran: []
review_loop_iteration: 0
context:
  - app/pages/index.vue
  - app/assets/main.css
  - server/api/members.get.ts
  - _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/DESIGN.md
  - _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/EXPERIENCE.md
  - _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/mockups/ui-refresh-mock.html
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E04-REQ-06, E04-REQ-07, E04-REQ-08, E04-REQ-09; INV-1, INV-5

**Problem:** The member list is a flat unpaginated list with no contact column, no count, and no register look. The approved UX system calls for a real data table — the app's most-used page should read like the paper register.

**Approach:** Pagination rides the existing gated list endpoint as optional `page`/`pageSize` params plus a total, keeping the JSON body a plain array so nothing else that reads it breaks. `index.vue` is rebuilt as a real `<table>` (Number pill · Name · Contact · Section) with a live count beside the title, a "1–20 of N" pager, and the approved state patterns; below 720px rows become stacked cards.

## Boundaries & Constraints

**Always:** INV-1 (roster stays behind the login); INV-5 (no new data served beyond what the story's OQ-1 decision settles; member data only to an authenticated secretary). The `GET /api/members` response body stays a JSON array — the five `scripts/verify-*.sh` stay green UNMODIFIED (verified: they parse the body as an array and assert id-membership/counts only, never order). E01 search/filter server semantics unchanged; row tap opens `members/[id]` exactly as today; no infinite scroll (banned). Settled by the human at planning (2026-12-14, was OQ-1): the gated list payload gains `contact` (member_phone, else guardian_phone) — a number the same authenticated secretary already sees on the member detail page, so the INV-1/INV-5 gate is untouched.

**Never:** no change to `app/plugins/auth.ts`, endpoint gating, member detail, PDF export (that is 4.4), or signatures (that is 4.3). No Tailwind, no new dependencies, no client-side pagination of a full fetch, no changes to the verify scripts.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E04-REQ-06 | Happy path | Open roster signed in | Real `<table>`, `scope="col"` heads Number·Name·Contact·Section; CYO-NNNN soft pill; section badge; tabular numerals; row tap/Tab+Enter opens the member | — |
| E04-REQ-07 | Paging | 23 seeded members | Page 1: 20 rows newest first, "1–20 of 23"; page 2: 3 rows, "21–23 of 23"; ‹ disabled on page 1, › disabled on last | `page`/`pageSize` not a positive integer or `pageSize` > 100 → 400; `page` beyond last → empty array with true total |
| E04-REQ-07 | Filter change on page 2 | Change Section/search while page=2 | Server re-runs the query and results reset to page 1 | — |
| E04-REQ-08 | Live count | Filters applied/cleared | "N members" beside the title equals the filtered total, `aria-live="polite"` | — |
| E04-REQ-09 | Phone layout | Viewport < 720px | Each row renders as a stacked card (Number+Name primary line, Contact+Section second); same order and pager; no horizontal scroll | — |
| UX state | Loading / no match / empty / error | Slow fetch; search "zzz"; fresh DB; fetch fails | 6 skeleton rows; 'No members match "{term}".' + Clear filters; "No members yet." card with Add-first/Digitize buttons; red banner + Retry outline, filters and page preserved | — |
| INV-1 | Anonymous | GET roster page or API without session | Page 302 → /login; API 401 | unchanged |

</frozen-after-approval>

## Code Map

- `server/api/members.get.ts` — gated list endpoint; builds WHERE from q/section/activity/status, `ORDER BY number`, returns mapped array (line 80–99). Add optional `page`/`pageSize`, `X-Total-Count`, `contact` field (per OQ-1), newest-first order. No-param behavior stays byte-compatible.
- `app/pages/index.vue` — roster page: filters reactive (line 33–60), `useFetch` on query, export button (keep untouched, line 62–92), current `ul.member-list` markup (line 169–179) to be replaced. Add `page` ref + reset on filter change; read total via `onResponse`.
- `app/assets/main.css` — token layer (story 4.1). Replace dead `.member-list/.member-row/.member-number/.member-name/.member-section` rules (~438–479, 848–855) with roster table/pill/pager/skeleton/mobile-card rules; keep `.badge`, `.flag`, `.toolbar`, `.empty` reuse; zero hex outside `:root`.
- `scripts/verify-*.sh` — read-only: parse `/api/members` bodies as arrays (`has_ids`/`row_count`, verify-s2.sh:76–95); no order assertions. Must stay green untouched.
- `ui-refresh-mock.html:142–146` — approved roster rows (Contact shows a phone number like "024 555 0182").

## Tasks & Acceptance

**Execution:**
- [x] `server/api/members.get.ts` — add validated `page`/`pageSize` (default 20, cap 100): when `page` present use LIMIT/OFFSET and a total (window `COUNT(*) OVER ()` or companion COUNT query); always set `X-Total-Count` when paginating; add `contact` to the mapped item (OQ-1 decision); switch to newest-first — keep response an array
- [x] `app/pages/index.vue` — replace list with table + stretched-link rows; `page` ref, filter watchers reset to 1; total from response header; count line; pager (readout left, ‹ 1 2 … › right, ≥44px); skeleton/no-match/empty/error+Retry states per matrix
- [x] `app/assets/main.css` — roster table rules (heads `primary-soft` uppercase, row 48px, hover `primary-soft`, tabular cells, pill, section badge), pager bar, 6-row skeleton, <720px stacked cards; remove dead `.member-*` rules
- [x] Headless verification — curl-level checks for states and header paging; then full gate suite

**Acceptance Criteria:**
- E04-REQ-06: WHEN a secretary opens the roster, the app shall list members in a real table with tabular numerals, number pills, and section badges; tapping or keyboard-activating a row opens the member.
- E04-REQ-07: WHEN the roster loads it shall show at most 20 members, newest first, with a "1–20 of N" readout and page controls (disabled ends); WHEN a filter changes while on any page, the app shall reset to page 1.
- E04-REQ-08: WHILE filters are active, the count beside the title shall equal the filtered total and update live (announced politely).
- E04-REQ-09: BELOW 720px each row shall render as a stacked card and the page shall never scroll sideways.
- Regression: the five verify scripts pass UNMODIFIED; `npx nuxi typecheck` clean.

## Design Notes

- **Total without breaking the body contract:** `X-Total-Count` response header when `page` is requested; body stays a bare array (scripts and any future reader unaffected). No `page` param → today's full-list behavior, unchanged.
- **Newest first** = `ORDER BY number DESC` (membership numbers are sequential). This differs from today's ascending default — deliberate per the story note; verify scripts assert set-membership only (checked).
- **Row-is-one-link:** `NuxtLink` in the Name cell with a CSS stretched overlay (`.roster-row { position: relative }` + `::after` covering the row) so Tab reaches exactly one link per row; other cells stay inert text.
- **Contact value:** `member_phone` if present, else `guardian_phone`, else `—`; the existing `missingContact` flag keeps its current meaning on the mobile card.

## Verification

**Commands:**
- `npx nuxi typecheck` -- expected: clean
- `bash scripts/verify-s1.sh && bash scripts/verify-s2.sh && bash scripts/verify-s3.sh && bash scripts/verify-e02-s1.sh && bash scripts/verify-e03-s1.sh` -- expected: all pass unmodified (dev server + Postgres per story 4.1 notes)
- With ≥23 members and a session cookie: `curl -s -D- -o- "$BASE/api/members?page=1" | head -20` -- expected: `X-Total-Count: N`, ≤20 array rows, first row highest number; `page=2` shows the remainder; `page=0` and `page=abc` return 400; unauthenticated still 401

**Manual checks (no browser in this env — ask the user):**
- 23-member register: page 1→2 flow, "23 members" count, search narrowing rows AND count and snapping to page 1, row tap opens member
- Device emulation <720px: stacked cards, centered pager, no sideways scroll; loading skeletons flash on slow reload; "No members match "zzz"." with Clear filters

## Implementation Notes

- 2026-12-14, implemented against baseline `4a592cc`. Files touched: `server/api/members.get.ts`, `app/pages/index.vue`, `app/assets/main.css` only; verify scripts untouched (`git status` clean under `scripts/`).
- **Deviation from Code Map:** the `.member-*` rules are NOT dead — `app/pages/submissions/index.vue` and `app/pages/digitize/index.vue` still render their queue lists with `.member-list/.member-row/.member-name/.member-section` (and rely on the <720px overrides). Only `.member-number` became unused (roster was its sole user) and was removed; the rest are kept with a comment marking them as the queue-page list styles. Migrating those pages is out of this story's scope.
- **Total across hydration:** `total` lives in `useState('member-total')`, not a plain `ref` — `onResponse` runs only on the server during SSR, so a ref would drop the count line + pager at hydration. Verified the SSR payload carries `member-total` and the HTML renders count, pager readout and X-Total-Count from the same value.
- Endpoint: pagination activates when `page` OR `pageSize` is present; `page=0`/`page=abc`/`pageSize=0`/`pageSize=abc`/`pageSize=101` → 400; `page=999` → `[]` + true `X-Total-Count`; no-param body stays a full plain array with no `X-Total-Count`; ORDER BY number DESC everywhere; `contact` = member_phone else guardian_phone else null.
- Verification run (dev server + `cyo-pg` Postgres on 5433): `npx nuxi typecheck` clean; `verify-s1 23/23, verify-s2 43/43, verify-s3 27/27, verify-e02-s1 38/38, verify-e03-s1 52/52 — 0 failures, scripts unmodified`; curl matrix above all green (200-row paging, `X-Total-Count` present/absent per contract, filtered paging total=section count, anon API 401, anon page 302); zero hex outside `:root` in `main.css` and none in `index.vue`.
- Still pending (needs a browser — the story's "Manual checks" block): page-1→2 click flow, live count with search, row tap open, <720px stacked cards / centered pager / no sideways scroll, skeleton shimmer on slow reload, no-match + Clear filters interaction.

## Plan Change Log

(none — implementation followed the plan; the one Code Map deviation, keeping `.member-*` rules because the submissions/digitize pages still use them, is recorded under Implementation Notes)

## Review Triage Log

Quick lens (ses_d8c4d7f4affey5MI79DRhaSarb), 5 findings, each verified against code before verdict. Diff `4a592cc` → working tree (`/tmp/opencode/story-4.2-review-diff.patch`).

| # | Finding | Verdict | Route | Evidence / action |
|---|---------|---------|-------|-------------------|
| 1 | Loading skeleton unreachable: non-lazy `await useFetch` blocks mount until data arrives, so the matrix's "slow fetch → 6 skeleton rows" never renders (SSR and route transitions alike); refetches keep stale rows with no affordance | **medium** | patch | Confirmed at `index.vue:67` (`await useFetch`, not lazy); `useLazyFetch` exists in this Nuxt. Fix: lazy fetch so the skeleton shows during initial load; stale rows still hold during filter/page refetches. |
| 2 | `.pager-pages` cannot wrap — at ≥101 members the 44px buttons (‹ 1 … n › up to 9) exceed a 360px viewport, contradicting E04-REQ-09's absolute "never scrolling sideways" | **medium** | patch | Confirmed: `.pager-pages` is a non-wrapping flex row; `.pager`'s `flex-wrap` only wraps count-vs-nav. Fix: wrap + center the pages nav. |
| 3 | EXPERIENCE.md "720–1023px: Contact truncates with full value in title" only half built — `title` present, no truncation rule; digits wrap instead | **low** | patch | Confirmed: no `.roster-contact` truncation rule; global `overflow-wrap: anywhere` (main.css:90). Direct CSS fix. |
| 4 | INV-5 vs added `contact` field (ticket wording "same fields the list endpoint already returns") | **false** | reject | No code violation — gate untouched (`requireAuth` first), detail endpoint already serves both phones to the same secretary; OQ-1 settled by the human in the frozen block. Stale ticket-file wording, not a code defect. |
| 5 | Dead class `roster-skel` on skeleton rows — no CSS counterpart | **low** | patch | Confirmed by grep: class in `index.vue:247`, no `.roster-skel` rule. Direct removal. |

**Patch round (2026-12-14):** findings 1, 2, 3, 5 patched by the implementer (fetch made `lazy: true`; `.pager-pages` wrap + center; `.roster-contact` ellipsis in a 721–1023px media band; dead class removed). Full gate re-run green: typecheck exit 0; verify scripts 23/43/27/38/52 passed, 0 failed, unmodified; curl matrix re-confirmed (X-Total-Count, 20 desc rows, 400s, page=999 → [] + total, anon 401/302). Note: Nuxt 3 still awaits the lazy fetch server-side, so full reloads SSR the finished table (20 rows, count, pager — verified in HTML) while the skeleton serves client-side navigation and Retry-after-error — the reachable-loading affordance the state contract needs.
