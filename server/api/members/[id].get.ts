import { db } from '../../utils/db'
import { requireAuth } from '../../utils/auth'
import { formatMembershipNumber } from '../../utils/numbers'

/**
 * E01-REQ-08 — one saved member: every stored field (A–H) including guardian,
 * medical, activities (with the "Other" free text), photo consent and the
 * declaration, plus the derived missing-contact flag. Gated (INV-5).
 */
export default defineEventHandler(async (event) => {
  await requireAuth(event)

  const rawId = getRouterParam(event, 'id')
  const id = Number(rawId)
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid member id', fatal: true })
  }

  const sql = db()
  // S2: deleted members are served too (with deleted: true) so the detail
  // page can open them for the Restore action; a 404 still means "no such member".
  const rows = await sql.unsafe<Record<string, unknown>[]>(
    'SELECT * FROM members WHERE id = $1',
    [id]
  )
  if (rows.length === 0) {
    throw createError({ statusCode: 404, statusMessage: 'Member not found', fatal: true })
  }
  const m = rows[0]

  const actRows = await sql.unsafe<{ name: string; other_text: string | null }[]>(
    `SELECT a.name, ma.other_text
     FROM member_activities ma
     JOIN activities a ON a.id = ma.activity_id
     WHERE ma.member_id = $1
     ORDER BY a.id`,
    [id]
  )

  // INV-4 — if a confirmed digitization produced this member, expose its id so
  // the detail page can link back to the original scan ("View scan").
  const digRows = await sql.unsafe<{ id: number }[]>(
    'SELECT id FROM digitizations WHERE member_id = $1 AND confirmed_at IS NOT NULL ORDER BY id LIMIT 1',
    [id]
  )

  // E03-REQ-11 / INV-4 — sibling link-back: the online submission that an
  // approval produced this member from ("View submission").
  const subRows = await sql.unsafe<{ id: number }[]>(
    'SELECT id FROM submissions WHERE member_id = $1 ORDER BY id LIMIT 1',
    [id]
  )

  const number = m.number as number
  // E04 story 4.3 — the record page learns whether a drawing exists via this
  // boolean; the PNG bytes themselves are served only by the gated
  // members/{id}/signature route and are stripped from this payload.
  const { signature, signature_mime: _mime, ...record } = m
  return {
    ...record,
    hasSignature: signature !== null && signature !== undefined,
    deleted: m.deleted_at !== null && m.deleted_at !== undefined,
    displayNumber: formatMembershipNumber(number),
    missingContact: !(m.member_phone as string) && !(m.guardian_phone as string),
    digitizationId: digRows.length > 0 ? digRows[0].id : null,
    submissionId: subRows.length > 0 ? subRows[0].id : null,
    activities: actRows.map((a) =>
      a.other_text ? { name: a.name, otherText: a.other_text } : { name: a.name, otherText: null }
    )
  }
})
