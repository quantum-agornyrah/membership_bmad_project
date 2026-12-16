import { db } from '../utils/db'
import { requireAuth } from '../utils/auth'

/**
 * E03-REQ-04 — the review queue: online submissions awaiting a decision
 * (newest first, capped at 50 per list — the E02-retro ask: rejected rows stay
 * forever, so an unbounded query is a slow leak), the rejected ones kept for
 * the record, and the recently approved ones (their section reads back from
 * the member they became), plus the exact pending count for the header chip
 * (E04 story 4.1). Stitch refresh Dec 2026: the rows also carry the guardian
 * name and phone from the payload so the queue rows match the mock — still
 * gated (INV-1) and still no full payload (INV-5: that stays behind the
 * review route).
 */
const QUEUE_LIMIT = 50

interface QueueRow {
  id: number
  submitted_at: string
  full_name: string | null
  member_number: number | null
  section: string | null
  guardian_name: string | null
  guardian_phone: string | null
}

export default defineEventHandler(async (event) => {
  await requireAuth(event)

  const sql = db()

  const queueRows = async (status: 'pending' | 'rejected' | 'approved') =>
    sql<QueueRow[]>`
      SELECT
        s.id,
        s.submitted_at,
        -- Approved rows show the member's name of record, not just what the
        -- form carried (owner ask: the Name column always shows the full name).
        COALESCE(NULLIF(m.full_name, ''), s.form_data->>'full_name') AS full_name,
        m.number AS member_number,
        s.form_data->>'guardian_name' AS guardian_name,
        s.form_data->>'guardian_phone' AS guardian_phone,
        m.section AS section
      FROM submissions s
      LEFT JOIN members m ON m.id = s.member_id
      WHERE s.status = ${status}
      ORDER BY s.submitted_at DESC, s.id DESC
      LIMIT ${QUEUE_LIMIT}
    `

  const [pending, rejected, approved] = await Promise.all([
    queueRows('pending'),
    queueRows('rejected'),
    queueRows('approved')
  ])
  const [counts] = await sql<{ approved_count: number; pending_count: number }[]>`
    SELECT
      COUNT(*) FILTER (WHERE status = 'approved')::int AS approved_count,
      COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_count
    FROM submissions
  `

  return {
    pending,
    rejected,
    approved,
    approvedCount: counts.approved_count,
    // E04 story 4.1 — the header chip's source: the exact pending count,
    // uncapped (the lists above are capped at QUEUE_LIMIT). A count only —
    // no submission data crosses the gate (INV-5).
    pendingCount: counts.pending_count
  }
})
