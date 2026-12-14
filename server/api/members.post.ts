import { formatMembershipNumber } from '../utils/numbers'
import { db } from '../utils/db'
import { requireAuth } from '../utils/auth'
import { validateMemberForm } from '../utils/validation'
import { createMemberInTx } from '../utils/registry'

/**
 * E01-REQ-02 / E01-REQ-03 / INV-3 — save the full registration form.
 * One transaction: lock the single number_series row (FOR UPDATE) so concurrent
 * saves take distinct consecutive numbers, insert the member with the next
 * number, link the activities, then advance the series.
 * Validation lives in the shared server/utils/validation.ts (S2) so POST and
 * PATCH stay identical; the numbering itself lives in the shared
 * server/utils/registry.ts (story "The drive, digitized") so the digitization
 * confirm cannot drift from this path. This route's behavior is unchanged.
 */
export default defineEventHandler(async (event) => {
  const secretary = await requireAuth(event)

  const body = ((await readBody<Record<string, unknown>>(event).catch(() => null)) ??
    {}) as Record<string, unknown>

  const { errors, values: v } = validateMemberForm(body)

  if (Object.keys(errors).length > 0) {
    throw createError({ statusCode: 400, statusMessage: 'Validation failed', data: { errors }, fatal: true })
  }

  // E04 story 4.3 — a drawn signature replaces the typed declaration: the
  // server writes the declared_by line itself, from the signed-in secretary.
  if (v.signature) v.declared_by = `Signed by ${secretary.name}`

  const sql = db()

  const created = await sql.begin(async (tx) => createMemberInTx(tx, v))

  setResponseStatus(event, 201)
  return {
    ok: true,
    id: created.id,
    number: created.number,
    displayNumber: formatMembershipNumber(created.number)
  }
})
