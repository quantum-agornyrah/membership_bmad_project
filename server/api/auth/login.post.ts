import { db } from '../../utils/db'
import { createSessionCookie, verifyPassword } from '../../utils/auth'

interface LoginBody {
  name?: unknown
  password?: unknown
}

/**
 * E01-REQ-11 / E01-REQ-16 — sign in with the secretary's email (the sign-in
 * card's label, since the 2026 design refresh) or their name — both stay
 * valid sign-ins; the password is the same either way. One generic error for
 * an unknown account and for a wrong password (no user enumeration).
 */
export default defineEventHandler(async (event) => {
  const body = ((await readBody<LoginBody>(event).catch(() => null)) ?? {}) as LoginBody
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  const password = typeof body.password === 'string' ? body.password : ''

  const refuse = () =>
    createError({ statusCode: 401, statusMessage: 'Invalid email or password', fatal: true })

  if (!name || !password) {
    throw refuse()
  }

  // Same-length dummy hash: verifying against it for unknown accounts keeps
  // response timing from revealing whether the account exists.
  const DUMMY_HASH = `${'0'.repeat(32)}:${'0'.repeat(128)}`

  const sql = db()
  const rows = await sql.unsafe<{ id: number; name: string; password_hash: string }[]>(
    'SELECT id, name, password_hash FROM secretaries WHERE name = $1 OR (email IS NOT NULL AND lower(email) = lower($1))',
    [name]
  )

  if (rows.length !== 1) {
    verifyPassword(password, DUMMY_HASH)
    throw refuse()
  }

  if (!verifyPassword(password, rows[0].password_hash)) {
    throw refuse()
  }

  createSessionCookie(event, rows[0].id)
  return { ok: true, name: rows[0].name }
})
