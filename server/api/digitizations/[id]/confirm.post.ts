import { formatMembershipNumber } from '../../../utils/numbers'
import { db } from '../../../utils/db'
import { requireAuth } from '../../../utils/auth'
import { validateMemberForm, type MemberFormValues } from '../../../utils/validation'
import { createMemberInTx } from '../../../utils/registry'
import type { Proposals } from '../../../utils/extraction'

/**
 * E02-REQ-09 — which proposed fields did the secretary change? The stored
 * proposals use the review form's string shapes (booleans as 'yes'/'no'), so
 * the final values are mapped the same way before comparing; activities are
 * compared as sets (order of ticks is not a correction).
 */
function computeCorrections(proposals: Proposals, v: MemberFormValues): string[] {
  const finalValue = (key: string): string | string[] => {
    if (key === 'activities') return v.activities
    const raw = (v as unknown as Record<string, unknown>)[key]
    if (typeof raw === 'boolean') return raw ? 'yes' : 'no'
    if (raw === null || raw === undefined) return ''
    return String(raw)
  }
  const sameSet = (a: string[], b: string[]): boolean => {
    if (a.length !== b.length) return false
    const sa = [...a].sort()
    const sb = [...b].sort()
    return sa.every((x, i) => x === sb[i])
  }
  return Object.keys(proposals).filter((key) => {
    const proposed = proposals[key]
    const final = finalValue(key)
    if (Array.isArray(proposed) || Array.isArray(final)) {
      return !sameSet(
        Array.isArray(proposed) ? proposed : [proposed],
        Array.isArray(final) ? final : [final]
      )
    }
    return proposed !== final
  })
}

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
    // member is duplicated and no number is burned. The locked row also
    // carries the AI proposals so the E02-REQ-09 diff reads them under the
    // same lock that protects the confirm.
    const [dig] = await tx.unsafe<{
      id: number
      confirmed_at: string | null
      proposals: Proposals
    }[]>(
      'SELECT id, confirmed_at, proposals FROM digitizations WHERE id = $1 FOR UPDATE',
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
    // E02-REQ-09 — with proposals on the row, record the field names the
    // secretary changed (their set, possibly empty). Without proposals the
    // column stays NULL and the correction rate is untouched.
    const hasProposals = !!dig.proposals && Object.keys(dig.proposals).length > 0
    const corrections = hasProposals ? computeCorrections(dig.proposals, v) : null
    await tx`
      UPDATE digitizations
      SET member_id = ${member.id},
          confirmed_at = now(),
          form_data = ${tx.json({ ...history })},
          corrections = ${corrections === null ? null : tx.json(corrections)}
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
