import type postgres from 'postgres'
import type { MemberFormValues } from './validation'

interface ActivityRow {
  id: number
  name: string
}

/** Transaction handle as passed by `sql.begin` (postgres.js). */
export type Tx = postgres.TransactionSql

/**
 * INV-3 — the ONE numbering path: lock the single number_series row
 * (FOR UPDATE) so concurrent saves take distinct consecutive numbers, insert
 * the member with the next number, link the activities, then advance the
 * series. Extracted verbatim from members.post.ts (story "The drive,
 * digitized") so the digitization confirm cannot drift from the add-member
 * path. Must run inside the caller's transaction. E04 story 4.3: a decoded
 * signature on `v` (bytes + MIME, or null) rides along in the INSERT — the
 * numbering, lock and activities logic is unchanged.
 */
export async function createMemberInTx(
  tx: Tx,
  v: MemberFormValues
): Promise<{ id: number; number: number }> {
  // INV-3 guard: lock the single series row for the whole transaction.
  const [series] = await tx.unsafe<{ next: number }[]>(
    'SELECT next FROM number_series WHERE id = 1 FOR UPDATE'
  )
  const number = series.next

  const [member] = await tx<{ id: number }[]>`
    INSERT INTO members (
       number,
       full_name, preferred_name, dob, age, gender, section, class_school, member_phone, home_address, ghana_post_address,
       guardian_name, guardian_relationship, guardian_phone, guardian_alt_phone, guardian_email,
       baptized, parish_of_baptism, first_holy_communion, confirmation,
       emergency_name, emergency_relationship, emergency_phone,
       medical_conditions, allergies, special_talent,
       photo_consent, declared_by, declaration_date,
       signature, signature_mime
     ) VALUES (
       ${number},
       ${v.full_name}, ${v.preferred_name}, ${v.dob}, ${v.age}, ${v.gender}, ${v.section},
       ${v.class_school}, ${v.member_phone}, ${v.home_address}, ${v.ghana_post_address},
       ${v.guardian_name}, ${v.guardian_relationship}, ${v.guardian_phone},
       ${v.guardian_alt_phone}, ${v.guardian_email},
       ${v.baptized}, ${v.parish_of_baptism}, ${v.first_holy_communion}, ${v.confirmation},
       ${v.emergency_name}, ${v.emergency_relationship}, ${v.emergency_phone},
       ${v.medical_conditions}, ${v.allergies}, ${v.special_talent},
       ${v.photo_consent}, ${v.declared_by}, ${v.declaration_date},
       ${v.signature}, ${v.signature_mime}
     )
     RETURNING id`

  if (v.activities.length > 0) {
    const actRows = await tx<ActivityRow[]>`
      SELECT id, name FROM activities WHERE name = ANY(${v.activities}::text[])
    `
    for (const a of actRows) {
      await tx`
        INSERT INTO member_activities (member_id, activity_id, other_text)
        VALUES (${member.id}, ${a.id}, ${a.name === 'Other' ? v.other_text : null})
        ON CONFLICT (member_id, activity_id) DO NOTHING
      `
    }
  }

  await tx`UPDATE number_series SET next = next + 1 WHERE id = 1`
  return { id: member.id, number }
}
