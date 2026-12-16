import { db } from '../../utils/db'
import { createSessionCookie, verifyPassword } from '../../utils/auth'

interface LoginBody {
  name?: unknown
  password?: unknown
}

/** Item 9 (Dec 2026): five failed sign-ins from one IP within this window
 *  answer 429. Generous on purpose — real secretaries typos, bots hammer. */
const MAX_FAILS = 5

/** Failures older than this are pruned on write; the count window itself is
 *  fixed in the SQL below (interval literals cannot be bind parameters). */
function tooManyAttempts() {
  return createError({
    statusCode: 429,
    statusMessage: 'Too many failed sign-in attempts — wait a few minutes and try again',
    fatal: true
  })
}

async function recordFailure(ip: string | null): Promise<void> {
  if (!ip) return
  try {
    const sql = db()
    await sql`INSERT INTO login_attempts (ip) VALUES (${ip})`
    await sql`DELETE FROM login_attempts WHERE attempted_at < now() - interval '1 day'`
  } catch (err) {
    // Fail-open on purpose: a limiter that cannot write must never lock the
    // secretaries out of their own registry (same posture as the migration
    // gap of 2026-12-15 — availability of the register beats perfect gating).
    console.warn('login limiter: could not record a failed attempt:', err)
  }
}

/**
 * E01-REQ-11 / E01-REQ-16 — sign in with the secretary's name; the password
 * is checked against the stored hash. One generic error for an unknown
 * account and for a wrong password (no user enumeration).
 *
 * Item 9 — login rate limit (Dec 2026): the same AD-8 posture as /api/join —
 * failures counted from the database (stateless serverless), keyed by the
 * proxy-asserted first hop. Frozen suites stay green: they fail at most twice
 * from one IP and then sign in successfully, which clears the counter.
 */
export default defineEventHandler(async (event) => {
  const body = ((await readBody<LoginBody>(event).catch(() => null)) ?? {}) as LoginBody
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  // AD-8 posture: `x-forwarded-for` is trusted only behind the platform
  // proxy, exactly like `x-forwarded-proto` in server/utils/auth.ts; the
  // first hop wins.
  const xff = getRequestHeader(event, 'x-forwarded-for') ?? ''
  const ip =
    (xff.split(',')[0] ?? '').trim() || getRequestIP(event, { xForwardedFor: false }) || null

  const refuse = async () => {
    await recordFailure(ip)
    throw createError({ statusCode: 401, statusMessage: 'Invalid name or password', fatal: true })
  }

  if (ip) {
    let fails = 0
    try {
      const sql = db()
      const [row] = await sql<{ count: number }[]>`
        SELECT COUNT(*)::int AS count FROM login_attempts
        WHERE ip = ${ip} AND attempted_at > now() - interval '15 minutes'`
      fails = row?.count ?? 0
    } catch (err) {
      // Fail-open: if the attempts table is unreachable (e.g. the 0007
      // migration has not been applied to this database yet), sign-in itself
      // must keep working exactly as before.
      console.warn('login limiter: could not count recent failures:', err)
    }
    if (fails >= MAX_FAILS) {
      throw tooManyAttempts()
    }
  }

  if (!name || !password) {
    await refuse()
  }

  // Same-length dummy hash: verifying against it for unknown accounts keeps
  // response timing from revealing whether the account exists.
  const DUMMY_HASH = `${'0'.repeat(32)}:${'0'.repeat(128)}`

  const sql = db()
  const rows = await sql.unsafe<{ id: number; name: string; password_hash: string }[]>(
    'SELECT id, name, password_hash FROM secretaries WHERE name = $1',
    [name]
  )

  if (rows.length !== 1) {
    verifyPassword(password, DUMMY_HASH)
    await refuse()
  }

  if (!verifyPassword(password, rows[0].password_hash)) {
    await refuse()
  }

  if (ip) {
    try {
      await sql`DELETE FROM login_attempts WHERE ip = ${ip}`
    } catch {
      /* nothing to clear — never fail a good login over the limiter */
    }
  }

  createSessionCookie(event, rows[0].id)
  return { ok: true, name: rows[0].name }
})
