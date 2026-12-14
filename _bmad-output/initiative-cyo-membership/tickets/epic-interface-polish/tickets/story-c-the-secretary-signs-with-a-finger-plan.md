---
title: 'Story 4.3 — The secretary signs with a finger'
type: feature
ticket: '3'
created: '2026-12-14'
status: built
baseline_revision: 'ecdbff1efa468f99ae05f6f5209452bae8850513'
route: 'full'
route_source: auto
risk: 'medium'
review: 'quick'
review_source: pinned
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - app/components/MemberForm.vue
  - app/pages/join.vue
  - server/utils/validation.ts
  - server/utils/registry.ts
  - scripts/verify-e03-s1.sh
  - _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/DESIGN.md
  - _bmad-output/initiative-cyo-membership/ux-system-cyo-ui-refresh/EXPERIENCE.md
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Traces:** E04-REQ-10, E04-REQ-11; INV-1, INV-2, INV-5

**Problem:** Secretary forms take a typed name as "signature"; the approved UX requires a finger-drawn signature on the secretary's four forms, and the epic's one deliberate behavior change drops the signature from the public `/join` form entirely.

**Approach:** A `SignaturePad` canvas component replaces the typed declaration input in `MemberForm` (secretary flows); the drawing ships as a PNG dataURL, is validated server-side and stored as `bytea` on the member (E02 scan precedent), served through a new gated route. `declared_by NOT NULL` stays satisfied: whenever a drawn signature arrives, the server itself writes `declared_by = 'Signed by {secretary name}'`. `/join` hides section H and its server path no longer requires a declaration.

## Boundaries & Constraints

**Always:** INV-1 (`/join` stays the only unauthenticated surface — removing its field adds no public behavior). INV-2 (digitize confirm still runs only after secretary review; the pad is added evidence, not a replacement of the review gate). INV-5 (signature bytes served only through an auth-gated route, same pattern as the digitize scan endpoint). The five `scripts/verify-*.sh` stay green with EXACTLY ONE exception: verify-e03-s1.sh:228's public-form assertion is updated to the new rule (form shows NO declaration/signature field, and a submission without `declared_by` succeeds). All other script lines untouched. API compatibility lane: secretary endpoints keep accepting a text `declared_by` with no signature (scripts do this; legacy rows keep their typed text); the drawn signature is additive. Settled by the plan as ticket-owner decision (OQ-UI-1): signature stored as PNG bytea on `members` via new migration 0004; `declared_by` derived server-side as `Signed by {secretary name}`.

**Never:** no change to the approval state machine or one-member-per-submission guard (E03); no change to `createMemberInTx` numbering or the confirm path's transaction (E02); no change to other A–H fields; no rewriting of historical rows (legacy typed `declared_by` stays until that member is re-saved with a drawing); nothing in story 4.4's territory (PDF export). `submission.form_data` history untouched — never stuff signature base64 into stored `form_data` JSON.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E04-REQ-10 | Draw + save (new/edit/approve/confirm) | Pad stroked, submit | Member saved; PNG stored on member; `declared_by` = `Signed by {secretary name}`; record page shows the drawing inline; survives reload | — |
| E04-REQ-10 | Empty pad on save | Any of the 4 forms, pad untouched | No submit; field error "Draw the signature before saving."; pad border flashes red | client-blocked |
| E04-REQ-10 | Forgery via API | `signature` present but not a decodable PNG, or decoded > 300 KB | 400 with `data.errors.signature` | server |
| E04-REQ-10 | Clear | Stroke, tap ✕ Clear | Canvas empties; pad counts as empty again | — |
| E04-REQ-11 | Open /join | Anonymous | No declaration/signature markup anywhere (no `H. Declaration`, no `f-signature`); rest of A–G form unchanged | — |
| E04-REQ-11 | Submit without declaration | Anonymous POST /api/join, no `declared_by` | Success receipt; row pending exactly as before | — |
| E04-REQ-11 | Extra/legacy field | POST /api/join still sending `declared_by` (old fixtures) | Accepted; stored in `form_data` as today; never required | — |
| INV-5 | Anonymous GET `/api/members/{id}/signature` | member with stored signature | 401; nothing served. Member without signature → 404 | unchanged gate pattern |
| INV-2 | Confirm before review | untouched | unchanged E02 flow; pad only adds evidence on confirm | — |
| Compat | Scripts' text-only payloads | POST/PATCH/approve/confirm with text `declared_by`, no signature | Behave exactly as today (text stored verbatim, no drawing on record) | — |

</frozen-after-approval>

## Code Map

- `app/components/MemberForm.vue` — FormState `declared_by` (60–61, 107–109); H section markup 440–460 (text input `f-signature`); client validation `!form.declared_by.trim()` (199); `buildPayload` includes both decl fields (184–185); props `hideSection` exists (64–76) — add sibling `hideDeclaration`. Keep the H heading and date input; swap only the input for the pad.
- `app/pages/join.vue:77–83` — passes `hide-section`; add `hide-declaration`. POST body spread unchanged.
- NEW `app/components/SignaturePad.vue` — canvas per DESIGN.md §Components: white card, dashed border, dotted signing line + "Sign here" caption, ✕ ghost Clear, ~180px, stroke `var(--primary-deep)`; `touch-action: none`; pointer events + `setPointerCapture`; `aria-label="Signature pad"`; exposes `isEmpty()` / `toDataURL('image/png')`; backing store sized once on mount (× devicePixelRatio) so resize only scales.
- `server/utils/validation.ts` — `validateMemberForm(body, opts)` (76–93): relax `declared_by` (92–93) when opts say so (join) OR when `signature` is present; validate `signature` as dataURL → base64-decoded PNG (magic `89 50 4E 47`) ≤ 300 KB; add decoded bytes + mime to `MemberFormValues` (46, 187).
- `server/api/join.post.ts:72` — pass `requireDeclaration: false`; store `form_data` as today (applicant text kept if sent).
- `server/utils/registry.ts` `createMemberInTx` (20–65) — INSERT `signature`/`signature_mime` when present in `v`; numbering/lock/activities untouched.
- Secretary endpoints — `members.post.ts:23`, `members/[id].patch.ts:31`, `submissions/[id]/approve.post.ts:20-60`, `digitizations/[id]/confirm.post.ts:28-59`: after `requireAuth`, when `v.signature` present set `v.declared_by = \`Signed by ${secretary.name}\`` before create/patch; patch: UPDATE signature only when present (never clear); confirm: strip `signature` from the `form_data` json it stores (59). `secretary.name` comes from `requireAuth` (auth.ts 87–113).
- NEW `server/api/members/[id]/signature.get.ts` — copy `digitizations/[id]/scan.get.ts` (10–28): `requireAuth`, select `signature, signature_mime`, 404 when null, `content-type` + `cache-control: private, no-store`.
- `server/api/members/[id].get.ts` — add `hasSignature` boolean (never bytes) to the mapped record.
- NEW `server/db/migrations/0004_member_signature.sql` — `ALTER TABLE members ADD COLUMN signature bytea NULL, ADD COLUMN signature_mime text NULL;` (runner `scripts/migrate.mjs`, idempotent style per 0001–0003).
- `app/pages/members/[id]/index.vue:221–233` — Declaration block: when `hasSignature`, inline `<img :src="\`/api/members/${id}/signature\`">` framed card (pattern: digitize/[id].vue:80) above the text/date lines; legacy records show today's text only.
- `app/assets/main.css` — pad card/line/caption tokens, `.pad-error` flash keyframes, `.sig-preview`; zero hex outside `:root`.
- `scripts/verify-e03-s1.sh:228` — THE one exception: assert public form does NOT contain `H. Declaration`/`f-signature` (still shows `A. Member's Information`); and drop `"declared_by"` from one valid /join fixture (≈L179) proving submit succeeds without it. Other four scripts + all other lines untouched — verify-s2:299 (text `declared_by` verbatim via PATCH) and e02-s1 digitize-review "H. Declaration" (secretary screen keeps the section) stay green by design.

## Tasks & Acceptance

**Execution:**
- [x] `server/db/migrations/0004_member_signature.sql` — signature bytea + mime columns on members
- [x] `server/utils/validation.ts` + `registry.ts` — optional `signature` (validated PNG dataURL → bytes), passthrough to INSERT; join path `requireDeclaration: false`
- [x] Secretary endpoints — server-side `Signed by {name}` derivation when signature present; patch stores/never clears bytes; confirm excludes signature from `form_data`; NEW gated `signature.get.ts`; `hasSignature` on the detail endpoint
- [x] `app/components/SignaturePad.vue` — canvas pad per DESIGN.md; then `MemberForm.vue` swap (pad replaces text input; empty pad blocks submit with "Draw the signature before saving." + red flash; `hideDeclaration` prop); `join.vue` passes it
- [x] `app/pages/members/[id]/index.vue` + `app/assets/main.css` — show stored drawing on the record; pad/preview styles
- [x] Update `scripts/verify-e03-s1.sh:228` exception + fixture; run full gate

**Acceptance Criteria:**
- E04-REQ-10: WHEN a secretary saves new/edit/approve/confirm with a drawn signature, the app shall store the drawing with the member and show it on the member record (survives reload). WHEN any of the four forms is saved with an untouched pad, the app shall block the submit and show "Draw the signature before saving." with a red-flashing pad border.
- E04-REQ-11: The public `/join` page shall contain no signature or declaration field, and an anonymous submission without any declaration shall succeed and land pending exactly as before.
- INV-5: An anonymous request for `/api/members/{id}/signature` returns 401; authenticated returns the PNG with `private, no-store`.
- Regression: five verify scripts green with ONLY the e03-s1:228 + /join-fixture exception changed; `npx nuxi typecheck` clean; legacy text-declaration API payloads behave as today.

## Design Notes

- **OQ-UI-1 settled (ticket owner: this plan):** PNG dataURL → decoded `bytea` on `members` (mirrors `digitizations.scan` precedent); no new table; `declared_by NOT NULL` satisfied by server-written `Signed by {secretary name}`. `declaration_date` input stays as today.
- **API compatibility lane:** enforcement of "drawn signature required" is CLIENT-side (the four forms can't submit without it) while the server keeps accepting text `declared_by` alone — this is what keeps the four other verify scripts green untouched and lets legacy rows survive. Server still validates any `signature` that does arrive (PNG magic, size cap).
- **Edit forces a fresh signature:** editing any member (legacy included) requires drawing again per the story matrix; the re-save replaces stored bytes and rewrites `declared_by`. Legacy text remains displayed until then.
- **Pad ink = `var(--primary-deep)`** — DESIGN.md's `#0C3B21` is the token value, not a new hex (hex-outside-`:root` rule from story 4.1 stands).
- Pad sizing once-on-mount avoids clearing the drawing on resize; CSS scales the bitmap.

## Verification

**Commands:**
- Environment: Postgres runs in docker container `cyo-pg` (needs `export DOCKER_CONTEXT=desktop-linux`); dev server via `setsid nohup npm run dev` on :3000; secretary login name/password come from `.env` (`SECRETARY_1_NAME` / `SECRETARY_1_PASSWORD`, read the way `scripts/verify-*.sh` read them — never pasted here); migration applies automatically on dev-server boot — after changing migrations, restart the server.
- `npx nuxi typecheck` — clean
- Apply migration (`scripts/migrate.mjs` style used in story setup), then `bash scripts/verify-s1.sh && bash scripts/verify-s2.sh && bash scripts/verify-s3.sh && bash scripts/verify-e02-s1.sh && bash scripts/verify-e03-s1.sh` — all green, only the sanctioned e03-s1 exception lines differ from HEAD version
- Curl matrix (session cookie): POST `/api/members` with `signature: "data:image/png;base64,<valid PNG>"` and no `declared_by` → 201, DB `declared_by = 'Signed by Akorfa'`; `signature: "data:image/png;base64,garbage"` → 400 `data.errors.signature`; GET `/api/members/{id}/signature` → 200 `image/png` + `no-store`, anonymous → 401, member without drawing → 404; anonymous POST `/api/join` without `declared_by` → success + pending row; `/join` HTML grep: no `H. Declaration`, no `f-signature`

**Manual checks (phone or device emulation — ask the user):** draw on pad while page scrolls elsewhere — page must not scroll during strokes inside the pad; Clear empties; approve a submission drawn-signed → member numbered, record shows the drawing after reload; empty pad → error + flash on all four forms.

## Plan Change Log

- 2026-12-14 (review round): Verification section's environment line embedded the real secretary password literal — violates the AGENTS.md secrets policy; amended to name `SECRETARY_1_NAME`/`SECRETARY_1_PASSWORD` in `.env` instead (no code affected; KEEP: everything else in the diff).

## Review Triage Log

Quick lens (ses_d8c0e7feeffeTp4H7l6TaSUuw2), 8 findings, each verified against code before verdict. Diff `ecdbff1` → working tree (`/tmp/opencode/story-4.3-review-diff.patch`).

| # | Finding | Verdict | Route | Evidence / action |
|---|---------|---------|-------|-------------------|
| 1 | Focusable ✕ Clear sits inside the `aria-hidden="true"` hint row — screen readers skip the only Clear control while it stays in tab order; repo precedent (join honeypot) pairs aria-hidden with tabindex="-1" | **medium** | patch | Confirmed in `SignaturePad.vue` template: button nested in the aria-hidden div. Fix: take `aria-hidden` off the row and move it to the decorative caption/line only. |
| 2 | Clear renders bottom-right, violating DESIGN.md §Components "Clear (ghost) bottom-left" | **false** | reject | DESIGN.md contradicts itself: its own token spec (lines 102–106, the machine-readable definition) says hintLine caption left, "✕" right — which the code follows. No implementation can satisfy both lines; the code violates neither canon. |
| 3 | No primary-pointer/multi-touch guard: a second finger retargets the stroke (stray slash across the drawing) and lifting the first finger kills an ongoing stroke | **medium** | patch | Confirmed: `onDown` runs unconditionally, overwrites `lastX/lastY` + capture for any pointerId; `onUp` clears `drawing` on any lift. Phones are first-class (EXPERIENCE.md). Fix: ignore non-primary pointers in down/move/up. |
| 4 | Visible "Signature *" label lost its programmatic association (label no `for`; canvas is not a labelable element) | **low** | patch | Confirmed in `MemberForm.vue` diff: bare `<label>`; only the canvas `aria-label` names the control. Direct fix: `aria-labelledby` the canvas to the label's id. |
| 5 | Server-rejected `errors.signature` never clears while the user redraws — `@stroke` handler deletes only `errors.declared_by`, contradicting its own comment | **low** | patch | Confirmed in `clearSignatureError`. Direct fix: delete `errors.signature` too. |
| 6 | Frozen matrix row "Forgery via API" not met for non-string `signature`: `{signature: 42}` is treated as absent (typeof check → `''`) and a text-only-valid payload 201s with the forged key silently ignored | **medium** | patch | Confirmed at `decodeSignature`: `typeof value === 'string' ? … : ''`. Contract says present-but-not-decodable → 400 with `data.errors.signature`. Direct fix: reject when the key is present with a non-string, non-null value. |
| 7 | Base64 decode happens before the 300 KB cap — allocation spike unbounded for authenticated requests | **low** | patch | Confirmed: `Buffer.from` first, length check after. Direct fix: pre-check the encoded length (`> 4/3 × cap`) before decoding. |
| 8 | A tap (pointerdown, no move) leaves no dot and doesn't set `hasInk` — user sees a mark-less pad and an unexplained block | **low** | patch | Confirmed in `onDown`: point recorded, nothing drawn, `hasInk` only flips in `onMove`. Standard pad behavior seeds a dot; direct fix. |

Also fixed in this round by the facilitator (finding was against the plan file itself, outside the code): the Verification section's embedded password literal — see Plan Change Log.

**Patch round (2026-12-14):** findings 1, 3–8 patched by the implementer (aria-hidden narrowed to the caption only; `isPrimary` guards in down/move/up; tap seeds a visible dot and counts as ink; label wired via `labelledBy` → canvas `aria-labelledby`; stroke clears `errors.signature`; non-string `signature` → 400 `data.errors.signature`; encoded-length pre-check before decode). Plus the plan's own secrets-policy fix (Plan Change Log). Full gate re-run green: typecheck exit 0; verify scripts 23/43/27/38/52 passed, 0 failed; curl matrix re-confirmed incl. the new 400 paths (`signature: 42`/`{}` → 400, huge → 400 pre-check) and gating (200 image/png authenticated, 401 anonymous).
