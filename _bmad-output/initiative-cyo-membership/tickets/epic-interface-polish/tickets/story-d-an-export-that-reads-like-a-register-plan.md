---
title: 'Story 4.4 — An export that reads like a register'
type: feature
ticket: '4'
created: '2026-12-14'
status: built
baseline_revision: 'c927810090e055a90acc177f179a724d85ccf0cf'
route: 'full'
route_source: auto
risk: 'low'
review: 'quick'
review_source: pinned
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - server/api/members/export.get.ts
  - nuxt.config.ts
  - app/public/cyo-logo.png
  - scripts/verify-s3.sh
  - _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/DESIGN.md
  - _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/EXPERIENCE.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E04-REQ-12, E04-REQ-13 (OKR-1); INV-1, INV-5

**Problem:** Today's export is a two-line-per-member text dump (14pt header, no table, no rules, no footer). DESIGN.md §PDF Export Template fixes the layout: logo+title header, a real 6-column table with repeating heads, alternating rows, totals line, motto footer with `{i}/{n}` — quiet type, nothing above 13pt. The epic then closes on its human step: a secretary walkthrough (phone + laptop) and two courtesy re-times.

**Approach:** Rebuild only the PDF-drawing half of `export.get.ts`: same gate, same SQL, same data. A small hand-drawn table (pdfkit has no table primitive) with measured row heights, a repeating head row, a per-page footer via `bufferedPageRange`, and the logo embedded from Nitro server assets. E04-REQ-13's walkthrough/re-times are a human step executed with the user at story end — never invented.

## Boundaries & Constraints

**Always:** INV-1 (gate untouched: `requireAuth` first; unauthenticated still 401, no PDF bytes). INV-5 substance unchanged: same SQL, same members (active only, `ORDER BY number`), same fields; every value the current export shows stays extractable text — verify scripts assert member/guardian names, phones, `CYO-%04d` numbers, `"CYO Membership List"`, and `"No members."` for an empty roster, via text extraction, UNMODIFIED. The five `scripts/verify-*.sh` stay green untouched (their export checks are data/structure assertions only — confirmed). Fonts stay pdfkit built-ins (Helvetica family). Title stays exactly `"CYO Membership List"` (first heading; extracted by scripts).

**Never:** no change to the roster page's export button or `app/pages/index.vue`; no new dependencies; no change to filename/content-type/date-header shape; no HTML/PDF library swaps (pdfkit is the generator); no changes to verify scripts; nothing that rewrites member data.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E04-REQ-12 | Full register, ≥25 active members | Export as secretary | Page 1: logo 36pt left + "CYO Membership List" 13pt Helvetica-Bold deep green + sub-line "St. John the Baptist Parish … · Generated {date} · {N} members" 8.5pt muted; drawn table, heads 9pt bold white on CYO green `No. · Name · Section · Phone · Guardian · Activities`; body 8.5–9pt, 0.5pt `#D9E4DB` separators, alternating `#F6F8F6`; last line "Total: N members" 9pt bold; footer every page: motto 7.5pt centered + `{i}/{n}` right; head row repeats on page 2; NO type above 13pt | — |
| E04-REQ-12 (data) | Row contents vs today | Same DB | Same rows (active, number ASC), same fields — Guardian cell keeps "name (relationship) · phone"; phones extractable (verify-s3 asserts its fixture phones) | — |
| E04-REQ-12 | Long cells | 45-char name, 3 activities | Cell wraps; row height = tallest cell; no overflow into separators | — |
| E04-REQ-12 | Empty roster | 0 active | 200 PDF, title renders, body line exactly "No members." (9–11pt), no table heads, no "Total:" line, footer still on the page | — |
| E04-REQ-12 | Single page | 1–20 members | `{1}/{1}` footer; head once; totals line | — |
| E04-REQ-12 | Logo embed | Server assets storage | Logo visible 36pt tall on page 1 on white (no backing box needed); works in dev AND after `npx nuxt build` (nitro `serverAssets` traces it) | — |
| INV-1 | Anonymous export | No session | 401, no `%PDF` bytes — today's script assertions untouched | unchanged |
| INV-3 (regression) | Series before/after export | psql | `number_series.next` unchanged | unchanged |
| E04-REQ-13 | Walkthrough + re-times | Human, story end | User walks roster/member/new/edit/digitize/submissions/login on phone AND laptop; times 1 digitize (KR-1.2 band <5 min) + 1 approval (KR-1.3 band <1 min); recorded verbatim, real values, named runner | HALT if declined; never invent |

</frozen-after-approval>

## Code Map

- `server/api/members/export.get.ts` (123 lines) — gate L27, SQL L30–40 (KEEP verbatim), response headers L42–51 (KEEP), PDF build L61–118 (REPLACE): `PDFDocument({ size:'A4', layout:'portrait', margin: 40 })` (template margin 40pt; today 42 — only change), buffered-chunks L68–73 (KEEP). Replace text-line layout with: logo+title header block; column x/widths for the 6 heads within the 515pt content width; per-row `heightOfString` measure → rect fill (alternating), separators, `doc.text(cell, x, y, { width })` per column; head repeat on `addPage` inside the row loop; "Total: N members" after rows; footer stamping at the end via `doc.bufferedPageRange()` + `switchToPage` (motto centered 7.5pt muted + `{i}/{n}` right, drawn on every page incl. page 1 and the empty-roster page). Keep `formatMembershipNumber`; keep `"No members."` string for empty; title string `CYO Membership List` verbatim.
- `nuxt.config.ts` (29 lines, no nitro block) — add `nitro: { serverAssets: [{ baseName: 'branding', dir: '../public' }] }` (dir relative to `app/server`); route reads `useStorage('assets:branding')` for `cyo-logo.png` → Buffer → `doc.image(buf, x, y, { width: 36 * (w/h ratio kept) })` (36pt tall). Verify in dev AND with `npx nuxt build`.
- `scripts/verify-s3.sh` L137–140, 192–196, 205–217, 221–223, 235–239, 249–256 (the whole export contract: 401, `%PDF` magic, extracted-text names/phones/`CYO-%04d`/title/`No members.`, series untouched, deleted absent) + `verify-e02-s1.sh` L287–289 + `verify-e03-s1.sh` L336–339 — read-only contract. s1/s2 have no export assertions. Untouched.
- `app/pages/index.vue` L223–227 (`downloadExport`) — DO NOT CHANGE.
- DESIGN.md §PDF Export Template (L157 ff.) — the visual spec, colors: title/head-green `#006830` (CYO green), title deep green `#0C3B21`, separators `#D9E4DB`, alternating `#F6F8F6`, muted `#5c6b5d` (reuse today's subtitle hex), motto "For God and Ghana · Thanks Be to God".

## Tasks & Acceptance

**Execution:**
- [x] `nuxt.config.ts` + `export.get.ts` — serverAssets branding; load logo Buffer; fail-safe (logo missing → export still renders without image)
- [x] `export.get.ts` — header block (logo 36pt, title 13pt bold deep green, sub-line 8.5pt muted) per template
- [x] `export.get.ts` — drawn table: 6 columns, white-on-green 9pt heads, alternating `#F6F8F6` rows, 0.5pt `#D9E4DB` separators, wrapped cells with measured row heights, head repeat on new pages
- [x] `export.get.ts` — "Total: N members" (only when N > 0), "No members." preserved for empty; per-page footer motto + `{i}/{n}` via bufferedPageRange
- [x] Verify — typecheck; five scripts unmodified; dev-server curl matrix (row-text diff vs baseline export, page-2 head repeat via text extraction of a ≥25-member DB, 401, empty); `npx nuxt build` proves logo in the server bundle
- [ ] E04-REQ-13 (hitl, with user) — walkthrough per device + 1 digitize and 1 approval timed; record verbatim

**Acceptance Criteria:**
- E04-REQ-12: WHEN a secretary exports the register, the PDF shall match DESIGN.md §PDF Export Template (logo+title+sub-line header, 6-column table with repeating heads, 0.5pt separators, alternating rows, totals line, motto footer with `{i}/{n}`, nothing above 13pt), while showing exactly the same members and fields as today.
- INV-1/INV-5: anonymous export stays 401 with no PDF bytes; the five verify scripts pass UNMODIFIED.
- E04-REQ-13 (OKR-1): the walkthrough (every page, phone + laptop) and the two re-times (KR-1.2 <5 min, KR-1.3 <1 min bands) are performed by the user and recorded with real values and a named runner.

## Design Notes

- **Logo shipping:** `public/` files aren't reliably on the serverless FS, so the PNG rides the server bundle via nitro `serverAssets` (baseName `branding`) and `useStorage('assets:branding')`; the same PNG stays the site favicon/wordmark source. `doc.image` takes the Buffer directly; keep aspect ratio, 36pt tall per template.
- **Table by hand:** pdfkit ships no table API; a ~60-line local helper (column defs + measure + draw) is simplest. Keep it inside `export.get.ts` — nothing else draws PDFs; consolidate only if a second export appears.
- **Page numbers:** pdfkit streams; the bufferedPageRange/switchToPage stamping after all content is the standard total-count trick. Footers drawn last land on top of nothing (bottom margin is clear).
- **Sub-line date** = the existing `new Date().toISOString().slice(0,10)` (same as the filename) — do not introduce locale formatting.

## Verification

**Commands:**
- BEFORE touching code, snapshot the baseline: with the dev server running at baseline, log in and save `GET /api/members/export` to `/tmp/opencode/export-baseline.pdf`, extract its text (e.g. `pdftotext` if present, else a python zlib/`strings` pass) to `/tmp/opencode/export-baseline.txt` — the row-text diff below compares against it.
- Environment: Postgres in docker container `cyo-pg` (`export DOCKER_CONTEXT=desktop-linux`); dev server `setsid nohup npm run dev` on :3000; secretary login from `.env` (`SECRETARY_1_NAME`/`SECRETARY_1_PASSWORD`, read the way `scripts/verify-*.sh` do — never pasted).
- `npx nuxi typecheck` — clean
- `bash scripts/verify-s1.sh && bash scripts/verify-s2.sh && bash scripts/verify-s3.sh && bash scripts/verify-e02-s1.sh && bash scripts/verify-e03-s1.sh` — all green, UNMODIFIED
- Curl matrix: a DB large enough to spill (run had 115 active members → 6 pages) → exported PDF's extracted text contains every member of today's baseline export plus "Total: N members" and SIX head occurrences (one per page); anonymous → 401, no `%PDF`; empty roster → PDF with `No members.`; `number_series.next` unchanged
- `npx nuxt build` — succeeds; `.output` contains the branding asset (grep the build for `cyo-logo.png`)

**Human step (E04-REQ-13 — with the user, story end):** walk roster, member detail, new/edit, digitize, submissions, login on phone AND laptop; time 1 real digitize (record vs <5 min) and 1 real approval (record vs <1 min); values + devices + runner name recorded on the ticket via `tickets.py note`.

## Plan Change Log

- 2026-12-14 (review round): Verification wording tightened — the "≥25 members → TWO head occurrences" claim under-counted rows/page (wrapped Section/Activities cells fit ≈20 rows/page at the drawn geometry; a 25-member DB can be one page). Actual run: 115 members → 6 pages, 6 head occurrences, footers 1/6…6/6. Also (pre-review, during implementation): serverAssets `dir` corrected to `'../app/public'` (Nitro resolves it from the root `server/` dir, not `app/server`), and `bufferPages: true` added — the plan named only `bufferedPageRange`.

## Review Triage Log

Quick lens (ses_d8bdccae5ffec5g0YXvZRB2Nys), 5 findings, each verified before verdict. Diff `c927810` → working tree (`/tmp/opencode/story-4.4-review-diff.patch`).

| # | Finding | Verdict | Route | Evidence / action |
|---|---------|---------|-------|-------------------|
| 1 | E04-REQ-13 not met at review time — no walkthrough/timings recorded yet | **false** | reject | Plan-file state, not a code defect: the frozen matrix schedules this as the story-end human step ("HALT if declined; never invent"). Executed with the user at presentation; nothing to fix in code. |
| 2 | Corrupt-but-present logo bytes → `doc.image` throws synchronously → 500, though `pngSize` already detected "not a PNG" and the contract promises fail-safe | **low** | patch | Confirmed: `renderRosterPdf` draws the image whenever `logo` is non-null even when `pngSize()` returned null. Direct fix: draw only when the parsed size is valid; otherwise render without the image. |
| 3 | `serverAssets` mounts all of `app/public` as `branding`, so future public assets silently ride the server bundle | **low** | reject | True but harmless today (one file); avoiding it means restructuring asset dirs/URLs outside this story — more than a direct correction for a hypothetical-future cost. Revisit if `app/public` grows. |
| 4 | Plan's "≥25 members → TWO head occurrences" verification claim can't hold at that DB size | **false** | reject (as code defect) | No code deviation: head-repeat verified live (115 members → 6 pages, 6 heads, 1/6…6/6). The claim's threshold wording was imprecise — plan Verification line amended (Plan Change Log). |
| 5 | `as unknown as ConfigSchema['nitro']` blanks type-checking for the whole nitro block | **low** | patch | Confirmed premise (Nuxt 3.21 fallback type lacks `serverAssets`). Direct fix: narrow the suppression to the single key (`@ts-expect-error` above it) so the rest of the block stays checked and the cast self-flags when upstream fixes the type. |
