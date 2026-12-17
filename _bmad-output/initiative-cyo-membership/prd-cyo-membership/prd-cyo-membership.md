---
title: "CYO Membership"
template: prd
label: "Initiative PRD"
version: 1.5.0
status: final
created: 2026-12-10
updated: 2026-12-10
sources:
  - CYO-FORM.jpg
---

# CYO Membership

## Table of Contents

- [Problem and users](#problem-and-users) — who has the problem, what it costs, users and non-users
- [OKRs](#okrs) — what the delivery must prove, three bands per key result
- [Scope and non-goals](#scope-and-non-goals) — in now / later / never
- [Invariants](#invariants) — binary rules every epic inherits
- [Shared nouns and seams](#shared-nouns-and-seams) — Member, scan, submission; outside systems
- [Journeys](#journeys) — digitize a form, register online, find a member, add manually
- [Capabilities Matrix](#capabilities-matrix) — CAP-N mapped to epics and OKRs
- [Epic map](#epic-map) — E01–E03, first epic, saved details
- [Deferred decisions and risks](#deferred-decisions-and-risks) — open questions with owners, whole-initiative risks

## Problem and users

The secretaries of St. John the Baptist Parish CYO (Catholic Youth Organization, Archdiocese of Cape Coast — Akweley, Kasoa) keep membership records as photographed paper registration forms from the membership drive. About 15 forms exist; no member database exists.

- Finding one member's details means opening scanned files one by one — no search, no filter, no list.
- There is no single source of truth for who is a member, their section, or their activities.
- New signups have no online path and no approval step; paper forms wait in a pile until someone opens them.

This PRD is read by the two CYO secretaries (users), the developer, and the architect; it builds on the [CYO registration form](CYO-FORM.jpg) and the setup conversation of 2026-12-10.

**Users:** the two secretaries — they receive forms, approve new members, and look up member details (contact, guardian, medical, activities) for event planning and communication. They work from laptops and phones on a hosted responsive web app.

**Non-users:** members (mostly minors) and parents/guardians have no accounts and never log in.

**Why now:** the drive just closed and its paper pile is the current record; every future drive adds to it. [ASSUMPTION: drives repeat at least annually]

## OKRs

Bands confirmed by the user 2026-12-10.

### OKR-1 — The secretary manages members from the app, not the paper pile

| KR | Measure | Today | Passable | Good | Excellent | Measured in production | Epics |
|---|---|---|---|---|---|---|---|
| KR-1.1 | Time to find a member's contact by name or phone | Rummaging through files; unmeasured | Under 30s for any member | Under 10s, including filter by section or activity | One screen shows member, guardian and activities in under 10s | Time 5 real lookups after E01 ships; re-read per epic | E01 |
| KR-1.2 | Paper form to confirmed searchable record | Manual: form unread until opened | Under 5 min per form | Under 2 min, extraction pre-fills 80% or more of fields correctly | Under 1 min | Time 5 real drive forms during E02 | E02 |
| KR-1.3 | Online submission to approved member | No online path | Under 1 min of secretary time per approval | Under 30s | Same, and the applicant is told the outcome | Time 5 submissions during E03 | E03 |

Counter-metrics:

- Correction rate on extracted fields (keeps KR-1.2 honest): the share of fields a secretary changes in review. If it exceeds 30%, extraction is not pre-filling and E02 falls back to blank entry with the scan attached.
- Active members missing a usable contact (member phone or guardian phone) (keeps KR-1.1 honest): under 5% of active members.

### OKR-2 — The membership data is complete and trustworthy

| KR | Measure | Today | Passable | Good | Excellent | Measured in production | Epics |
|---|---|---|---|---|---|---|---|
| KR-2.1 | Drive forms digitized | 0 of 15 | 15 of 15 within 2 weeks of E02 shipping | 15 of 15 within 1 week | Every future drive's forms digitized within 1 week | App count vs drive count | E02 |
| KR-2.2 | Membership number integrity | No numbers held in one place | Zero reused or missing numbers (INV-3) | Same, number visible on every record | Same, gapless series | App check at any time | E01, E03 |

## Scope and non-goals

**In now** (all three epics):

- Member registry: records carrying every field on the registration form (sections A–H); search and filter by name, phone, section, activity, status; manual add and edit; sequential membership numbers on approval; export of the full member list with contacts to PDF.
- Paper form digitization: upload a photo or scan, extraction proposes field values, a review screen confirms or corrects, the record saves with the scan attached.
- Online registration: a public web form mirroring the paper form; submissions land in a pending list; a secretary approves (number and section assigned) or rejects.
- Secretary access: login for the two secretaries, both with full rights, no role split.
- Hosted responsive web app on the decided stack: Nuxt 3 + TypeScript, Pinia, Nitro + Postgres. [ASSUMPTION: stack as fixed in AGENTS.md]

**Later** (each with what would bring it in):

- Export of a filtered subset (e.g. a section roster for an event) or a DOCX (editable) export of the full list — when PDF of the full list proves not enough.
- Notification to online applicants on approval or rejection — when a channel (email/SMS) is chosen.
- Member-facing portal (a member views their own record) — if the organization wants it.
- Membership fees or payments — never asked for; only if the organization starts charging.

**Never:**

- No desktop or mobile app — hosted web only.
- No member or parent logins — strictly internal.
- No payments or billing of any kind.

What a builder would assume is in and is not: payments, notifications, a member portal, multi-organization support, audit logs. The first request expected in review is "tell the applicant when their submission is decided?" — the answer for v1 is no; it sits in Later.

## Invariants

- **INV-1 — Members-only access:** The app shall require an authenticated secretary for every page except the public registration form.
- **INV-2 — Human-confirmed digitization:** The app shall not mark a scanned form confirmed until a secretary reviews and confirms its extracted fields.
- **INV-3 — Unique sequential numbers:** The app shall assign each approved member exactly one membership number from one sequential series without reusing or reassigning a number.
- **INV-4 — Source of record:** The app shall keep the original scan or online submission linked to the member record it produced.
- **INV-5 — Sensitive data stays internal:** IF member record data (including medical and guardian information) is requested, THEN the app shall serve it only to an authenticated secretary.

## Shared nouns and seams

| Noun | What it is | Major states | Record owner |
|---|---|---|---|
| Member | One registered person; sections A–E data of the form | active | App (Postgres) |
| Scan | A photo or scan of one paper form | uploaded, extracted, confirmed | App (file storage) |
| Submission | One online form submission | pending, approved, rejected | App (Postgres) |
| Section | Age band: Infant Jesus (6–11), Young Apostles (12–17), Christian Soldiers (18+) | fixed set | App (constant) |
| Activity | One interest from the form (Choir, Dancing, Quiz, Altar Servings, Bible Study, Marching/Drill, Drama, Sports, Visits to the Sick & Charity, Other) | fixed set + free text | App (constant + link) |
| Secretary | One of the two authenticated accounts, full rights | active | App (Postgres) |

```mermaid
erDiagram
    MEMBER ||--o{ ACTIVITY : "interested in"
    MEMBER }o--|| SECTION : "assigned to"
    MEMBER ||--o| SCAN : "digitized from"
    SUBMISSION ||--o| MEMBER : "approved into"
    SECRETARY ||--o{ SCAN : "confirms"
    SECRETARY ||--o{ SUBMISSION : "approves or rejects"
```

**Seams — systems outside this work:**

| System | What crosses | Who owns the other side |
|---|---|---|
| Hosting (app, Postgres, file storage) | Deploys and serves the app; stores scans | Provider — [OQ-3], chosen before E01 deployment |
| Text extraction for handwritten forms | A scan goes in; proposed field values come out | Service or library — [OQ-2], decided at E02 inception |

No payments, SMS, or email systems are touched in this delivery.

## Journeys

**UJ-1 — Digitize a paper form** (a secretary, on phone or laptop)
Starts with a photographed paper form; ends with a confirmed, searchable member record with the scan attached.
Upload the scan (E02) → extraction proposes every field (E02) → the secretary reviews and corrects each field (E02) → the record is confirmed and the member is active with a number (E02 on E01's registry).

**UJ-2 — Register online** (an applicant or parent → a secretary)
Starts at the public form; ends with an approved member or a rejected submission.
Applicant fills the public form (E03) → submits; the submission lands in the pending list (E03) → a secretary reviews it (E03) → approve: the member is active with a number and section (E03 on E01) — or reject: [OQ-5] what happens to a rejected submission.

```mermaid
flowchart LR
    A[Applicant fills public form] --> B[Submission pending]
    B --> C{Secretary reviews}
    C -->|approve| D[Member active + number + section]
    C -->|reject| E[Rejection handling - OQ-5]
```

**UJ-3 — Find a member** (a secretary)
Starts logged in; ends with the details in front of them for a call or event plan.
Search by name or phone, or filter by section or activity (E01) → open the member detail: contacts, guardian, religious info, emergency contact, medical, activities, photo consent (E01).

**UJ-4 — Add a member manually** (a secretary)
Starts from the member list; ends with an active member.
New member → fill the form's fields → save; the member is active and numbered on save (E01).

## Capabilities Matrix

| ID | Capability | Owning Epics | OKRs Moved |
|---|---|---|---|
| CAP-1 | Member registry: record, search, filter, manual add/edit, full-list export | E01 | OKR-1, OKR-2 |
| CAP-2 | Secretary access: login, internal-only pages | E01 | OKR-1 |
| CAP-3 | Paper form digitization: upload, extraction, review | E02 | OKR-1, OKR-2 |
| CAP-4 | Online registration and approval: public form, pending list, approve/reject | E03 | OKR-1, OKR-2 |

## Epic map

Confirmed by the user 2026-12-10 ("everything is set up perfectly").

### E01: Foundation & member registry

Owns CAP-1, CAP-2. Delivers the hosted app, secretary login, and the member list and detail carrying every form field, with search, filter, manual add/edit, sequential numbers, and export of the full member list to PDF.
Check when done: a secretary finds any member by name or phone in under a minute, from a phone.
Moves OKR-1, OKR-2. Needs from other epics: nothing — it is first.

Saved for this epic:

- Decided stack: Nuxt 3 + TypeScript, Pinia, Nitro + Postgres (also fixed in AGENTS.md)
- Two secretary accounts, both full rights, no role split
- A manual addition is treated as an already-approved member and numbered on save
- Export of the full member list with contacts: PDF in v1; DOCX (editable) stays Later [ASSUMPTION: PDF-first split — proposed, not yet confirmed]
- Member record deletion: soft delete with restore — a secretary can bring a deleted member back, and the number is kept (OQ-4 settled by the user 2026-12-10)

### E02: Paper form digitization

Owns CAP-3. Delivers scan upload, extraction pre-fill, and the review screen that confirms or corrects every field before the record is saved with the scan attached.
Check when done: one real photographed form becomes a searchable record in under 5 minutes of secretary time.
Moves OKR-1, OKR-2. Needs E01 (registry and auth).

Saved for this epic:

- The ~15 drive forms are the first batch; KR-2.1 grades their digitization
- Extraction is a pre-fill; a secretary always confirms (INV-2)
- Handwriting is the source — the hardest case; phone photos are the primary input
- If the correction rate passes 30%, E02 falls back to blank entry with the scan attached (counter-metric on KR-1.2)

### E03: Online registration & approval

Owns CAP-4. Delivers the public form mirroring the paper form, the pending list, and the approve/reject step that assigns a number and section.
Check when done: an online submission becomes an approved member in under 5 minutes of secretary time.
Moves OKR-1, OKR-2. Needs E01 (registry, auth, numbering).

Saved for this epic:

- The public form mirrors CYO-FORM.jpg sections A–H; the "For Official Use Only" block is handled by the app, not the applicant
- A submission is visible only to secretaries until decided (INV-1)
- Rejection handling is open (OQ-5)

**First epic: E01** — E02 and E03 stand on its registry, auth, and numbering.

## Deferred decisions and risks

| ID | Decision or question | Owner | Needed by |
|---|---|---|---|
| OQ-1 | What a manual lookup costs today (the secretaries' estimate — time, missed follow-ups) | The user | Before E01 story refinement (sharpens KR-1.1 bands) |
| OQ-2 | Text-extraction approach or vendor for handwritten forms | Winston, with the user | E02 inception |
| OQ-3 | Hosting provider and budget | The user, with Winston | Before E01 deployment |
| OQ-5 | Rejection of an online submission: notify the applicant? keep the data? | The user | E03 story refinement |
| OQ-6 | Whether membership drives repeat on a schedule (seasonal load, planning) | The user | Nice to have before E03 |
| OQ-7 | Filtered-subset or DOCX export (rosters for events, editable lists) | The user | v2 consideration |

**Risks to the whole:**

- Handwritten extraction lands below the pre-fill bar → the review screen is the product, not an extra; E02 inception sets the accuracy bar and the fallback (blank entry with scan attached) is already in the epic. Owner: Winston at E02 inception.
- Minors' personal and medical data on a hosted service → INV-1 and INV-5 bound every epic; hosting is chosen with basic security, no analytics on member data. Owner: Winston at E01 inception.
- The two secretaries are the only users and the only approvers → keep flows one screen deep where possible; the journeys above are the ceiling. Owner: this PRD.
