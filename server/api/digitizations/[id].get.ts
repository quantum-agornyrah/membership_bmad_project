import { db } from '../../utils/db'
import { requireAuth } from '../../utils/auth'
import { extractionEnabled } from '../../utils/extraction'

/**
 * Digitization metadata for the review screen: status, the linked member once
 * confirmed, and the stored form draft ({} until confirm — there is no
 * resume-a-draft in this story). Scan bytes are served only by the dedicated
 * scan route (INV-5). Gated (INV-1).
 */
export default defineEventHandler(async (event) => {
  await requireAuth(event)

  const rawId = getRouterParam(event, 'id')
  const id = Number(rawId)
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid digitization id', fatal: true })
  }

  const rows = await db().unsafe<Record<string, unknown>[]>(
    `SELECT id, scan_mime, form_data, member_id, confirmed_at, created_at
     FROM digitizations WHERE id = $1`,
    [id]
  )
  if (rows.length === 0) {
    throw createError({ statusCode: 404, statusMessage: 'Digitization not found', fatal: true })
  }
  const d = rows[0]

  return {
    ...d,
    confirmed: d.confirmed_at !== null && d.confirmed_at !== undefined,
    // Story 2.4 — the review screen only tries the AI extract when the switch
    // is on; this rides the metadata it already fetches (spread-through, no
    // client breaks).
    extractionEnabled: extractionEnabled()
  }
})
