---
title: 'Story 4.1 — A new skin for every page'
type: feature
ticket: 1
created: '2026-12-11'
status: built
baseline_revision: '8ae0fe8083ce5dffdf6bb2aa3eec4a3df2519d14'
route: full
route_source: auto
risk: medium
review: quick
review_source: pinned
lenses_ran: [quick]
review_loop_iteration: 0
context:
  - app/assets/main.css
  - app/app.vue
  - app/pages/login.vue
  - _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/DESIGN.md
  - _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/EXPERIENCE.md
  - _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/mockups/ui-refresh-mock.html
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E04-REQ-01, E04-REQ-02, E04-REQ-03, E04-REQ-04, E04-REQ-05; INV-1, INV-5

**Problem:** Pages render ad-hoc green chrome per page (own `app-header` block, old greens, hex scattered in CSS); no shared header, no favicon, and login is a plain card without the approved centered design or password eye.

**Approach:** Rebuild `app/assets/main.css` as a DESIGN.md Raw→Semantic→Component token layer; introduce one `AppHeader` component (roundel chip + wordmark, nav with gold active underline, gold pending-count chip, secretary name + Sign out) used by every signed-in page, brand-only on `/join`; set the roundel favicon; rebuild `/login` as the centered card with eye toggle. No behavior, routing, fetching, or auth changes.

## Boundaries & Constraints

**Always:** INV-1 — nav items, pending chip, and Sign out render only for a signed-in secretary; `/join` and `/login` keep today's unauthenticated access and `/join`'s header is brand chrome only (no nav, chip, or user area). INV-5 — the chip shows a count only; no submission data crosses the gate. The header count rides the existing secretaries-only `GET /api/submissions`. Icons are inline SVG (lucide vocabulary), no emoji, no icon CDN, no Tailwind. `plugins/auth.ts` and auth endpoints untouched. The five `scripts/verify-*.sh` keep passing without editing their asserted strings (keep toolbar text "New member", "Export PDF", "Search"/"Clear", "Save changes", "Confirm digitization", "Approve registration", "Reject submission", "View scan", "View submission").

**Never:** roster table/pagination/count/mobile cards (4.2); signature pad and `/join` signature removal (4.3); PDF export (4.4); no dark mode; no `layouts/` directory introduction; no data-fetching/routing/submit-behavior changes; no copy changes beyond what the new header/login require (page toolbar keeps its current labels).

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E04-REQ-05 | Eye toggle | /login signed out; type password; click eye; click again | Password toggles text/password; caret stays; `aria-label` flips "Show password"/"Hide password" | n/a |
| E04-REQ-02 | Header everywhere | Sign in; visit roster, member detail, new, edit, digitize, digitize review, submissions, submission review | Identical green header; active nav gold-underlined; secretary name right | n/a |
| INV-1 | Gate intact | Unauthenticated visit to any app page; open /join | Redirect to /login as today; /join header has no nav/chip/user area and fetches no submission data | n/a |
| E04-REQ-04 | Chip lives | Create pending via /join; reload app page; then approve it | Gold chip on Submissions shows count; approving (or rejecting) drops it; 0 pending hides chip | n/a |
| E04-REQ-03 | Logo rule | Header chip, login chip, browser tab | Roundel only on white chip ≥32px (header 40px chip/32px img; login 64/52); favicon = roundel | n/a |
| INV-5 | Count only | Inspect header network payload | Header uses only `pendingCount` (integer); no names/fields rendered | n/a |
| E04-REQ-01 | Token discipline | grep main.css outside `:root` | No hex colors outside the `:root` block | n/a |

</frozen-after-approval>

## Code Map

- `app/assets/main.css` — 609 lines; old vars (`--cyo-green` #1b5e20, `--flag`…) referenced by every page and a few inline styles (`submissions/[id].vue:187` uses `--cyo-green`/`--cyo-green-soft`); hex outside `:root` at `#fdecea`, `#f5c6c3`, `#fff4e0`, `#f2d9ad`, `#8f1d17`, `#fff`. Rebuild in place, keeping existing class names that pages use (`.container`, `.card`, `.btn*`, `.field`, `.form-error`, `.member-list`, `.member-row`, `.empty`, `.toolbar`, `.banner*`, `.chip`, `.badge*`, `.login-card` etc.) so page markup keeps working; `.chip` (green pill) is taken — name the logo chip `.logo-chip`.
- 9 pages each carry an identical `<header class="app-header">` block to delete and replace with `<AppHeader />`: `index.vue`, `members/new.vue`, `members/[id]/index.vue`, `members/[id]/edit.vue`, `digitize/index.vue`, `digitize/[id].vue`, `submissions/index.vue`, `submissions/[id].vue`, plus `login.vue` (removed entirely). Page h1s lived in those headers ("Digitize paper forms", "Online registrations", "Member"…) — give each page an in-content heading per the token type ramp.
- `app/pages/index.vue:156-174` — toolbar links "Digitize form"/"Submissions" duplicate the new header nav; the approved mock drops them (verify scripts don't pin them). Keep "New member" and "Export PDF".
- `app/plugins/auth.ts` — gate + guarded `$fetch`; DO NOT CHANGE. `app/stores/auth.ts` — `auth.user` name source for the header.
- `server/api/submissions.get.ts` — gated queue endpoint; add `pendingCount` (uncapped `COUNT(*) WHERE status='pending'`); existing keys (`pending`, `rejected`, `approvedCount`) unchanged — verify scripts grep those.
- `app/pages/submissions/[id].vue` — approve navigates away (~line 117); reject/refresh ~143-150; add pending-count refresh after both.
- `public/cyo-logo.png` — 500×500 RGBA removebg PNG; favicon source (OQ-UI-2 fringe check applies). No favicon configured in `nuxt.config.ts` `app.head` today.
- `app/pages/login.vue` — full rebuild target; motto currently in page footer, mock puts it as caption in card.
- Mock's nav-idle link color `#cfe3d5` and header hover `rgba(255,255,255,.12)` need raw/semantic tokens too.

## Tasks & Acceptance

**Execution:**
- [x] `app/assets/main.css` — rewrite as Raw (`--raw-*` all hex) → Semantic (DESIGN.md names) → component rules; add header/nav/underline/count-chip/logo-chip/wordmark/login-card/watermark/eye-button/banner-success classes; remove hex outside `:root` (incl. `.flag`, error-banner tints via new raw tokens)
- [x] `nuxt.config.ts` — `app.head.link`: favicon `/cyo-logo.png` — REQ-03
- [x] `app/composables/usePendingCount.ts` — keyed `useFetch('/api/submissions', { pick: ['pendingCount'] })` + exported refresh; fetch only when `auth.user` — REQ-04, INV-1/5
- [x] `server/api/submissions.get.ts` — add `pendingCount` integer — REQ-04
- [x] `app/components/AppHeader.vue` — props `brandOnly`; brand chip+wordmark; nav Members/Digitize/Submissions with route-active gold underline; gold count chip (hide at 0); name + Sign out (existing sign-out behavior); refresh count on route change — REQ-02/03/04
- [x] `app/pages/login.vue` — centered card on watermarked background (logo img, `aria-hidden`, opacity .12), roundel chip, Name/Password, eye toggle preserving caret + flipping `aria-label`, parish line, error above button, motto caption in card; no green header bar — REQ-03/05
- [x] 8 signed-in pages + `join.vue` — swap header block for `<AppHeader />` (`:brand-only` on join); add in-content page heading; index drops duplicated Digitize/Submissions toolbar links; fix inline `var(--cyo-*)` usages to new tokens
- [x] `app/pages/submissions/[id].vue` — refresh pending count after approve and reject — REQ-04
- [x] Favicon render check at 32–64px (OQ-UI-2): if the removebg PNG halos, clean edge pixels in `public/` before finishing

**Acceptance Criteria:**
- E04-REQ-01: WHEN any page renders, all its colors/type/shape shall resolve to DESIGN.md tokens; THE SYSTEM SHALL report no hex literal outside `:root` in `main.css`
- E04-REQ-02: WHILE signed in, every page shall show the identical green header with active nav gold-underlined and the secretary name at right
- E04-REQ-03: THE SYSTEM SHALL render the roundel only on white chips ≥32px, never on green, and as the tab favicon, legible at 32–64px without a white fringe
- E04-REQ-04: WHILE pending submissions exist, THE SYSTEM SHALL show their count in a gold chip on Submissions that updates on reload and after approve/reject, and hides at zero
- E04-REQ-05: WHEN the eye is clicked on /login, the password field toggles type with caret kept and `aria-label` flipped
- INV-1: unauthenticated visits still 302 to /login; /join renders header chrome only with no submission data fetched
- Regression: all five `scripts/verify-*.sh` pass unmodified; `npx nuxi typecheck` clean

## Implementation Notes

- Resumed after a server restart mid-implementation: the dispatch subagent had written all files but had NOT wired the chip refresh, run verification, or fixed up leftovers; the diff was audited and the gaps closed in this session.
- `app/composables/usePendingCount.ts` — the subagent used a `skip` option that Nuxt's `useFetch` does not have (typecheck error TS2769). Rewritten to branch on `enabled` BEFORE calling `useFetch`: brand-only callers never call it, so `/join` performs no submission-data request (INV-1/5). Key + `pick: ['pendingCount']` unchanged.
- `app/pages/submissions/[id].vue` — completed the unfinished refresh wiring: `refreshPendingCount()` now runs after approve success (before `navigateTo`), on approve 409, and after reject success/error — the keyed cache is app-wide, so later pages render fresh chips without a refetch.
- `app/components/MemberForm.vue` — not in the Code Map: carried 10 inline `style="color: var(--error)"` spans (var no longer exists → error hints lost their red) plus one `#fff`/old-var inline style on Cancel. Now `.field-error` (class already present) and `.btn-plain`. Grep confirms zero old `var(--cyo-*/--ink/--line/--error)` or hex usages left in any `.vue`.
- OQ-UI-2 (favicon fringe) — round 1 decoded the PNG, found 1,216 low-alpha light pixels ringing OUTSIDE the opaque disc (max opaque r=222.1) = removebg halo, and zeroed them with a silhouette-targeted alpha pass (0 pixels changed inside r<215). Round 2 was needed: a later probe showed the opaque edge ring (r217–227) is 100% dark, so the remaining 1,815 light semi-transparent pixels were JPEG colour bleed, not the design's AA as first assumed. De-fringed them (radial colour decontamination + sub-6%-alpha clip; light fringe 1,815 → 26, all legitimate interior artwork AA). Round 3 (post-review): file moved to `app/public/cyo-logo.png` — root `public/` is never mounted with `srcDir: 'app'` on this Nuxt version, so logo/watermark/favicon had been broken images on every page (pre-existing bug; `/cyo-logo.png` 302'd to `/login`). Now serves `200 image/png`. Backups: `/tmp/opencode/cyo-logo.orig.png` (original), `cyo-logo.prefixx.png` (pre-clip).
- Headless SSR checks (curl, since the verify scripts don't pin header markup): shared header + wordmark + active nav + name + Sign out on all 8 signed-in pages; `/join` renders brand chrome only (no `app-nav`/`header-user`/`count-chip`); `/login` has watermark, eye `aria-label="Show password"`, favicon `rel="icon"`, and NO green bar; with one pending row inserted, the roster HTML carries `count-chip` showing 1; after deleting it the chip is absent. All PASS.
- Environment recovery (not code): the 5433 Postgres the project expected was gone. Rebuilt as docker container `cyo-pg` (postgres:18-alpine, trust auth, `-p 5433:5432`, volume `cyo_pg_data` mounted at `/var/lib/postgresql` per the v18 image convention, `--restart unless-stopped`) via Docker Desktop, which this session started. `.env` is back to its original no-password `@127.0.0.1:5433` shape. Side effects to be aware of: the user's `arch-ai-*` containers auto-started with Docker Desktop; debug leftovers exist on native PG18 (`cyo` role, `cyo_membership` db on :5432) and can be dropped.

## Plan Change Log

- 2026-12-14, post-review patch round (loop 1): fixed 4 confirmed Quick-lens findings (error-hint and password-gutter CSS specificity; eye-toggle focus; favicon light-fringe) + DESIGN.md 8px underline offset, and fixed a static-asset bug found during patch verification (root `public/` is never mounted when `srcDir: 'app'` — moved the roundel to `app/public/`; the `publicDir` config option is unsupported in Nuxt 3.21 and was NOT used). Re-ran the full Verification block: green.

## Review Triage Log

Quick lens (ses_d8ca19180ffeld8lB58MN51PR8), 8 findings, each verified at the cited location before verdict. Baseline diff `8ae0fe80..working tree`.

| # | Finding | Verdict | Basis / action |
|---|---------|---------|----------------|
| 1 | Favicon halo persists at 100–128px | **Accept → Patched** | Half-true: opaque edge ring r217–227 is 100% dark, and 1,815 semi-transparent light pixels (lum>170, alpha 1–150) ringed the disc = JPEG colour bleed, not artwork AA. Fixed by radial colour decontamination (751 px repainted from interior opaque artwork, `/tmp/opencode/png-defringe.cjs`) + clipping 3,407 sub-6%-alpha ringing pixels (`png-clip-alpha.cjs`). Light fringe now 26 px, all interior artwork AA. Tooling under /tmp/opencode; check script verdict no longer flags fringe. |
| 2 | Error hints render muted grey, not red (`.field .hint` beats `.field-error`) | **Accept → Patched** | Confirmed: (0-2-0) vs (0-1-0); all MemberForm error spans carry `class="hint field-error"`. Selector now `.field .hint.field-error`; rule verified in the dev-served stylesheet. |
| 3 | Eye toggle: focus restoration dead on mouse click | **Accept → Patched** | Confirmed: mousedown moves focus to the button, so `hadFocus` is always false for mouse users. Added `@mousedown.prevent` to the eye button — focus stays on the input, restoration path now fires; keyboard behaviour unchanged. |
| 4 | Password text underlaps the eye button | **Accept → Patched (worse than reported)** | `.field input[type='password']` (0-2-1) `padding: 8px 10px` shorthand beat `.pw-field input` (0-1-1) → effective gutter was 10px, not the 34px guessed. Selector now `.pw-field input[type='password'], .pw-field input[type='text']` (0-2-1, later in source), 46px gutter wins. |
| 5 | Title copy lost on submissions index / member detail | **Reject** | Contradicted by code: `<h1 class="page-title">Submissions</h1>` (submissions/index.vue:31) and `<h1 class="page-title">{{ m.full_name }}</h1>` (members/[id]/index.vue:109). |
| 6 | Dead CSS: `.login-card h2`, `.login-footer` | **Reject** | Both used by join.vue: success-card `<h2>` (line 57) inside `.login-card`, and `<footer class="login-footer">` (line 87). Reviewer checked login.vue only. |
| 7 | Active underline lacks DESIGN.md 8px offset; comment overstates token compliance; hex in components | **Split → offset patched, rest rejected** | Offset claim true: DESIGN.md:148 says "3px, 8px offset", padding-bottom was 6px → `.app-nav a` now `padding: 6px 2px 8px` (mobile's 12px already ≥8px). Hex claims false: all 20 hex in main.css are `:root` `--raw-*` declarations; zero hex literals in any `.vue`; comment is accurate. |
| 8 | Chip fetch not gated by `auth.user` | **Reject** | By design and INV-safe: `AppHeader` renders only on auth-plugin-gated pages; login/join pass `brandOnly` → `useFetch` never called there (INV-1); endpoint gates server-side; chip is count-only (INV-5). Race outcomes show 0, no leak. Documented in the composable's header comment. |

Self-caught during patch verification (not in the lens run): **static assets never served** — with `srcDir: 'app'`, Nuxt 3.21 mounts only `<srcDir>/public` (verified: `getLayerDirectories` → `app/public`; the `publicDir` config option is force-disabled by the schema, NUXT_B5014), so `/cyo-logo.png` 302'd to `/login` and every logo/watermark/favicon was a broken image — a pre-existing app bug that REQ-03 made visible. Fixed: `public/cyo-logo.png` → `app/public/cyo-logo.png`, root `public/` removed, rationale documented in `nuxt.config.ts`. Verified `HTTP 200 image/png` with valid signature.

Post-patch Verification re-run: `npx nuxi typecheck` exit 0; verify scripts 23/43/27/38/52, 0 failures; patched rules confirmed in the dev-served CSS; review diff regenerated at `/tmp/opencode/story-4.1-review-diff.patch`.

## Design Notes

- **pendingCount on the existing endpoint**: `pending.length` from the queue is capped at 50 (`QUEUE_LIMIT`), so the chip could under-count; an uncapped COUNT integer on the same gated endpoint keeps the chip exact and INV-5-clean (count only, no new surface).
- **Header count freshness**: component remounts per page but the keyed `useFetch` caches app-wide; `AppHeader` watches `route.path` and calls the composable's refresh, plus explicit refreshes after approve/reject — covers the mock's "chip ticks to 2" flow without polling.
- **Token rename strategy**: component rules keep today's class names; old variable names disappear. Inline styles referencing old vars get replaced with semantic tokens or a small class (`.banner-success`).
- **Login has no green header** per DESIGN.md ("centered card … quiet background") and the approved mock; the watermark is the decorative logo at 12%.

## Verification

**Commands:**
- `npx nuxi typecheck` -- expected: clean
- `bash scripts/verify-s1.sh && bash scripts/verify-s2.sh && bash scripts/verify-s3.sh && bash scripts/verify-e02-s1.sh && bash scripts/verify-e03-s1.sh` -- expected: all checks pass (needs Postgres up, `.env`, `npm run db:migrate && npm run db:seed`, `npm run dev` on :3000)
- `grep -nE '#[0-9a-fA-F]{3,8}' app/assets/main.css | grep -v -- ':\s*--raw'` reviewed against the `:root` block -- expected: no hex outside `:root`
- `curl -s -o /dev/null -w '%{http_code} %{content_type}' http://127.0.0.1:3000/cyo-logo.png` (dev server up) -- expected: `200 image/png` (asset lives in `app/public/`; a 302 to /login means the public dir is not mounted)

**Manual checks (no browser in this env — ask the user to run):**
- Sign out → new centered login with watermark, roundel chip, working eye; sign in → one green header on every page with gold active underline and name at right; create a pending via /join → gold chip counts it, approving drops it; tab shows roundel favicon legible at 32–64px (OQ-UI-2)
- Login page with devtools open: no failed request for `/cyo-logo.png` (watermark, card chip and favicon all load); click the eye with the caret mid-password → type stays visible and caret position holds; error a member form submit → field hints turn red (not grey)
