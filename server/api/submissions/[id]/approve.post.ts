import { formatMembershipNumber } from '../../../utils/numbers'
import { db } from '../../../utils/db'
import { requireAuth } from '../../../utils/auth'
import { validateMemberForm } from '../../../utils/validation'
import { createMemberInTx } from '../../../utils/registry'

/**
 * E03-REQ-06/07/08/10, AD-7 — approve a reviewed submission: the review
 * screen's payload (the applicant's fields plus the secretary's section) goes
 * through the SHARED validator and the SHARED registry transaction, exactly
 * like digitization confirm. Validation runs BEFORE the transaction — an
 * already-approved submission with an invalid body gets 400, not 409. One
 * transaction: lock the submissions row FOR UPDATE (before number_series, the
 * confirm lock order) and refuse when already approved (double approve → 409,
 * no second member, no number burned), then create the member and link it
 * back. Accepts pending AND rejected (E03-REQ-10). form_data is never
 * rewritten (AD-6). Gated (INV-1).
 */
export default defineEventHandler(async (event) => {
  const secretary = await requireAuth(event)

  const rawId = getRouterParam(event, 'id')
  const id = Number(rawId)
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid submission id', fatal: true })
  }

  const body = ((await readBody<Record<string, unknown>>(event).catch(() => null)) ??
    {}) as Record<string, unknown>

  const { errors, values: v } = validateMemberForm(body)

  if (Object.keys(errors).length > 0) {
    throw createError({ statusCode: 400, statusMessage: 'Validation failed', data: { errors }, fatal: true })
  }

  // E04 story 4.3 — the secretary drew on the review screen: the drawing is
  // the declaration, so the server writes declared_by from the signed-in
  // secretary (form_data itself is still never rewritten — AD-6).
  if (v.signature) v.declared_by = `Signed by ${secretary.name}`

  const sql = db()

  const created = await sql.begin(async (tx) => {
    // INV-3/AD-7: lock the row so two simultaneous approvals serialize; the
    // loser sees status='approved' and gets a 409 — nothing was inserted, so
    // no member is duplicated and no number is burned.
    const [sub] = await tx.unsafe<{ id: number; status: string }[]>(
      'SELECT id, status FROM submissions WHERE id = $1 FOR UPDATE',
      [id]
    )
    if (!sub) {
      throw createError({ statusCode: 404, statusMessage: 'Submission not found', fatal: true })
    }
    if (sub.status === 'approved') {
      throw createError({ statusCode: 409, statusMessage: 'Already approved', fatal: true })
    }

    const member = await createMemberInTx(tx, v)

    // INV-4: the submission stays linked to the member it produced. Only the
    // outcome columns change — form_data is the applicant's original (AD-6).
    await tx`
      UPDATE submissions
      SET status = 'approved', member_id = ${member.id}, decided_by = ${secretary.id}, decided_at = now()
      WHERE id = ${id}
    `
    return member
  })

  setResponseStatus(event, 201)
  return {
    ok: true,
    memberId: created.id,
    number: created.number,
    displayNumber: formatMembershipNumber(created.number)
  }
})
