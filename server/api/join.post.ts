import type { H3Event } from 'h3'
import { db } from '../utils/db'
import { validateMemberForm } from '../utils/validation'

/**
 * E03-REQ-03, AD-5/AD-8 — the ONE unauthenticated API route (INV-1 exception):
 * the public /join form posts here. Guards in order:
 *   1. honeypot (`website`, invisible on the page) filled → 201, store nothing
 *      (bots see success, the queue stays clean);
 *   2. any string field over 500 chars → 400 — the cap lives here, not in the
 *      shared validator, so approve is not bound by it;
 *   3. the shared validator with `requireSection: false` (the applicant never
 *      picks a section — E03-REQ-02) → 400 with `data.errors`;
 *   4. rate limits counted from `submissions` itself (stateless serverless has
 *      only Postgres, AD-8): ≥5 stores from one `submitted_ip` in the last
 *      hour, or ≥100 app-wide in the last 24h → 429.
 * On success the normalized values go into `submissions.form_data` — written
 * once, never rewritten (AD-6). Nothing is ever served back here (INV-5).
 */

/** AD-8: single string-field length cap for public intake only. */
const MAX_FIELD_LEN = 500
/** AD-8: ≥ this many stores from one IP in the last hour → 429 (best-effort: bots rotate IPs). */
const MAX_PER_IP_PER_HOUR = 5
/** AD-8: ≥ this many stores app-wide in the last 24h → 429 (the real flood backstop; raisable constant). */
const MAX_GLOBAL_PER_24H = 100

function tooLongError(field: string): never {
  throw createError({
    statusCode: 400,
    statusMessage: 'Validation failed',
    data: { errors: { [field]: `Must be at most ${MAX_FIELD_LEN} characters.` } },
    fatal: true
  })
}

function tooMany(event: H3Event): { ok: false } {
  setResponseStatus(event, 429)
  return { ok: false }
}

export default defineEventHandler(async (event) => {
  const body = ((await readBody<Record<string, unknown>>(event).catch(() => null)) ??
    {}) as Record<string, unknown>

  // E03-REQ-02: the public form never asks for a section, so a supplied one is
  // a bot/parameter-smuggling artifact — dropped BEFORE the guards and the
  // validator, so `form_data` can never carry a section. The secretary assigns
  // it at approve.
  delete body.section

  // E04-REQ-11 / INV-5: the public form has no signature field either — a
  // drawn signature is secretary evidence only, and its bytes must NEVER land
  // in `form_data` JSON. Dropped like the section.
  delete body.signature

  // 1. Honeypot — silently accept and store nothing.
  const honeypot = body.website
  if (honeypot !== undefined && honeypot !== null && String(honeypot) !== '') {
    setResponseStatus(event, 201)
    return { ok: true }
  }

  // 2. Length cap on every string field (AD-8), before anything else runs.
  for (const [key, value] of Object.entries(body)) {
    if (typeof value === 'string') {
      if (value.length > MAX_FIELD_LEN) tooLongError(key)
    } else if (Array.isArray(value)) {
      for (const item of value) {
        if (typeof item === 'string' && item.length > MAX_FIELD_LEN) tooLongError(key)
      }
    }
  }

  // 3. The shared validator — same rules as every other write path, minus the
  // section requirement the applicant cannot answer (E03-REQ-02) and, since
  // E04 story 4.3, minus the declaration: /join shows no signature field at
  // all (E04-REQ-11), while legacy fixtures still sending `declared_by` are
  // accepted and stored as before.
  const { errors, values } = validateMemberForm(body, {
    requireSection: false,
    requireDeclaration: false
  })
  if (Object.keys(errors).length > 0) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Validation failed',
      data: { errors },
      fatal: true
    })
  }

  // AD-8 posture: `x-forwarded-for` is trusted only behind the platform proxy,
  // exactly like `x-forwarded-proto` in server/utils/auth.ts; first hop wins.
  const xff = getRequestHeader(event, 'x-forwarded-for') ?? ''
  const ip =
    (xff.split(',')[0] ?? '').trim() || getRequestIP(event, { xForwardedFor: false }) || null

  const sql = db()

  // 4a. Per-IP limit: this attempt would be the 6th from the same IP this hour.
  if (ip) {
    const [perIp] = await sql<{ count: number }[]>`
      SELECT COUNT(*)::int AS count FROM submissions
      WHERE submitted_ip = ${ip} AND submitted_at > now() - interval '1 hour'
    `
    if (perIp.count >= MAX_PER_IP_PER_HOUR) return tooMany(event)
  }

  // 4b. Global cap: refuse to store while the last day is already at limit.
  const [global_] = await sql<{ count: number }[]>`
    SELECT COUNT(*)::int AS count FROM submissions
    WHERE submitted_at > now() - interval '24 hours'
  `
  if (global_.count >= MAX_GLOBAL_PER_24H) return tooMany(event)

  // 5. Store the applicant's original — normalized once, immutable from here
  // (AD-6). NB: sql.json() hands the driver a real JSON parameter;
  // pre-stringifying would store a jsonb *string* instead of an object.
  // The signature byte fields are stripped here (and the body key was dropped
  // up front): form_data keeps its exact today-shape, never signature bytes.
  const { signature: _sig, signature_mime: _mime, ...stored } = values
  await sql`
    INSERT INTO submissions (form_data, submitted_ip)
    VALUES (${sql.json({ ...stored })}, ${ip})
  `

  setResponseStatus(event, 201)
  return { ok: true }
})
