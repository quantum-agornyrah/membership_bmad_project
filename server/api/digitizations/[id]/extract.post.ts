import { db } from '../../../utils/db'
import { requireAuth } from '../../../utils/auth'
import { extractProposals, extractionEnabled, type Proposals } from '../../../utils/extraction'

/**
 * Story 2.4 (E02-REQ-02) — read one stored scan through the AI adapter and
 * return the proposals that pre-fill the review form. Shapes mirror the 2.3
 * discard / confirm routes. Gated (INV-1) and switch-gated: with
 * EXTRACTION_ENABLED off this route is a 403 and no AI call is possible.
 *
 * Idempotence is the privacy + cost guarantee (INV-5, arch caps): the row is
 * locked FOR UPDATE, and a digitization whose read COMPLETED (extracted_at
 * set) returns its stored proposals — even an empty {} for a fully illegible
 * photo — WITHOUT a second vendor call: exactly one read per digitization,
 * ever, even when two screens open it at once. A confirmed row is refused
 * (409): extraction never touches confirmed digitizations (INV-4).
 * Scan bytes leave the server only through this route → the adapter (INV-5).
 */
export default defineEventHandler(async (event) => {
  await requireAuth(event)

  const rawId = getRouterParam(event, 'id')
  const id = Number(rawId)
  // int4 upper bound, like the discard route: junk ids are 400, never a
  // Postgres range error.
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid digitization id', fatal: true })
  }

  if (!extractionEnabled()) {
    throw createError({ statusCode: 403, statusMessage: 'AI extraction is disabled', fatal: true })
  }

  const sql = db()

  const proposals = await sql.begin(async (tx) => {
    const [dig] = await tx.unsafe<{
      id: number
      confirmed_at: string | null
      scan_mime: string
      scan: Uint8Array
      proposals: Proposals
      extracted_at: string | null
    }[]>(
      'SELECT id, confirmed_at, scan_mime, scan, proposals, extracted_at FROM digitizations WHERE id = $1 FOR UPDATE',
      [id]
    )
    if (!dig) {
      throw createError({ statusCode: 404, statusMessage: 'Digitization not found', fatal: true })
    }
    if (dig.confirmed_at !== null && dig.confirmed_at !== undefined) {
      throw createError({ statusCode: 409, statusMessage: 'Already confirmed', fatal: true })
    }
    // Read already COMPLETED → hand back the stored proposals, no vendor call.
    // keyed on extracted_at (not proposals <> '{}') so a fully illegible photo
    // (proposals = {}) is "done" too and its scan is never re-sent on reopen.
    if (dig.extracted_at !== null && dig.extracted_at !== undefined) {
      return dig.proposals
    }

    const fresh = await extractProposals(dig.scan, dig.scan_mime, tx)
    // Persist the proposals AND the read-completed marker together (NB:
    // tx.json() so jsonb stores an object, not a json-encoded string) — even
    // when fresh normalized to {}. On any adapter error this transaction
    // rolls back, so a failure stores neither and Try again keeps working.
    await tx`
      UPDATE digitizations
      SET proposals = ${tx.json({ ...fresh })}, extracted_at = now()
      WHERE id = ${id}
    `
    return fresh
  })

  return { proposals }
})
