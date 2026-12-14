#!/usr/bin/env bash
# verify-e03-s1.sh — I/O matrix checks for the story "A submission becomes a member".
#
# Prereqs: database migrated + seeded (npm run db:migrate && npm run db:seed)
# and the dev server running (npm run dev, default port 3000).
#
# Rerun-safe: every fixture submission carries the per-run token in its
# full_name (and the global-cap seeds as well), so the EXIT trap deletes
# exactly this run's rows (submissions first — they reference the approved
# members) and rewinds number_series behind the highest surviving number.
#
# The per-IP rate limit is exercised by rotating x-forwarded-for per phase, so
# each test owns a private IP and never trips another test's counter.
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-3000}"
BASE="http://127.0.0.1:${PORT}"

get_env() { sed -n "s/^[[:space:]]*$1=//p" "$ROOT/.env" | head -1; }
DB_URL="$(get_env DATABASE_URL)"
SECRETARY_1_NAME="$(get_env SECRETARY_1_NAME)"
SECRETARY_1_PASSWORD="$(get_env SECRETARY_1_PASSWORD)"

if [ -z "$DB_URL" ] || [ -z "$SECRETARY_1_NAME" ] || [ -z "$SECRETARY_1_PASSWORD" ]; then
  echo "ERROR: $ROOT/.env is missing (DATABASE_URL / SECRETARY_1_NAME / SECRETARY_1_PASSWORD)." >&2
  exit 2
fi

if [ -d /tmp/opencode ]; then
  TMP="$(mktemp -d /tmp/opencode/verify-e03-s1.XXXXXX)"
else
  TMP="$(mktemp -d)"
fi
JAR="$TMP/jar.txt"
cleanup() {
  # Fixtures only — full_name carries the per-run token. Submissions reference
  # members, so they go first; then the approved members (member_activities
  # cascades); then rewind the series like verify-e02-s1.sh does.
  psqlq "DELETE FROM submissions
         WHERE (form_data->>'full_name' LIKE 'E03 Smoke %' AND form_data->>'full_name' LIKE '%$RUN%')
            OR form_data->>'full_name' = 'E03 Cap $RUN';
         DELETE FROM members WHERE full_name LIKE 'E03 Smoke %' AND full_name LIKE '%$RUN%';
         UPDATE number_series SET next = (SELECT COALESCE(MAX(number), 0) + 1 FROM members)
         WHERE id = 1 AND next > (SELECT COALESCE(MAX(number), 0) + 1 FROM members)" >/dev/null
  rm -rf "$TMP"
}

# Per-run token: fixture names embed it in full, phones as 024<token><n>.
RUN="$(date +%s)$((RANDOM % 90000 + 10000))"
trap cleanup EXIT

PASS=0
FAIL=0
check() { # name, 0=pass
  if [ "$2" -eq 0 ]; then PASS=$((PASS + 1)); echo "PASS  $1"
  else FAIL=$((FAIL + 1)); echo "FAIL  $1"; fi
}

# HTTP request helper: req METHOD URL [extra curl args...]  -> sets CODE and BODY
req() {
  local method="$1" url="$2"
  shift 2
  local out
  out="$(curl -s --max-time 60 -X "$method" -w $'\n%{http_code}' "$@" "$url")"
  CODE="${out##*$'\n'}"
  BODY="${out%$'\n'*}"
}

# Binary GET: body -> file, headers -> .hdr file; echoes the status code.
req_file() { # url jar-file out-file [extra curl args...]
  local url="$1" jar="$2" out="$3"
  shift 3
  curl -s --max-time 60 -o "$out" -D "$out.hdr" -w '%{http_code}' -b "$jar" "$@" "$url"
}

# JSON dotted-path getter from stdin; exit 3 = missing/unparseable
json_get() {
  python3 -c '
import sys, json
try:
    d = json.load(sys.stdin)
    for k in sys.argv[1].split("."):
        if isinstance(d, list):
            d = len(d) if k == "length" else d[int(k)]
        else:
            d = d[k]
except Exception:
    sys.exit(3)
if d is None:
    sys.exit(4)
print(d)
' "$1"
}

# Membership test: does queue FIELD (pending/rejected) contain submission ID?
json_has_id() { # body-json field id
  python3 -c '
import sys, json
d = json.loads(sys.argv[1])
ids = [x["id"] for x in d.get(sys.argv[2], [])]
sys.exit(0 if int(sys.argv[3]) in ids else 1)
' "$1" "$2" "$3"
}

psqlq() { psql -v ON_ERROR_STOP=1 -X -tAc "$1" "$DB_URL" 2>/dev/null; }

# Extract text from a PDF (same reconstruction as verify-e02-s1.sh).
# pdf_extract FILE NEEDLE -> 0 when the needle is in the reconstructed text.
pdf_extract() {
  python3 - "$1" "$2" <<'PYEOF'
import re, sys, zlib

data = open(sys.argv[1], "rb").read()
parts = []
for m in re.finditer(rb"stream\r?\n(.*?)endstream", data, re.S):
    raw = m.group(1)
    try:
        raw = zlib.decompress(raw)
    except zlib.error:
        pass
    text = raw.decode("latin-1", "replace")
    for h in re.finditer(r"<([0-9A-Fa-f]+)>", text):
        hx = h.group(1)
        if len(hx) % 2:
            hx += "0"
        parts.append(bytes.fromhex(hx).decode("latin-1", "replace"))
    for l in re.finditer(r"\((?:[^()\\]|\\.)*\)", text):
        s = l.group(0)[1:-1]
        s = re.sub(r"\\([nrtbf()\\])", lambda x: {"n": "\n", "r": "\r", "t": "\t",
             "b": "\b", "f": "\f"}.get(x.group(1), x.group(1)), s)
        s = re.sub(r"\\([0-7]{1,3})", lambda x: chr(int(x.group(1), 8)), s)
        parts.append(s)

joined = "".join(parts)
sys.exit(0 if sys.argv[2] in joined else 1)
PYEOF
}

# Public submit from a chosen IP: join_post JSON-FILE IP -> sets CODE, BODY.
join_post() {
  req POST "$BASE/api/join" -H 'Content-Type: application/json' \
    -H "x-forwarded-for: $2" --data-binary @"$1"
}

sub_id_by_name() { # exact full_name -> id (empty when absent)
  psqlq "SELECT id FROM submissions WHERE form_data->>'full_name' = '$1' ORDER BY id DESC LIMIT 1"
}

# Wait for the dev server to come up.
for _ in $(seq 1 60); do
  if curl -s -o /dev/null --max-time 2 "$BASE/login"; then break; fi
  sleep 1
done
req GET "$BASE/login"
if [ "$CODE" != "200" ]; then
  echo "ERROR: dev server not reachable at $BASE (is 'npm run dev' running?)" >&2
  exit 2
fi

# ---- fixtures: a valid join payload (NO section — E03-REQ-02) and the
# ---- reviewed approve payload (secretary adds the section) for two members.
python3 - "$TMP/join.json" "$RUN" <<'PYEOF'
import json, sys
json.dump({
  "full_name": f"E03 Smoke {sys.argv[2]}",
  "preferred_name": "Smoky",
  "dob": "2010-05-06",
  "age": 16,
  "gender": "Female",
  "member_phone": f"024{sys.argv[2]}1",
  "guardian_name": f"Guardian Smoke {sys.argv[2]}",
  "guardian_relationship": "Mother",
  "guardian_phone": f"024{sys.argv[2]}3",
  "baptized": True,
  "activities": ["Quiz", "Other"],
  "other_text": "Pottery",
  "photo_consent": "agree",
  # E04 story 4.3 exception: NO declared_by — the public form has no
  # declaration field, and submitting without one must succeed (E04-REQ-11).
  "declaration_date": "2026-12-11"
}, open(sys.argv[1], "w"))
PYEOF
sed "s/E03 Smoke /E03 Smoke Two /; s/Guardian Smoke /Guardian Smoke Two /" "$TMP/join.json" > "$TMP/join2.json"

python3 - "$TMP/form.json" "$RUN" <<'PYEOF'
import json, sys
json.dump({
  "full_name": f"E03 Smoke {sys.argv[2]}",
  "section": "Young Apostles (12\u201317)",
  "member_phone": f"024{sys.argv[2]}1",
  "guardian_name": f"Guardian Smoke {sys.argv[2]}",
  "guardian_relationship": "Mother",
  "guardian_phone": f"024{sys.argv[2]}3",
  "activities": ["Quiz", "Other"],
  "other_text": "Pottery",
  "photo_consent": "agree",
  "declared_by": "Guardian Smoke",
  "declaration_date": "2026-12-11"
}, open(sys.argv[1], "w"), ensure_ascii=False)
PYEOF
sed "s/E03 Smoke /E03 Smoke Two /; s/Guardian Smoke /Guardian Smoke Two /" "$TMP/form.json" > "$TMP/form2.json"

# invalid: no full name / section / signature
python3 -c "import json,sys; json.dump({'preferred_name': f'E03 Bad $RUN'}, open(sys.argv[1],'w'))" "$TMP/bad.json"
# any string field over 500 chars -> 400 (AD-8 cap lives on this route only)
python3 -c "import json,sys; json.dump({'full_name': 'A'*501}, open(sys.argv[1],'w'))" "$TMP/toolong.json"
# honeypot filled: the same valid body plus the hidden field
python3 -c "
import json
d = json.load(open('$TMP/join.json')); d['website'] = 'http://spam.example'
json.dump(d, open('$TMP/honeypot.json', 'w'))
"

echo "== INV-1 — anonymous submission routes are 401, /join still opens =="
req GET "$BASE/api/submissions"
check "unauthenticated queue is 401" $([ "$CODE" = "401" ] && echo 0 || echo 1)
req GET "$BASE/api/submissions/1"
check "unauthenticated review read is 401" $([ "$CODE" = "401" ] && echo 0 || echo 1)
req POST "$BASE/api/submissions/1/approve" -H 'Content-Type: application/json' -d '{}'
check "unauthenticated approve is 401" $([ "$CODE" = "401" ] && echo 0 || echo 1)
req POST "$BASE/api/submissions/1/reject"
check "unauthenticated reject is 401" $([ "$CODE" = "401" ] && echo 0 || echo 1)
req GET "$BASE/join"
check "the public /join page opens with no session" $([ "$CODE" = "200" ] && echo 0 || echo 1)

echo "== E03-REQ-01/02 — the public form renders A–H and never asks for the section =="
# E04 story 4.3 exception (the ONLY change to this script): the public form
# no longer shows ANY declaration/signature field — E04-REQ-11 inverts the old
# "shows H" rule; a submission without declared_by now succeeds (fixture below).
check "public form shows A–G but NO declaration/signature field" \
  $(grep -q "A. Member's Information" <<< "$BODY" && ! grep -q "H. Declaration" <<< "$BODY" && ! grep -q 'f-signature' <<< "$BODY" && echo 0 || echo 1)
check "public form asks for no section (no radios, no label)" \
  $(grep -q 'Christian Soldiers' <<< "$BODY" && echo 1 || { grep -q 'Section \*' <<< "$BODY" && echo 1 || echo 0; })

echo "== E03-REQ-03 — anonymous submit stores a pending row =="
COUNT_BASE="$(psqlq "SELECT COUNT(*) FROM submissions")"
join_post "$TMP/join.json" "10.60.1.1"
check "valid anonymous submit is 201 {ok:true}" \
  $([ "$CODE" = "201" ] && [ "$(json_get ok <<< "$BODY")" = "True" ] && echo 0 || echo 1)
SUB1="$(sub_id_by_name "E03 Smoke $RUN")"
check "pending row stored (psql, section empty — AD-8/E03-REQ-02)" \
  $([ -n "$SUB1" ] && [ "$(psqlq "SELECT status = 'pending' AND form_data->>'section' = '' AND submitted_ip = '10.60.1.1' FROM submissions WHERE id = $SUB1")" = "t" ] \
    && echo 0 || echo 1)
check "the row was newly stored" \
  $([ "$(psqlq "SELECT COUNT(*) FROM submissions")" = "$((COUNT_BASE + 1))" ] && echo 0 || echo 1)

echo "== AD-8 — invalid, oversized and honeypot posts store nothing =="
COUNT_BEFORE="$(psqlq "SELECT COUNT(*) FROM submissions")"
join_post "$TMP/bad.json" "10.60.2.1"
check "invalid payload is 400 with data.errors" \
  $([ "$CODE" = "400" ] && json_get 'data.errors.full_name' <<< "$BODY" >/dev/null 2>&1 && echo 0 || echo 1)
join_post "$TMP/toolong.json" "10.60.3.1"
check "a 501-char field is 400 with a field error" \
  $([ "$CODE" = "400" ] && json_get 'data.errors.full_name' <<< "$BODY" >/dev/null 2>&1 && echo 0 || echo 1)
join_post "$TMP/honeypot.json" "10.60.4.1"
check "filled honeypot gets 201" $([ "$CODE" = "201" ] && echo 0 || echo 1)
check "nothing was stored by any of the three" \
  $([ "$(psqlq "SELECT COUNT(*) FROM submissions")" = "$COUNT_BEFORE" ] && echo 0 || echo 1)

echo "== AD-8 — per-IP flood limit (6th store from one IP in 1h is 429) =="
FLOOD_OK=0
for n in 1 2 3 4 5; do
  sed "s/\"E03 Smoke $RUN\"/\"E03 Smoke ${RUN} f$n\"/" "$TMP/join.json" > "$TMP/flood.json"
  join_post "$TMP/flood.json" "10.60.5.1"
  [ "$CODE" = "201" ] && FLOOD_OK=$((FLOOD_OK + 1))
done
check "five stores from one IP succeed" $([ "$FLOOD_OK" = "5" ] && echo 0 || echo 1)
COUNT_BEFORE="$COUNT_BASE" # nothing may be added by the flood attempt below
join_post "$TMP/join.json" "10.60.5.1"
check "6th store from the same IP is 429 {ok:false}" \
  $([ "$CODE" = "429" ] && [ "$(json_get ok <<< "$BODY")" = "False" ] && echo 0 || echo 1)
check "the flood 429 stored nothing" \
  $([ "$(psqlq "SELECT COUNT(*) FROM submissions")" = "$((COUNT_BEFORE + 6))" ] && echo 0 || echo 1)

echo "== AD-8 — global cap: 100 stored in 24h turns everyone away (429) =="
psqlq "INSERT INTO submissions (form_data, submitted_ip)
       SELECT jsonb_build_object('full_name', 'E03 Cap $RUN'), '198.51.100.' || g
       FROM generate_series(1, 100) g" >/dev/null
COUNT_BEFORE_CAP="$(psqlq "SELECT COUNT(*) FROM submissions")"
join_post "$TMP/join.json" "10.60.6.1"
check "attempt while >=100 stored in 24h is 429 (fresh IP)" \
  $([ "$CODE" = "429" ] && [ "$(json_get ok <<< "$BODY")" = "False" ] && echo 0 || echo 1)
check "the cap 429 stored nothing" \
  $([ "$(psqlq "SELECT COUNT(*) FROM submissions")" = "$COUNT_BEFORE_CAP" ] && echo 0 || echo 1)
psqlq "DELETE FROM submissions WHERE form_data->>'full_name' = 'E03 Cap $RUN'" >/dev/null
join_post "$TMP/join.json" "10.60.7.1"
check "submissions flow again once the cap fixture is gone" $([ "$CODE" = "201" ] && echo 0 || echo 1)

echo "== secretary sign-in =="
req POST "$BASE/api/auth/login" -c "$JAR" -H 'Content-Type: application/json' \
  -d "{\"name\":\"$SECRETARY_1_NAME\",\"password\":\"$SECRETARY_1_PASSWORD\"}"
check "secretary 1 signs in" $([ "$CODE" = "200" ] && grep -q 'cyo_session' "$JAR" && echo 0 || echo 1)

echo "== E03-REQ-04/05 — the queue serves the submission, the review read shows every field =="
APPROVED_BEFORE="$(req GET "$BASE/api/submissions" -b "$JAR"; json_get approvedCount <<< "$BODY")"
req GET "$BASE/api/submissions" -b "$JAR"
check "pending submission appears in the queue with its name" \
  $(json_has_id "$BODY" pending "$SUB1" && grep -q "E03 Smoke $RUN" <<< "$BODY" && echo 0 || echo 1)
req GET "$BASE/api/submissions/$SUB1" -b "$JAR"
check "review read serves status + every submitted field" \
  $([ "$CODE" = "200" ] && [ "$(json_get status <<< "$BODY")" = "pending" ] \
    && [ "$(json_get 'form_data.full_name' <<< "$BODY")" = "E03 Smoke $RUN" ] \
    && [ "$(json_get 'form_data.guardian_name' <<< "$BODY")" = "Guardian Smoke $RUN" ] \
    && [ "$(json_get 'form_data.member_phone' <<< "$BODY")" = "024${RUN}1" ] \
    && [ "$(json_get 'form_data.other_text' <<< "$BODY")" = "Pottery" ] && echo 0 || echo 1)

echo "== E03-REQ-04 — a nonexistent id is 404 everywhere =="
req GET "$BASE/api/submissions/999999" -b "$JAR"
check "queue read of a missing row is 404" $([ "$CODE" = "404" ] && echo 0 || echo 1)
req POST "$BASE/api/submissions/999999/approve" -b "$JAR" -H 'Content-Type: application/json' --data-binary @"$TMP/form.json"
check "approve of a missing row is 404" $([ "$CODE" = "404" ] && echo 0 || echo 1)
req POST "$BASE/api/submissions/999999/reject" -b "$JAR"
check "reject of a missing row is 404" $([ "$CODE" = "404" ] && echo 0 || echo 1)

echo "== E03-REQ-09 — reject a pending submission =="
join_post "$TMP/join2.json" "10.60.8.1"
SUB2="$(sub_id_by_name "E03 Smoke Two $RUN")"
req POST "$BASE/api/submissions/$SUB2/reject" -b "$JAR"
check "reject on pending is 200 {ok:true,status:rejected}" \
  $([ "$CODE" = "200" ] && grep -q '"rejected"' <<< "$BODY" && echo 0 || echo 1)
check "rejected row records decided_by and decided_at (psql)" \
  $([ "$(psqlq "SELECT status = 'rejected' AND decided_by IS NOT NULL AND decided_at IS NOT NULL AND member_id IS NULL FROM submissions WHERE id = $SUB2")" = "t" ] \
    && echo 0 || echo 1)
req POST "$BASE/api/submissions/$SUB2/reject" -b "$JAR"
check "re-rejecting is 409" $([ "$CODE" = "409" ] && echo 0 || echo 1)
req GET "$BASE/api/submissions" -b "$JAR"
check "the rejected row moved to the rejected list" \
  $(json_has_id "$BODY" rejected "$SUB2" && ! json_has_id "$BODY" pending "$SUB2" && echo 0 || echo 1)

echo "== E03-REQ-12 — pending + rejected exist; list/search/export see nothing =="
LIST_BEFORE="$(req GET "$BASE/api/members" -b "$JAR"; json_get 'length' <<< "$BODY")"
req GET "$BASE/api/members?q=$RUN" -b "$JAR"
check "search finds no trace of the unapproved submissions" \
  $([ "$(json_get 'length' <<< "$BODY")" = "0" ] && echo 0 || echo 1)
curl -s --max-time 60 -o "$TMP/export-pending.pdf" -b "$JAR" "$BASE/api/members/export"
# PASS only when the response really is a PDF AND the needle is absent.
R1=1; head -c 4 "$TMP/export-pending.pdf" | grep -q '%PDF' && { pdf_extract "$TMP/export-pending.pdf" "E03 Smoke" || R1=0; }
check "export PDF is a real PDF and carries no trace of the submissions" "$R1"

echo "== E03-REQ-02/05 — the pages render (queue, review, no member section pre-filled) =="
req GET "$BASE/submissions" -b "$JAR"
check "queue page lists the pending submission" \
  $([ "$CODE" = "200" ] && grep -q "/submissions/$SUB1" <<< "$BODY" && echo 0 || echo 1)
req GET "$BASE/submissions/$SUB1" -b "$JAR"
check "review screen shows the A–H form seeded with an empty section" \
  $([ "$CODE" = "200" ] && grep -q 'Approve registration' <<< "$BODY" \
    && grep -q 'Reject submission' <<< "$BODY" \
    && grep -q "A. Member's Information" <<< "$BODY" && echo 0 || echo 1)

echo "== E03-REQ-06/07 — approve creates the numbered member through the shared registry =="
SERIES_START="$(psqlq "SELECT next FROM number_series WHERE id = 1")"
DISPLAY_EXPECT="$(printf 'CYO-%04d' "$SERIES_START")"
FD_BEFORE="$(psqlq "SELECT md5(form_data::text) FROM submissions WHERE id = $SUB1")"
req POST "$BASE/api/submissions/$SUB1/approve" -b "$JAR" -H 'Content-Type: application/json' --data-binary @"$TMP/form.json"
M1="$(json_get memberId <<< "$BODY")"
M1_NUM="$(json_get number <<< "$BODY")"
check "approve is 201 {ok,memberId,number,displayNumber}" \
  $([ "$CODE" = "201" ] && [ -n "$M1" ] && [ "$M1_NUM" = "$SERIES_START" ] \
    && [ "$(json_get displayNumber <<< "$BODY")" = "$DISPLAY_EXPECT" ] && echo 0 || echo 1)
check "member is active with the secretary-chosen section (psql)" \
  $([ "$(psqlq "SELECT deleted_at IS NULL AND section = 'Young Apostles (12–17)' FROM members WHERE id = $M1")" = "t" ] \
    && echo 0 || echo 1)
check "activities carried over with the Other text" \
  $([ "$(psqlq "SELECT COUNT(*) FROM member_activities ma JOIN activities a ON a.id = ma.activity_id WHERE ma.member_id = $M1 AND a.name = 'Other' AND ma.other_text = 'Pottery'")" = "1" ] \
    && echo 0 || echo 1)
check "submission linked, status/decided set (psql)" \
  $([ "$(psqlq "SELECT status = 'approved' AND member_id = $M1 AND decided_by IS NOT NULL AND decided_at IS NOT NULL FROM submissions WHERE id = $SUB1")" = "t" ] \
    && echo 0 || echo 1)
check "form_data was NEVER rewritten by the approve (AD-6)" \
  $([ "$(psqlq "SELECT md5(form_data::text) FROM submissions WHERE id = $SUB1")" = "$FD_BEFORE" ] && echo 0 || echo 1)
check "series advanced by exactly one" \
  $([ "$(psqlq "SELECT next FROM number_series WHERE id = 1")" = "$((SERIES_START + 1))" ] && echo 0 || echo 1)

echo "== E03-REQ-10 — a rejected submission can still be approved =="
req POST "$BASE/api/submissions/$SUB2/approve" -b "$JAR" -H 'Content-Type: application/json' --data-binary @"$TMP/form2.json"
M2="$(json_get memberId <<< "$BODY")"
M2_NUM="$(json_get number <<< "$BODY")"
check "approve-from-rejected is 201" $([ "$CODE" = "201" ] && [ -n "$M2" ] && echo 0 || echo 1)
check "the two approvals drew CONSECUTIVE numbers (KR-2.2)" $([ "$M2_NUM" = "$((M1_NUM + 1))" ] && echo 0 || echo 1)
check "series advanced by exactly two in total (INV-3)" \
  $([ "$(psqlq "SELECT next FROM number_series WHERE id = 1")" = "$((SERIES_START + 2))" ] && echo 0 || echo 1)

echo "== E03-REQ-08 / AD-7 — re-approve guards =="
req POST "$BASE/api/submissions/$SUB1/approve" -b "$JAR" -H 'Content-Type: application/json' --data-binary @"$TMP/form.json"
check "approving an approved submission is 409" $([ "$CODE" = "409" ] && echo 0 || echo 1)
req POST "$BASE/api/submissions/$SUB1/approve" -b "$JAR" -H 'Content-Type: application/json' --data-binary @"$TMP/bad.json"
check "invalid body on an approved row is 400 (validation before status check)" \
  $([ "$CODE" = "400" ] && json_get 'data.errors.full_name' <<< "$BODY" >/dev/null 2>&1 && echo 0 || echo 1)
check "still exactly one member per submission (psql)" \
  $([ "$(psqlq "SELECT COUNT(*) FROM members WHERE full_name LIKE 'E03 Smoke %' AND full_name LIKE '%$RUN%'")" = "2" ] && echo 0 || echo 1)
check "the 409 approvals burned no number" \
  $([ "$(psqlq "SELECT next FROM number_series WHERE id = 1")" = "$((SERIES_START + 2))" ] && echo 0 || echo 1)

echo "== E03-REQ-11 / INV-4 — the member links the submission back =="
req GET "$BASE/api/members/$M1" -b "$JAR"
check "member detail carries submissionId" \
  $([ "$CODE" = "200" ] && [ "$(json_get submissionId <<< "$BODY")" = "$SUB1" ] && echo 0 || echo 1)
req GET "$BASE/members/$M1" -b "$JAR"
check "member detail page shows the View submission link" \
  $([ "$CODE" = "200" ] && grep -q 'View submission' <<< "$BODY" && grep -q "/submissions/$SUB1" <<< "$BODY" && echo 0 || echo 1)

echo "== E03-REQ-12 tail — approved members ARE in the list; queue shows the approvals =="
req GET "$BASE/api/members?q=$RUN" -b "$JAR"
check "search finds the approved members now" $([ "$(json_get 'length' <<< "$BODY")" = "2" ] && echo 0 || echo 1)
req GET "$BASE/api/submissions" -b "$JAR"
check "approved count grew by exactly two; queue no longer lists them" \
  $([ "$(json_get approvedCount <<< "$BODY")" = "$((APPROVED_BEFORE + 2))" ] \
    && ! json_has_id "$BODY" pending "$SUB1" && ! json_has_id "$BODY" rejected "$SUB2" && echo 0 || echo 1)
req GET "$BASE/api/members" -b "$JAR"
check "member list grew by exactly the two approved members" \
  $([ "$(json_get 'length' <<< "$BODY")" = "$((LIST_BEFORE + 2))" ] && echo 0 || echo 1)

echo
echo "== $PASS passed, $FAIL failed =="
[ "$FAIL" -eq 0 ]
