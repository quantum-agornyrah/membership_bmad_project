---
title: 'Story 2.3 — A mistaken upload can go away'
type: feature
ticket: '3'
created: '2026-12-14'
status: done
baseline_revision: '6648f33db3d2c275b650e9002ba8d45e61767f24'
route: 'oneshot'
route_source: auto
risk: 'low'
review: 'quick'
review_source: pinned
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - server/api/digitizations/[id]/confirm.post.ts
  - app/pages/digitize/index.vue
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E02-REQ-11; INV-1, INV-2, INV-4, INV-5

**Problem:** A photo uploaded by mistake sits in "Waiting for review" forever — there is no way to remove it (no DELETE route, no UI action; only confirm exists).

**Approach:** A `DELETE /api/digitizations/:id` route that removes only an unconfirmed digitization (scan bytes go with the row), serialized against confirm with `FOR UPDATE` so a race can never orphan a confirm; a "Discard" button with a confirm prompt on each waiting-list row in the digitize screen, refreshing the list after success.

</frozen-after-approval>

## Implementation Notes

Oneshot: ~90 lines across two files (new route + waiting-list action), no schema change (`digitizations.scan` is inline bytea — deleting the row deletes the bytes), single clear intent from the user request.

Design settled during investigation:

- Route `server/api/digitizations/[id].delete.ts` mirrors `confirm.post.ts` shapes: `requireAuth(event)` first (INV-1), id validation L19–23 pattern (400 on junk), then `sql.begin(tx => …)` with `SELECT id, confirmed_at FROM digitizations WHERE id = $1 FOR UPDATE` → 404 when no row, 409 when `confirmed_at` non-null (INV-4: a confirmed scan stays linked to its member forever), then `tx DELETE FROM digitizations WHERE id = $1` and return `{ ok: true }`. The FOR UPDATE lock is what serializes discard vs a simultaneous confirm — without it, confirm's post-lock UPDATE could hit a deleted row and create a member with no scan link.
- Page `app/pages/digitize/index.vue`: pull `refresh` from the existing `useFetch` (L13). The waiting rows (L164–172) nest everything inside a `NuxtLink` — restructure the `li` to link (flex:1) + `Discard` button (`btn`, same family as the page's other buttons). `discard(d)`: `window.confirm('Discard Upload #<id>? The photo is deleted for good. Nobody but you ever saw it.')` → `$fetch DELETE` → `await refresh()`; failure sets the existing `error` ref ('Could not discard the upload. Please try again.'). Guard a per-row busy like `removeMember` in `app/pages/members/[id]/index.vue` L52–71 (the page's existing delete-with-confirm precedent).
- Confirmed digitizations never appear in the waiting list today, so the 409 is the server's guard, not a UI state; review page open in a second tab after discard gets confirm's existing 404 'Digitization not found' — no client change needed there.

Implementation result (2026-12-14): built as designed. The shipped confirm prompt reads `Discard Upload #<id>? The photo is deleted for good.` (the "Nobody but you" phrasing was dropped — other secretaries can see uploads). Row button uses `btn btn-danger`, matching the member-delete and reject-submission precedents; a `.pending-row` flex class joins the queue styles in `app/assets/main.css`. Verification all green: typecheck clean; five verify scripts UNMODIFIED (23/43/27/38/52 pass); discard matrix live (200 {ok}, gone from list, get/scan 404 after, re-DELETE 404, junk 400, missing 404, anon 401 with row surviving, confirmed row → 409 via forged confirmed_at then removed, members/series untouched, net rows 0); SSR markup check at a real login: `pending-row` li + `btn btn-danger` + `Upload #id` all rendered; mobile (≤700px) keeps the row stacked inside the flex line with the button beside it.

## Verification

**Commands:**
- Environment: Postgres in docker container `cyo-pg` (`export DOCKER_CONTEXT=desktop-linux`); dev server `setsid nohup npm run dev` on :3000; secretary login from `.env` (`SECRETARY_1_NAME`/`SECRETARY_1_PASSWORD`, read the way `scripts/verify-*.sh` do — never pasted).
- `npx nuxi typecheck` — clean
- `bash scripts/verify-s1.sh && bash scripts/verify-s2.sh && bash scripts/verify-s3.sh && bash scripts/verify-e02-s1.sh && bash scripts/verify-e03-s1.sh` — all five green UNMODIFIED (e02-s1 exercises the digitize flow; the new route must not disturb it)
- Curl matrix on the dev server: upload a tiny fixture via POST `/api/digitizations` → its id in the pending list; DELETE it → 200 `{ok:true}`, id gone from `GET /api/digitizations`, `GET /api/digitizations/:id` and `/scan` → 404; DELETE an id that was confirmed (or none exists) → 409/404 respectively; DELETE junk id → 400; no session → 401 and the row survives (checked via psql); psql count of `digitizations` rows drops by exactly one (members, submissions, `number_series` untouched — INV-3/INV-5)
- Browser check (headless or manual): Discard button visible on a pending row at phone width (375px), confirm-prompt appears, row disappears without full reload

## Plan Change Log

- 2026-12-14 (review round): no frozen-intent change. Two review patches landed in the implementation only: id validation gained the int4 upper bound (the matrix's "junk → 400" now holds for out-of-range integral ids, which previously hit a Postgres range error → 500), and `discard()` no longer reports a successful delete as failed when the list refresh blips.

## Review Triage Log

Quick lens (ses_d8bb5770cffemrVOgMMs98HN3P), 5 findings, each verified before verdict. Diff `6648f33` → working tree (`/tmp/opencode/story-2.3-review-diff.patch`, post-patch re-verified).

| # | Finding | Verdict | Route | Evidence / action |
|---|---------|---------|-------|-------------------|
| 1 | OKR-1 (on the ticket entry) missing from the plan's Traces | **low** | record only | True bookkeeping gap in the plan text, but editing `<frozen-after-approval>` mid-run is barred by the workflow, and the board's trace reads the ticket entry (`tickets.toml` carries `okrs = ["OKR-1"]`), which is intact. No code or acceptance impact. |
| 2a | "scan still opens from the member" not explicitly evidenced | **false** | reject | The UNMODIFIED, green `verify-e02-s1.sh` L210–215 proves exactly this: after a real confirm the scan route serves the byte-identical stored scan (`cmp` exact-match) with the stored MIME. The scan route was not touched by this diff. |
| 2b | Ticket verify says "deployed site"; all evidence here is dev-server | **low** | defer (sequenced) | Cannot run before merge — the code isn't on Vercel yet. The ticket store refuses post-build notes ("its build has already read the ticket"), so this line is the carrier: after merge + Vercel redeploy, confirm on https://cyo-membership.vercel.app that a pending row offers Discard, it disappears without reload, and confirmed uploads keep their scans — fold into the user's scheduled Vercel pass. |
| 3 | Integral ids > int4 range (e.g. 99999999999) → Postgres range error → 500 on the new destructive route | **low** | patch | Confirmed live: 500 before fix. Route now bounds `id <= 2_147_483_647` (400), re-probed live: 400. Sibling read routes share the hole but are pre-existing and out of this story's scope. |
| 4 | `refresh()` inside the DELETE's try — a refresh failure after a successful delete shows "Could not discard. Please try again." | **low** | patch | Confirmed by reading the code path. Restructured: only the DELETE failure sets the error; the list refresh is best-effort (row may linger visually until next load; the photo is gone either way). |
| 5 | Route docstring attributes the race's scan-link guarantee to INV-2 instead of INV-4 | **low** | patch | Confirmed — INV-2 is the review-before-confirm rule; the scan-link property is INV-4. Comment corrected; code untouched by this item. |

## Acceptance

- 2026-12-16 — Owner accepted the epic's live checks (deployed-site discard check passed on the Vercel site 2026-12-15 per project records; owner confirmed acceptance 2026-12-16: "okay i have accepted the E04"; the digitize stories were walked through by the owner during the Dec 2026 rounds). Status marked done.
