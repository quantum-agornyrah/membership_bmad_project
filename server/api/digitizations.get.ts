import { db } from '../utils/db'
import { requireAuth } from '../utils/auth'

/**
 * E02-REQ-08 — digitize screen data: the pending uploads awaiting review
 * (newest first) and how many digitizations have been confirmed into members.
 * Nothing here exposes scan bytes. Gated (INV-1/INV-5).
 */
export default defineEventHandler(async (event) => {
  await requireAuth(event)

  const sql = db()

  const pending = await sql.unsafe<{ id: number; created_at: string }[]>(
    `SELECT id, created_at FROM digitizations
     WHERE confirmed_at IS NULL
     ORDER BY created_at DESC, id DESC`
  )
  const [counted] = await sql.unsafe<{ count: number }[]>(
    'SELECT COUNT(*)::int AS count FROM digitizations WHERE confirmed_at IS NOT NULL'
  )
  // E02-REQ-09 — Σproposed / Σchanged over the digitizations the AI actually
  // read and a secretary confirmed: the correction rate the 30% fallback rule
  // is measured against. Portable jsonb (no PG17-only helpers).
  const [corrections] = await sql.unsafe<{ proposed: number; changed: number }[]>(
    `SELECT
       COALESCE(SUM((SELECT COUNT(*) FROM jsonb_object_keys(proposals))), 0)::int AS proposed,
       COALESCE(SUM(CASE WHEN jsonb_typeof(corrections) = 'array'
                         THEN jsonb_array_length(corrections) ELSE 0 END), 0)::int AS changed
     FROM digitizations
     WHERE confirmed_at IS NOT NULL AND proposals <> '{}'::jsonb`
  )

  return {
    pending: pending.map((p) => ({ id: p.id, created_at: p.created_at })),
    confirmedCount: counted.count,
    correctionsSummary: { proposed: corrections.proposed, changed: corrections.changed }
  }
})
