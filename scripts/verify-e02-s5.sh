#!/usr/bin/env bash
# verify-e02-s5.sh — story "The AI reader runs free and private on Cloudflare":
# the vendor switch (google default, cloudflare opt-in, unknown → 503), the
# Cloudflare adapter's hard preconditions and config error (no network call,
# nothing stored), and the extracted_at short-circuit ahead of any vendor work.
#
# PART 1 (offline, always runs): pure-helper checks via
#   node --experimental-strip-types <tmp>/helpers.ts
# importing the REAL server modules — parseJsonAnswer, the zero-bytes /
# empty-mime preconditions, the missing-config 503 naming Cloudflare, the
# vendor resolve. Every checked path throws BEFORE any fetch or query, and
# db() is lazy, so this needs NO database, NO server and makes ZERO network
# calls. (Server files import each other bundler-style — './db' — so the run
# registers a micro resolve hook that appends '.ts'; plain Node ESM demands
# extensions.)
#
# PART 2 (e2e, gated): prereqs — database migrated + seeded (npm run
# db:migrate && npm run db:seed) and the dev server running (npm run dev,
# default port 3000) started with EXTRACTION_ENABLED=1 set AND
# EXTRACTION_VENDOR=cloudflare AND CF_ACCOUNT_ID / CF_API_TOKEN UNSET or
# empty, so NO real Cloudflare call is ever possible and the failed-read
# checks hold. The server's flag is read from the metadata, never guessed;
# with the flag off the script runs the gate checks (403) and skips the
# vendor-dependent ones.
#
# Companion: verify-e02-s4.sh + the five frozen verify-*.sh cover the UNCHANGED
# story-2.4 semantics — run them with EXTRACTION_VENDOR unset (Google default);
# they must stay green UNMODIFIED.
#
# Rerun-safe: fixture names embed a per-run token and the script creates only
# digitizations — removed by the EXIT trap. No members, so no series rewind.
set -u

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PORT="${PORT:-3000}"
BASE="http://127.0.0.1:${PORT}"

if [ -d /tmp/opencode ]; then
  TMP="$(mktemp -d /tmp/opencode/verify-e02-s5.XXXXXX)"
else
  TMP="$(mktemp -d)"
fi
JAR="$TMP/jar.txt"
DIG_IDS=""
cleanup() {
  if [ -n "$DIG_IDS" ]; then
    psqlq "DELETE FROM digitizations WHERE id = ANY(ARRAY[$DIG_IDS])" >/dev/null
  fi
  rm -rf "$TMP"
}
trap cleanup EXIT

# Per-run token: seeded proposal names embed it in full.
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

# -q: psql prints a command tag ("INSERT 0 n") alongside RETURNING rows even
# with -tA — without -q that tag pollutes captured id lists (learned the hard
# way: it broke the cap-fixture capture below).
psqlq() { psql -q -v ON_ERROR_STOP=1 -X -tAc "$1" "$DB_URL" 2>/dev/null; }

# Multipart upload helper: upload_scan FILE MIME -> sets CODE and BODY.
upload_scan() {
  req POST "$BASE/api/digitizations" -b "$JAR" \
    -F "scan=@$1;type=$2;filename=form-photo"
}

echo "== PART 1 — offline helper checks (no DB, no server, zero network) =="

# Resolve hook so plain Node ESM can load the bundler-style imports of the
# real Nitro server modules (retries extensionless relative specifiers + '.ts').
cat > "$TMP/ts-ext-resolve.mjs" <<'HOOK_EOF'
import { existsSync } from 'node:fs'
export async function resolve(specifier, context, next) {
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !/\.[a-zA-Z0-9]+$/.test(specifier)) {
    try {
      if (context.parentURL && existsSync(new URL(specifier + '.ts', context.parentURL))) {
        return next(specifier + '.ts', context)
      }
    } catch {}
  }
  return next(specifier, context)
}
HOOK_EOF
cat > "$TMP/register.mjs" <<'REG_EOF'
import { register } from 'node:module'
register('./ts-ext-resolve.mjs', import.meta.url)
REG_EOF

# The checks import the REAL modules through absolute paths (CHECK_ROOT).
# Every checked path throws or returns BEFORE issuing a fetch/query — the
# DATABASE_URL / CF_* deletions below keep that true even from a rich shell.
cat > "$TMP/helpers.ts" <<'HELPERS_EOF'
let pass = 0
let fail = 0
const check = (name: string, ok: boolean) => {
  if (ok) { pass++; console.log('PASS  ' + name) } else { fail++; console.log('FAIL  ' + name) }
}
const statusOf = async (fn: () => unknown): Promise<number | null> => {
  try { await fn(); return null } catch (e: any) { return (e && e.statusCode) ?? null }
}
const messageOf = async (fn: () => unknown): Promise<string> => {
  try { await fn(); return '' } catch (e: any) { return String((e && (e.statusMessage || e.message)) ?? '') }
}
const root = (process.env.CHECK_ROOT as string) + '/server/utils/'
const { extractionVendor, extractProposals, extractionEnabled, normalizeProposals } =
  await import(root + 'extraction.ts')
const { parseJsonAnswer, extractViaCloudflare } =
  await import(root + 'extraction-cloudflare.ts')

// Deterministic regardless of the caller's shell environment. No DB URL and
// no CF credentials can be needed: every path below ends before the network.
delete process.env.EXTRACTION_VENDOR
delete process.env.GEMINI_API_KEY
delete process.env.CF_ACCOUNT_ID
delete process.env.CF_API_TOKEN
delete process.env.EXTRACTION_ENABLED
delete process.env.DATABASE_URL

console.log('-- parseJsonAnswer — object extraction; null = failed read --')
const fenced = parseJsonAnswer('Sure! Here is the form data:\n```\n{"full_name": "Ama Serwaa", "activities": ["Quiz"]}\n```')
check('prose + fenced ```json block -> object', fenced !== null && fenced.full_name === 'Ama Serwaa' && Array.isArray(fenced.activities))
const fencedJson = parseJsonAnswer('prefix ```json\n{"dob": "2012-04-30"}\n``` suffix')
check("'prefix ```json {…} ```' -> object (design-note case)", fencedJson !== null && fencedJson.dob === '2012-04-30')
const plain = parseJsonAnswer('{"gender": "Female"}')
check('plain JSON object -> object', plain !== null && plain.gender === 'Female')
const prose = parseJsonAnswer('Answer: {"baptized": "yes"} thanks')
check('object between leading/trailing prose -> object', prose !== null && prose.baptized === 'yes')
check('garbage text -> null', parseJsonAnswer('I cannot read this form at all.') === null)
check('empty answer -> null (NEVER an empty success)', parseJsonAnswer('') === null)
check('a JSON array is not an object -> null', parseJsonAnswer('[1,2,3]') === null)

console.log('-- extractViaCloudflare — hard preconditions; config error; zero network --')
check('empty scan throws 502 before any request', await statusOf(() => extractViaCloudflare(new Uint8Array(0), 'image/jpeg')) === 502)
check('blank mime throws 502 before any request', await statusOf(() => extractViaCloudflare(new Uint8Array([1, 2, 3]), '   ')) === 502)
const noCfgStatus = await statusOf(() => extractViaCloudflare(new Uint8Array([1, 2, 3]), 'image/jpeg'))
const noCfgMsg = await messageOf(() => extractViaCloudflare(new Uint8Array([1, 2, 3]), 'image/jpeg'))
check('missing CF config throws 503 naming Cloudflare (no network call)', noCfgStatus === 503 && noCfgMsg.includes('Cloudflare'))

console.log('-- extractionVendor — one vendor per deployment, never a silent fallback --')
check('unset -> google (story 2.4 default)', extractionVendor() === 'google')
process.env.EXTRACTION_VENDOR = 'google'
check('google -> google', extractionVendor() === 'google')
process.env.EXTRACTION_VENDOR = ' CLOUDFLARE '
check("' CLOUDFLARE ' -> cloudflare (space/case tolerant)", extractionVendor() === 'cloudflare')
process.env.EXTRACTION_VENDOR = 'azure'
check('unknown vendor throws 503', await statusOf(async () => extractionVendor()) === 503)
check('extractProposals with unknown vendor throws 503 BEFORE any DB/vendor call',
  await statusOf(() => extractProposals(new Uint8Array([1]), 'image/jpeg')) === 503)
delete process.env.EXTRACTION_VENDOR
// story-2.4 order, size→key→cap: the key 503 must win over the cap. Offline
// a cap query would raise 500 (no DATABASE_URL) — getting 503 proves the order.
check('google with no key throws 503 BEFORE the daily-cap query (story 2.4 order)',
  await statusOf(() => extractProposals(new Uint8Array([1]), 'image/jpeg')) === 503)

console.log('-- CF error map + success loop — fetch STUBBED, zero real network --')
process.env.CF_ACCOUNT_ID = 'stub-account'
process.env.CF_API_TOKEN = 'stub-token'
const realFetch = globalThis.fetch
const respond = (status: number, body: unknown = '') => {
  globalThis.fetch = (async () =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })) as typeof fetch
}
const completion = (content: unknown) => ({ choices: [{ message: { content } }] })
respond(401)
check('CF 401 (bad token) -> 503 setup', await statusOf(() => extractViaCloudflare(new Uint8Array([1]), 'image/jpeg')) === 503)
respond(403)
check('CF 403 -> 503 setup', await statusOf(() => extractViaCloudflare(new Uint8Array([1]), 'image/jpeg')) === 503)
respond(429)
check('CF 429 (free quota spent) -> 429', await statusOf(() => extractViaCloudflare(new Uint8Array([1]), 'image/jpeg')) === 429)
respond(500)
check('CF 5xx -> 502 failed read', await statusOf(() => extractViaCloudflare(new Uint8Array([1]), 'image/jpeg')) === 502)
globalThis.fetch = (async () => { throw new TypeError('fetch failed') }) as typeof fetch
const reachMsg = await messageOf(() => extractViaCloudflare(new Uint8Array([1]), 'image/jpeg'))
check('transport throw (timeout/DNS) -> 502 "could not reach"',
  reachMsg.includes('reach'))
respond(200, completion('I cannot read this form.'))
check('200 answer without JSON -> 502 unreadable (never an empty success)',
  await statusOf(() => extractViaCloudflare(new Uint8Array([1]), 'image/jpeg')) === 502)
respond(200, completion(''))
check('200 empty content -> 502 unreadable', await statusOf(() => extractViaCloudflare(new Uint8Array([1]), 'image/jpeg')) === 502)
respond(200, { result: 'not the OpenAI shape' })
check('200 with no choices array -> 502 unreadable', await statusOf(() => extractViaCloudflare(new Uint8Array([1]), 'image/jpeg')) === 502)
respond(200, completion('```json\n{"full_name":" Ama Serwaa ","section":"Infant Jesus (6-11)","gender":"FEMALE","activities":["Choir","NotARealActivity"],"dob":"2013-02-30"}\n```'))
const loop = await extractViaCloudflare(new Uint8Array([1, 2]), 'image/jpeg')
check('success loop: fenced answer normalized (dash-folded section, case-folded gender, off-enum activity dropped, fake date dropped)',
  loop.full_name === 'Ama Serwaa' && loop.section === 'Infant Jesus (6\u201311)' && loop.gender === 'Female' &&
  Array.isArray(loop.activities) && loop.activities.length === 1 && loop.activities[0] === 'Choir' && loop.dob === undefined)
globalThis.fetch = realFetch

console.log('-- shared helpers intact for BOTH vendors --')
check('extractionEnabled stays a case-insensitive opt-in', extractionEnabled() === false && (process.env.EXTRACTION_ENABLED = 'on', extractionEnabled() === true))
check('normalizeProposals canonicalizes enum drift (dash fold, case)',
  normalizeProposals({ gender: ' FEMALE ', section: 'Young Apostles (12-17)' }).gender === 'Female' &&
  normalizeProposals({ gender: ' FEMALE ', section: 'Young Apostles (12-17)' }).section === 'Young Apostles (12\u201317)')

console.log()
console.log('-- offline: ' + pass + ' passed, ' + fail + ' failed --')
process.exit(fail)
HELPERS_EOF

OFF_OUT="$(CHECK_ROOT="$ROOT" node --experimental-strip-types --import "$TMP/register.mjs" "$TMP/helpers.ts" 2>&1)"
OFF_CODE=$?
printf '%s\n' "$OFF_OUT"
OFF_P="$(grep -c '^PASS' <<<"$OFF_OUT")"
OFF_F="$(grep -c '^FAIL' <<<"$OFF_OUT")"
PASS=$((PASS + OFF_P))
FAIL=$((FAIL + OFF_F))
if [ "$OFF_CODE" -ne 0 ] && [ "$OFF_F" -eq 0 ]; then
  echo "FAIL  offline helper run crashed (node --experimental-strip-types needs Node 22+)"
  FAIL=$((FAIL + 1))
fi

echo
echo "== PART 2 — e2e: the Cloudflare path with CF credentials unset =="
get_env() { sed -n "s/^[[:space:]]*$1=//p" "$ROOT/.env" | head -1; }
DB_URL="$(get_env DATABASE_URL)"
SECRETARY_1_NAME="$(get_env SECRETARY_1_NAME)"
SECRETARY_1_PASSWORD="$(get_env SECRETARY_1_PASSWORD)"

if [ -z "$DB_URL" ] || [ -z "$SECRETARY_1_NAME" ] || [ -z "$SECRETARY_1_PASSWORD" ]; then
  echo "ERROR: $ROOT/.env is missing (DATABASE_URL / SECRETARY_1_NAME / SECRETARY_1_PASSWORD) — offline part: $PASS passed, $FAIL failed." >&2
  exit 2
fi

# Wait for the dev server to come up.
for _ in $(seq 1 60); do
  if curl -s -o /dev/null --max-time 2 "$BASE/login"; then break; fi
  sleep 1
done
req GET "$BASE/login"
if [ "$CODE" != "200" ]; then
  echo "ERROR: dev server not reachable at $BASE (is 'npm run dev' running?) — offline part: $PASS passed, $FAIL failed." >&2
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

echo "== fixture — one pending upload, nothing extracted yet =="
upload_scan "$TMP/scan.jpg" image/jpeg
DIG_A="$(json_get id <<< "$BODY")"
[ -n "$DIG_A" ] && DIG_IDS="$DIG_A"
check "upload is 201 (digitization $DIG_A)" $([ "$CODE" = "201" ] && [ -n "$DIG_A" ] && echo 0 || echo 1)
check "fresh row stores no proposals and no read marker (psql)" \
  $([ "$(psqlq "SELECT proposals = '{}'::jsonb AND extracted_at IS NULL FROM digitizations WHERE id = $DIG_A")" = "t" ] \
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
echo "== vendor=cloudflare, CF creds unset — 503 naming Cloudflare, NO network call, nothing stored =="
req POST "$BASE/api/digitizations/$DIG_A/extract" -b "$JAR"
check "extract is 503 config error (got $CODE)" $([ "$CODE" = "503" ] && echo 0 || echo 1)
check "the 503 names Cloudflare (proves the CF vendor path was taken)" \
  $(grep -qi cloudflare <<< "$BODY" && echo 0 || echo 1)
if [ "$CODE" = "503" ] && ! grep -qi cloudflare <<< "$BODY"; then
  echo "hint: a 503 WITHOUT 'Cloudflare' means the server is NOT running with EXTRACTION_VENDOR=cloudflare (start it with EXTRACTION_ENABLED=1 EXTRACTION_VENDOR=cloudflare and CF_ACCOUNT_ID/CF_API_TOKEN unset)."
fi
check "failed read stored no proposals and no marker (psql)" \
  $([ "$(psqlq "SELECT proposals = '{}'::jsonb AND extracted_at IS NULL FROM digitizations WHERE id = $DIG_A")" = "t" ] \
    && echo 0 || echo 1)

echo "== extracted_at short-circuit runs BEFORE any vendor work =="
# Seed what a successful read writes: the proposals AND the marker together.
# With CF creds unset ANY vendor attempt would be 503 — 200 here proves the
# stored-proposal short-circuit served BEFORE the adapter was reached.
psqlq "UPDATE digitizations SET
         proposals = '{\"full_name\": \"E02s5 Seeded $RUN\", \"section\": \"Young Apostles (12–17)\", \"baptized\": \"yes\", \"activities\": [\"Quiz\", \"Other\"], \"photo_consent\": \"agree\"}'::jsonb,
         extracted_at = now()
       WHERE id = $DIG_A" >/dev/null
req POST "$BASE/api/digitizations/$DIG_A/extract" -b "$JAR"
BODY1="$BODY"
check "seeded completed read extracts 200 with the stored proposals" \
  $([ "$CODE" = "200" ] && [ "$(json_get proposals.full_name <<< "$BODY1")" = "E02s5 Seeded $RUN" ] \
    && echo 0 || echo 1)
req POST "$BASE/api/digitizations/$DIG_A/extract" -b "$JAR"
check "second extract is 200 and byte-equal (at most one read per digitization)" \
  $([ "$CODE" = "200" ] && [ "$BODY" = "$BODY1" ] && echo 0 || echo 1)

echo "== daily cap — with >=50 reads stored today the NEXT fresh read is 429 (vendor-neutral) =="
# DIG_A's seeded marker + 49 seeded read-marked fixtures = >=50 extracted_at
# rows for today (the cap counts by extracted_at, never by uploads).
CAP_IDS="$(psqlq "INSERT INTO digitizations (scan, scan_mime, extracted_at)
  SELECT d.scan, d.scan_mime, now() FROM digitizations d, generate_series(1, 49)
  WHERE d.id = $DIG_A RETURNING id" | grep -E '^[0-9]+$' | paste -sd, -)"
[ -n "$CAP_IDS" ] && DIG_IDS="$DIG_IDS,$CAP_IDS"
check "49 extra read-marked cap fixtures seeded (psql)" \
  $([ "$(psqlq "SELECT COUNT(*) FROM digitizations WHERE id = ANY(ARRAY[$CAP_IDS])")" = "49" ] \
    && echo 0 || echo 1)
req POST "$BASE/api/digitizations/$DIG_A/extract" -b "$JAR"
check "over cap: a COMPLETED read still returns stored proposals (the cap gates new reads only)" \
  $([ "$CODE" = "200" ] && [ "$BODY" = "$BODY1" ] && echo 0 || echo 1)
upload_scan "$TMP/scan.jpg" image/jpeg
DIG_B="$(json_get id <<< "$BODY")"
[ -n "$DIG_B" ] && DIG_IDS="$DIG_IDS,$DIG_B"
req POST "$BASE/api/digitizations/$DIG_B/extract" -b "$JAR"
check "over cap: a fresh read is 429 (cap counted by extracted_at, any vendor)" \
  $([ "$CODE" = "429" ] && echo 0 || echo 1)
check "429 stored no proposals and no marker (psql)" \
  $([ "$(psqlq "SELECT proposals = '{}'::jsonb AND extracted_at IS NULL FROM digitizations WHERE id = $DIG_B")" = "t" ] \
    && echo 0 || echo 1)
else
echo "== flag OFF — the switch gates the extract (403), nothing stored =="
req POST "$BASE/api/digitizations/$DIG_A/extract" -b "$JAR"
check "extract with the switch off is 403" $([ "$CODE" = "403" ] && echo 0 || echo 1)
check "403 stored nothing (proposals and marker untouched, psql)" \
  $([ "$(psqlq "SELECT proposals = '{}'::jsonb AND extracted_at IS NULL FROM digitizations WHERE id = $DIG_A")" = "t" ] \
    && echo 0 || echo 1)
echo "NOTE: vendor-dependent checks skipped — rerun with EXTRACTION_ENABLED=1 EXTRACTION_VENDOR=cloudflare (CF creds unset)."
fi

echo
echo "== $PASS passed, $FAIL failed =="
[ "$FAIL" -eq 0 ]
