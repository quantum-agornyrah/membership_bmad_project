import { db } from '../utils/db'

/**
 * Public health probe (2026-12-16): Vercel's uptime monitoring hits this to
 * know the app AND the database are up. It is deliberately the ONE route
 * without the INV-1/INV-5 secretary gate — it reveals no data, only whether
 * a `SELECT 1` came back. 200 `{ ok, db: 'up' }` when healthy; 503 when the
 * database does not answer (or DATABASE_URL is unset).
 */
export default defineEventHandler(async () => {
  try {
    await db().unsafe('SELECT 1')
  } catch {
    throw createError({ statusCode: 503, statusMessage: 'Database unavailable', fatal: true })
  }
  return { ok: true, db: 'up' }
})
