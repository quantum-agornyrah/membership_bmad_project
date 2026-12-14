import { formatMembershipNumber } from '../../../utils/numbers'
import { db } from '../../../utils/db'
import { requireAuth } from '../../../utils/auth'
import { validateMemberForm } from '../../../utils/validation'
import { createMemberInTx } from '../../../utils/registry'

/**
 * E02-REQ-02..05, INV-2/INV-3/INV-4 — confirm a reviewed digitization: the
 * review screen's payload goes through the SHARED validator and the SHARED
 * registry transaction, so a confirmed paper form becomes a numbered active
 * member exactly like "New member" does. One transaction: re-read the row
 * FOR UPDATE and refuse if already confirmed (double confirm → 409, no second
 * member and no number burned), then create the member and link the scan back
 * with the reviewed answers for the record. Gated (INV-1).
 */
export default defineEventHandler(async (event) => {
  const secretary = await requireAuth(event)

  const rawId = getRouterParam(event, 'id')
  const id = Number(rawId)
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid digitization id', fatal: true })
  }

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

  const created = await sql.begin(async (tx) => {
    // INV-2/INV-3: lock the row so two simultaneous confirms serialize; the
    // loser sees confirmed_at and gets a 409 — nothing was inserted, so no
    // member is duplicated and no number is burned.
    const [dig] = await tx.unsafe<{ id: number; confirmed_at: string | null }[]>(
      'SELECT id, confirmed_at FROM digitizations WHERE id = $1 FOR UPDATE',
      [id]
    )
    if (!dig) {
      throw createError({ statusCode: 404, statusMessage: 'Digitization not found', fatal: true })
    }
    if (dig.confirmed_at !== null && dig.confirmed_at !== undefined) {
      throw createError({ statusCode: 409, statusMessage: 'Already confirmed', fatal: true })
    }

    const member = await createMemberInTx(tx, v)

    // INV-4: the scan stays linked to the member it produced; form_data keeps
    // the reviewed answers for the record (design note: stored only at confirm).
    // NB: tx.json() hands the driver a real JSON parameter — pre-stringifying
    // would store a jsonb *string* instead of an object. E04 story 4.3: the
    // signature byte fields are stripped — history JSON never carries a
    // drawing; the PNG lives only on members.signature.
    const { signature: _sig, signature_mime: _mime, ...history } = v
    await tx`
      UPDATE digitizations
      SET member_id = ${member.id}, confirmed_at = now(), form_data = ${tx.json({ ...history })}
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
