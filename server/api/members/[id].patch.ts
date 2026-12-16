import { formatMembershipNumber } from '../../utils/numbers'
import { db } from '../../utils/db'
import { requireAuth } from '../../utils/auth'
import { validateMemberForm } from '../../utils/validation'

interface ActivityRow {
  id: number
  name: string
}

/**
 * The nullable `members` columns a partial PATCH may omit — each one keeps
 * its stored value when the body does not carry the key (2026-12-16
 * improvement: an edit that forgets a field no longer wipes it to null).
 * Deliberately NOT here: `full_name`/`section`/`declared_by` (still
 * required → 400 when missing), `other_text` (not a members column — it
 * rides on the "Other" activity link), and `signature*` (already merged
 * via COALESCE in the UPDATE).
 */
const OPTIONAL_KEYS = [
  'preferred_name', 'dob', 'age', 'gender', 'class_school', 'member_phone',
  'home_address', 'ghana_post_address', 'guardian_name', 'guardian_relationship',
  'guardian_phone', 'guardian_alt_phone', 'guardian_email', 'baptized',
  'parish_of_baptism', 'first_holy_communion', 'confirmation', 'emergency_name',
  'emergency_relationship', 'emergency_phone', 'medical_conditions', 'allergies',
  'special_talent', 'photo_consent', 'declaration_date'
] as const

/**
 * E01-REQ-04 — edit a saved member: the same shared validation as the add
 * (server/utils/validation.ts), every A–H field updated and the activity
 * links replaced in one transaction. The membership number and created_at
 * are never touched (INV-3), and nothing is saved on a field error.
 * Only active members are editable — a deleted member must be restored
 * first, so PATCHing one is a 404. Gated (INV-5).
 *
 * Partial-edit merge (2026-12-16): the stored row is fetched INSIDE the
 * transaction and any omitted optional field keeps its stored value — an
 * explicit null/"" still clears it, exactly as on the add path. `activities`
 * is a deliberate signal in both directions: present (even []) replaces the
 * ticked set, absent leaves the stored links untouched.
 */
export default defineEventHandler(async (event) => {
  const secretary = await requireAuth(event)

  const rawId = getRouterParam(event, 'id')
  const id = Number(rawId)
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid member id', fatal: true })
  }

  const body = ((await readBody<Record<string, unknown>>(event).catch(() => null)) ??
    {}) as Record<string, unknown>

  const sql = db()

  const updated = await sql.begin(async (tx) => {
    // Stored row fetched in-tx: the merge and the UPDATE below cannot race a
    // concurrent edit. No row (unknown id or soft-deleted) → 404 below.
    const stored = await tx.unsafe<Record<string, unknown>[]>(
      `SELECT ${OPTIONAL_KEYS.join(', ')} FROM members WHERE id = ${id} AND deleted_at IS NULL`
    )
    if (stored.length === 0) return null

    // Omitted optional fields keep their stored value; defined keys
    // (including explicit null/empty) are normalized exactly as before.
    const merged: Record<string, unknown> = { ...body }
    for (const key of OPTIONAL_KEYS) {
      if (merged[key] === undefined) merged[key] = stored[0][key]
    }

    const { errors, values: v } = validateMemberForm(merged)

    if (Object.keys(errors).length > 0) {
      throw createError({ statusCode: 400, statusMessage: 'Validation failed', data: { errors }, fatal: true })
    }

    // E04 story 4.3 — a drawn signature replaces the typed declaration: the
    // server writes the declared_by line itself, from the signed-in secretary.
    if (v.signature) v.declared_by = `Signed by ${secretary.name}`

    // number and created_at are deliberately absent — INV-3 keeps the number
    // for life and the registration date is a fact of the original add.
    // E04 story 4.3 — the drawn signature is updated ONLY when one arrives
    // (COALESCE keeps stored bytes when the payload carries none — an edit
    // without a fresh drawing never clears it).
    const [member] = await tx<{ number: number }[]>`
      UPDATE members SET
        full_name = ${v.full_name}, preferred_name = ${v.preferred_name},
        dob = ${v.dob}, age = ${v.age}, gender = ${v.gender}, section = ${v.section},
        class_school = ${v.class_school}, member_phone = ${v.member_phone},
        home_address = ${v.home_address}, ghana_post_address = ${v.ghana_post_address},
        guardian_name = ${v.guardian_name}, guardian_relationship = ${v.guardian_relationship},
        guardian_phone = ${v.guardian_phone}, guardian_alt_phone = ${v.guardian_alt_phone},
        guardian_email = ${v.guardian_email},
        baptized = ${v.baptized}, parish_of_baptism = ${v.parish_of_baptism},
        first_holy_communion = ${v.first_holy_communion}, confirmation = ${v.confirmation},
        emergency_name = ${v.emergency_name}, emergency_relationship = ${v.emergency_relationship},
        emergency_phone = ${v.emergency_phone},
        medical_conditions = ${v.medical_conditions}, allergies = ${v.allergies},
        special_talent = ${v.special_talent}, photo_consent = ${v.photo_consent},
        declared_by = ${v.declared_by}, declaration_date = ${v.declaration_date},
        signature = COALESCE(${v.signature}, signature),
        signature_mime = COALESCE(${v.signature_mime}, signature_mime)
      WHERE id = ${id} AND deleted_at IS NULL
      RETURNING number`

    if (!member) return null

    // Replace the activity links ONLY when the body carried the array — an
    // omitted activities key leaves the stored ticked set untouched. The
    // "Other" free text stays on its link row (same shape as the add flow).
    if (Array.isArray(body.activities)) {
      await tx`DELETE FROM member_activities WHERE member_id = ${id}`
      if (v.activities.length > 0) {
        const actRows = await tx<ActivityRow[]>`
          SELECT id, name FROM activities WHERE name = ANY(${v.activities}::text[])
        `
        for (const a of actRows) {
          await tx`
            INSERT INTO member_activities (member_id, activity_id, other_text)
            VALUES (${id}, ${a.id}, ${a.name === 'Other' ? v.other_text : null})
          `
        }
      }
    }

    return { number: member.number }
  })

  if (!updated) {
    throw createError({ statusCode: 404, statusMessage: 'Member not found', fatal: true })
  }

  return {
    ok: true,
    id,
    number: updated.number,
    displayNumber: formatMembershipNumber(updated.number)
  }
})
