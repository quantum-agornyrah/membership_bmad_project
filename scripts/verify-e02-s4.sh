#!/usr/bin/env bash
# verify-e02-s4.sh — story "The form reads itself (v2)": the extract route's
# gates (auth, id, switch, 409, one-vendor-read idempotence), the E02-REQ-09
# corrections diff, and the correction-rate summary + rate line.
#
# Prereqs: database migrated + seeded (npm run db:migrate && npm run db:seed)
# and the dev server running (npm run dev, default port 3000).
#
# Flag-ON prereq: the extract call-path checks run only when the server
# reports extractionEnabled: true — the script reads the flag from the
# metadata instead of guessing. To exercise them, start the server with
# EXTRACTION_ENABLED=1 set AND GEMINI_API_KEY unset or set to a bogus value,
# so NO real vendor call is ever possible and the failed-read checks (which
# depend on the read failing) hold. With the flag off the script still runs
# the gate checks (403) plus everything that does not need the switch.
#
# Rerun-safe: fixture names embed a per-run token, and everything the script
# creates is removed by the EXIT trap (digitizations first, then the two
# confirmed members, then the number_series is rewound to sit right behind
# the highest surviving number — same pattern as verify-e02-s1.sh).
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
  TMP="$(mktemp -d /tmp/opencode/verify-e02-s4.XXXXXX)"
else
  TMP="$(mktemp -d)"
fi
JAR="$TMP/jar.txt"
# Created digitizations / confirmed member ids, torn down on exit.
DIG_IDS=""
CONFIRMED_MEMBER_IDS=""
cleanup() {
  # digitizations reference the confirmed members — drop them first.
  if [ -n "$DIG_IDS" ]; then
    psqlq "DELETE FROM digitizations WHERE id = ANY(ARRAY[$DIG_IDS])" >/dev/null
  fi
  if [ -n "$CONFIRMED_MEMBER_IDS" ]; then
    # Hard-deleting the fixtures would punch holes in the series and break the
    # gapless checks of the other verify scripts — rewind the series.
    psqlq "DELETE FROM member_activities WHERE member_id = ANY(ARRAY[$CONFIRMED_MEMBER_IDS]);
           DELETE FROM members WHERE id = ANY(ARRAY[$CONFIRMED_MEMBER_IDS]);
           UPDATE number_series SET next = (SELECT COALESCE(MAX(number), 0) + 1 FROM members)
           WHERE id = 1 AND next > (SELECT COALESCE(MAX(number), 0) + 1 FROM members)" >/dev/null
  fi
  rm -rf "$TMP"
}
trap cleanup EXIT

# Per-run token: fixture names embed it in full, phones as 024<token><n>.
RUN="$(date +%s)$((RANDOM % 90000 + 10000))"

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

psqlq() { psql -v ON_ERROR_STOP=1 -X -tAc "$1" "$DB_URL" 2>/dev/null; }

# Multipart upload helper: upload_scan FILE MIME -> sets CODE and BODY.
upload_scan() {
  req POST "$BASE/api/digitizations" -b "$JAR" \
    -F "scan=@$1;type=$2;filename=form-photo"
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

# A tiny but real JPEG (SOI + EOI markers) — the server stores bytes verbatim.
python3 -c "open('$TMP/scan.jpg','wb').write(bytes.fromhex('ffd8ffdb004300ffffffffffffff' + 'ff'*256 + 'ffd9'))"

echo "== INV-1 — the extract route is gated =="
req POST "$BASE/api/digitizations/1/extract" -H 'Content-Type: application/json' -d '{}'
check "unauthenticated extract is 401 (auth runs before the switch check)" \
  $([ "$CODE" = "401" ] && echo 0 || echo 1)

req POST "$BASE/api/auth/login" -c "$JAR" -H 'Content-Type: application/json' \
  -d "{\"name\":\"$SECRETARY_1_NAME\",\"password\":\"$SECRETARY_1_PASSWORD\"}"
check "secretary 1 signs in" $([ "$CODE" = "200" ] && grep -q 'cyo_session' "$JAR" && echo 0 || echo 1)

echo "== fixtures — two pending uploads, nothing extracted yet =="
SERIES_START="$(psqlq "SELECT next FROM number_series WHERE id = 1")"
BASE_SUM="$(req GET "$BASE/api/digitizations" -b "$JAR"
  echo "$(json_get correctionsSummary.proposed <<< "$BODY") $(json_get correctionsSummary.changed <<< "$BODY")")"
BASE_PROPOSED="${BASE_SUM%% *}"
BASE_CHANGED="${BASE_SUM##* }"

upload_scan "$TMP/scan.jpg" image/jpeg
DIG_A="$(json_get id <<< "$BODY")"
[ -n "$DIG_A" ] && DIG_IDS="$DIG_A"
check "upload A is 201 (digitization $DIG_A)" $([ "$CODE" = "201" ] && [ -n "$DIG_A" ] && echo 0 || echo 1)
upload_scan "$TMP/scan.jpg" image/jpeg
DIG_B="$(json_get id <<< "$BODY")"
[ -n "$DIG_B" ] && DIG_IDS="$DIG_A,$DIG_B"
check "upload B is 201 (digitization $DIG_B)" $([ "$CODE" = "201" ] && [ -n "$DIG_B" ] && echo 0 || echo 1)
check "fresh rows store no proposals and no read marker (psql)" \
  $([ "$(psqlq "SELECT COUNT(*) FROM digitizations WHERE id IN ($DIG_IDS) AND proposals = '{}'::jsonb AND extracted_at IS NULL")" = "2" ] \
    && echo 0 || echo 1)

echo "== id validation — junk ids are 400 (before the switch check, either state) =="
req POST "$BASE/api/digitizations/abc/extract" -b "$JAR"
check "extract with a junk id is 400" $([ "$CODE" = "400" ] && echo 0 || echo 1)
req POST "$BASE/api/digitizations/2147483648/extract" -b "$JAR"
check "extract with a >int4 id is 400 (no Postgres range error)" \
  $([ "$CODE" = "400" ] && echo 0 || echo 1)

echo "== metadata carries the switch =="
req GET "$BASE/api/digitizations/$DIG_A" -b "$JAR"
FLAG="$(json_get extractionEnabled <<< "$BODY")"
case "$FLAG" in
  True)  check "metadata carries extractionEnabled ($FLAG)" 0; FLAG_ON=1 ;;
  False) check "metadata carries extractionEnabled ($FLAG)" 0; FLAG_ON=0 ;;
  *) echo "ERROR: metadata has no boolean extractionEnabled (body: $BODY)" >&2; exit 2 ;;
esac

if [ "$FLAG_ON" = "1" ]; then
echo "== flag ON — a failed read stores nothing (server has no usable key) =="
req POST "$BASE/api/digitizations/$DIG_A/extract" -b "$JAR"
case "$CODE" in 502|503) R=0 ;; *) R=1 ;; esac
check "extract without a usable key fails 502/503 (got $CODE)" $R
check "failed read stored no proposals and no marker (psql)" \
  $([ "$(psqlq "SELECT proposals = '{}'::jsonb AND extracted_at IS NULL FROM digitizations WHERE id = $DIG_A")" = "t" ] \
    && echo 0 || echo 1)

echo "== flag ON — one completed read, returned without a second vendor call =="
# Seed what a successful read writes: the proposals AND the marker together.
psqlq "UPDATE digitizations SET
         proposals = '{\"full_name\": \"E02s4 Seeded $RUN\", \"section\": \"Young Apostles (12–17)\", \"class_school\": \"St Peters Basic School\", \"baptized\": \"yes\", \"activities\": [\"Quiz\", \"Other\"], \"photo_consent\": \"agree\"}'::jsonb,
         extracted_at = now()
       WHERE id = $DIG_A" >/dev/null
req POST "$BASE/api/digitizations/$DIG_A/extract" -b "$JAR"
BODY1="$BODY"
# With no usable key ANY vendor call would be 502/503 — 200 proves the
# extracted_at short-circuit served the stored proposals instead.
check "seeded completed read extracts 200 with the stored proposals" \
  $([ "$CODE" = "200" ] && [ "$(json_get proposals.full_name <<< "$BODY1")" = "E02s4 Seeded $RUN" ] \
    && echo 0 || echo 1)
req POST "$BASE/api/digitizations/$DIG_A/extract" -b "$JAR"
check "second extract is 200 and byte-equal (no second vendor read)" \
  $([ "$CODE" = "200" ] && [ "$BODY" = "$BODY1" ] && echo 0 || echo 1)
check "no number burned by any extract" \
  $([ "$(psqlq "SELECT next FROM number_series WHERE id = 1")" = "$SERIES_START" ] && echo 0 || echo 1)
else
echo "== flag OFF — the switch gates the extract (403), nothing stored =="
req POST "$BASE/api/digitizations/$DIG_A/extract" -b "$JAR"
check "extract with the switch off is 403" $([ "$CODE" = "403" ] && echo 0 || echo 1)
check "403 stored nothing (proposals and marker untouched, psql)" \
  $([ "$(psqlq "SELECT proposals = '{}'::jsonb AND extracted_at IS NULL FROM digitizations WHERE id = $DIG_A")" = "t" ] \
    && echo 0 || echo 1)
# Seed the completed read for the corrections diff below (the flag-ON branch
# above already left it seeded).
psqlq "UPDATE digitizations SET
         proposals = '{\"full_name\": \"E02s4 Seeded $RUN\", \"section\": \"Young Apostles (12–17)\", \"class_school\": \"St Peters Basic School\", \"baptized\": \"yes\", \"activities\": [\"Quiz\", \"Other\"], \"photo_consent\": \"agree\"}'::jsonb,
         extracted_at = now()
       WHERE id = $DIG_A" >/dev/null
fi

echo "== E02-REQ-09 — the corrections diff records exactly what changed =="
# Confirms the seeded proposals with EXACTLY two edits: full_name extended and
# class_school swapped. baptized is sent as boolean true (maps to 'yes' — the
# trinary match must NOT flag it) and activities reordered (set compare must
# NOT flag it).
python3 - "$TMP/diff.json" "$RUN" <<'PYEOF'
import json, sys
json.dump({
  "full_name": f"E02s4 Seeded {sys.argv[2]} Darko",
  "section": "Young Apostles (12\u201317)",
  "class_school": "St Pauls Basic School",
  "member_phone": f"024{sys.argv[2]}5",
  "baptized": True,
  "guardian_name": f"Guardian S4 {sys.argv[2]}",
  "guardian_relationship": "Mother",
  "guardian_phone": f"024{sys.argv[2]}6",
  "activities": ["Other", "Quiz"],
  "other_text": "Pottery",
  "photo_consent": "agree",
  "declared_by": "Guardian S4",
  "declaration_date": "2026-12-14"
}, open(sys.argv[1], "w"), ensure_ascii=False)
PYEOF
req POST "$BASE/api/digitizations/$DIG_A/confirm" -b "$JAR" -H 'Content-Type: application/json' --data-binary @"$TMP/diff.json"
MEMBER_A="$(json_get memberId <<< "$BODY")"
[ -n "$MEMBER_A" ] && CONFIRMED_MEMBER_IDS="$MEMBER_A"
check "confirm of the seeded read is 201 (member $MEMBER_A)" \
  $([ "$CODE" = "201" ] && [ -n "$MEMBER_A" ] && echo 0 || echo 1)
check "corrections is exactly [class_school, full_name] — baptized and activities unflagged (psql)" \
  $([ "$(psqlq "SELECT corrections @> '[\"class_school\",\"full_name\"]'::jsonb AND jsonb_array_length(corrections) = 2 FROM digitizations WHERE id = $DIG_A")" = "t" ] \
    && echo 0 || echo 1)

if [ "$FLAG_ON" = "1" ]; then
  req POST "$BASE/api/digitizations/$DIG_A/extract" -b "$JAR"
  check "extract on a confirmed row is 409" $([ "$CODE" = "409" ] && echo 0 || echo 1)
fi

echo "== confirm WITHOUT proposals leaves corrections NULL (rate untouched) =="
python3 - "$TMP/plain.json" "$RUN" <<'PYEOF'
import json, sys
json.dump({
  "full_name": f"E02s4 Plain {sys.argv[2]}",
  "section": "Young Apostles (12\u201317)",
  "member_phone": f"024{sys.argv[2]}7",
  "guardian_name": f"Guardian S4 {sys.argv[2]}",
  "guardian_relationship": "Mother",
  "guardian_phone": f"024{sys.argv[2]}8",
  "activities": ["Quiz"],
  "photo_consent": "agree",
  "declared_by": "Guardian S4",
  "declaration_date": "2026-12-14"
}, open(sys.argv[1], "w"), ensure_ascii=False)
PYEOF
req POST "$BASE/api/digitizations/$DIG_B/confirm" -b "$JAR" -H 'Content-Type: application/json' --data-binary @"$TMP/plain.json"
MEMBER_B="$(json_get memberId <<< "$BODY")"
[ -n "$MEMBER_B" ] && CONFIRMED_MEMBER_IDS="$MEMBER_A,$MEMBER_B"
check "confirm without proposals is 201 (member $MEMBER_B)" \
  $([ "$CODE" = "201" ] && [ -n "$MEMBER_B" ] && echo 0 || echo 1)
check "corrections stays NULL without proposals (psql)" \
  $([ "$(psqlq "SELECT corrections IS NULL FROM digitizations WHERE id = $DIG_B")" = "t" ] \
    && echo 0 || echo 1)
check "series advanced by exactly two (the confirms, never the extracts)" \
  $([ "$(psqlq "SELECT next FROM number_series WHERE id = 1")" = "$((SERIES_START + 2))" ] && echo 0 || echo 1)

echo "== E02-REQ-09 — the correction-rate summary and the rate line =="
req GET "$BASE/api/digitizations" -b "$JAR"
SUM_PROPOSED="$(json_get correctionsSummary.proposed <<< "$BODY")"
SUM_CHANGED="$(json_get correctionsSummary.changed <<< "$BODY")"
check "correctionsSummary grew by exactly +6 proposed / +2 changed" \
  $([ "$SUM_PROPOSED" = "$((BASE_PROPOSED + 6))" ] && [ "$SUM_CHANGED" = "$((BASE_CHANGED + 2))" ] \
    && echo 0 || echo 1)
TP="$SUM_PROPOSED"
TC="$SUM_CHANGED"
# Same rounding as the page (Math.round), and the totals above are what the
# page's own useFetch sees — nothing else runs between the two requests.
EXPECT_LINE="$(python3 -c "tp=$TP; tc=$TC; print(f'AI suggestions corrected {tc} of {tp} fields ({int((tc/tp)*100 + 0.5)}%)')")"
req GET "$BASE/digitize" -b "$JAR"
check "digitize page renders the rate line: $EXPECT_LINE" \
  $([ "$CODE" = "200" ] && grep -qF -- "$EXPECT_LINE" <<< "$BODY" && echo 0 || echo 1)

echo
echo "== $PASS passed, $FAIL failed =="
[ "$FAIL" -eq 0 ]
