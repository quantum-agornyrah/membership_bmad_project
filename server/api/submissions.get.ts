import { db } from '../utils/db'
import { requireAuth } from '../utils/auth'

/**
 * E03-REQ-04 — the review queue: online submissions awaiting a decision
 * (newest first, capped at 50 per list — the E02-retro ask: rejected rows stay
 * forever, so an unbounded query is a slow leak), the rejected ones kept for
 * the record, and how many have been approved into members. Only the three
 * queue columns are served — the payload stays behind the review route
 * (INV-5), plus the exact pending count for the header chip (E04 story 4.1).
 * Gated (INV-1).
 */
const QUEUE_LIMIT = 50

export default defineEventHandler(async (event) => {
  await requireAuth(event)

  const sql = db()

  const queueRows = async (status: 'pending' | 'rejected') =>
    (
      await sql<{ id: number; submitted_at: string; full_name: string | null }[]>`
        SELECT id, submitted_at, form_data->>'full_name' AS full_name
        FROM submissions
        WHERE status = ${status}
        ORDER BY submitted_at DESC, id DESC
        LIMIT ${QUEUE_LIMIT}
      `
    ).map((r) => ({ id: r.id, submitted_at: r.submitted_at, full_name: r.full_name }))

  const [pending, rejected] = await Promise.all([queueRows('pending'), queueRows('rejected')])
  const [counts] = await sql<{ approved_count: number; pending_count: number }[]>`
    SELECT
      COUNT(*) FILTER (WHERE status = 'approved')::int AS approved_count,
      COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_count
    FROM submissions
  `

  return {
    pending,
    rejected,
    approvedCount: counts.approved_count,
    // E04 story 4.1 — the header chip's source: the exact pending count,
    // uncapped (the lists above are capped at QUEUE_LIMIT). A count only —
    // no submission data crosses the gate (INV-5).
    pendingCount: counts.pending_count
  }
})
