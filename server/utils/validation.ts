import { ACTIVITIES, SECTIONS } from './numbers'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/**
 * Every form field after validation, in the exact shape the members table
 * stores it: trimmed strings or null, booleans or null, ISO YYYY-MM-DD dates.
 */
export interface MemberFormValues {
  // A. Member's Information
  full_name: string
  preferred_name: string | null
  dob: string | null
  age: number | null
  gender: 'Male' | 'Female' | null
  section: string
  class_school: string | null
  member_phone: string | null
  home_address: string | null
  ghana_post_address: string | null
  // B. Parent / Guardian Information
  guardian_name: string | null
  guardian_relationship: string | null
  guardian_phone: string | null
  guardian_alt_phone: string | null
  guardian_email: string | null
  // C. Religious Information
  baptized: boolean | null
  parish_of_baptism: string | null
  first_holy_communion: boolean | null
  confirmation: boolean | null
  // D. Emergency Contact
  emergency_name: string | null
  emergency_relationship: string | null
  emergency_phone: string | null
  // E. Medical Information
  medical_conditions: string | null
  allergies: string | null
  // F. Activities of Interest
  activities: string[]
  other_text: string | null
  special_talent: string | null
  // G. Photo Consent
  photo_consent: 'agree' | 'disagree' | null
  // H. Declaration
  declared_by: string
  declaration_date: string | null
  /**
   * E04 story 4.3 — finger-drawn signature: the decoded PNG bytes (never the
   * dataURL string) plus their MIME, for the members.signature bytea column.
   * Null when the body carried no drawing. Never stored into any form_data
   * JSON — callers that persist values as JSON must strip these two fields.
   */
  signature: Uint8Array | null
  signature_mime: string | null
}

export interface MemberFormValidation {
  /** Per-field error messages; empty when the body is valid. */
  errors: Record<string, string>
  /** Normalized values — only meaningful when `errors` is empty. */
  values: MemberFormValues
}

const str = (v: unknown): string | null =>
  typeof v === 'string' && v.trim() !== '' ? v.trim() : null
const bool = (v: unknown): boolean | null => (v === true || v === false ? v : null)

export interface ValidateMemberFormOptions {
  /**
   * When false, a missing/empty `section` passes (the public /join form never
   * asks for it — E03-REQ-02); a non-empty section must still be a valid band.
   * Defaults to true: add/edit/confirm/approve keep the full rule.
   */
  requireSection?: boolean
  /**
   * E04 story 4.3 — when false, a missing/empty `declared_by` passes (the
   * public /join form no longer shows any declaration field — E04-REQ-11).
   * Also relaxed automatically whenever a drawn `signature` arrives: the
   * server then derives `declared_by` itself from the secretary's name.
   * Defaults to true.
   */
  requireDeclaration?: boolean
}

/** E04 story 4.3 — decoded signature cap: 300 KB of PNG bytes. */
const MAX_SIGNATURE_BYTES = 300 * 1024
/** PNG magic number: 89 50 4E 47 (\x89PNG). */
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47]

/**
 * E04 story 4.3 — decode a `data:image/png;base64,…` signature dataURL into
 * raw bytes. Returns `bytes: null` when absent/blank; the bytes + MIME on
 * success; a field error string on any forgery (not a dataURL, not base64,
 * not a PNG, or over the size cap).
 */
function decodeSignature(
  value: unknown
): { bytes: Uint8Array | null; mime: string | null } | { error: string } {
  // Absent or blank means "no drawing"; any other non-string value (42, {},
  // []) is a forgery — the matrix's "present but not decodable → 400".
  if (value === undefined || value === null) return { bytes: null, mime: null }
  if (typeof value !== 'string') return { error: 'Signature must be a base64 PNG data URL.' }
  const raw = value.trim()
  if (raw === '') return { bytes: null, mime: null }
  const m = /^data:([a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+)?;base64,([\s\S]*)$/i.exec(raw)
  if (!m) return { error: 'Signature must be a base64 PNG data URL.' }
  const mime = (m[1] ?? 'image/png').toLowerCase()
  if (mime !== 'image/png') return { error: 'Signature must be a PNG image.' }
  // Size cap BEFORE decoding: base64 expands bytes by 4/3, so an encoded
  // string this long cannot possibly decode under the cap — reject without
  // allocating the decoded buffer (and the exact check below still rules).
  if (m[2].length > MAX_SIGNATURE_BYTES * 1.34) {
    return { error: 'Signature image is too large (max 300 KB).' }
  }
  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(Buffer.from(m[2], 'base64'))
  } catch {
    return { error: 'Signature is not valid base64 data.' }
  }
  if (bytes.length === 0) return { error: 'Signature is empty.' }
  if (!PNG_MAGIC.every((b, i) => bytes[i] === b)) {
    return { error: 'Signature must be a PNG image.' }
  }
  if (bytes.length > MAX_SIGNATURE_BYTES) {
    return { error: 'Signature image is too large (max 300 KB).' }
  }
  return { bytes, mime: 'image/png' }
}

/**
 * Shared member-form validator (E01-REQ-02 / E01-REQ-03 / E01-REQ-04):
 * the identical rules and error messages for POST (add) and PATCH (edit),
 * so the two endpoints can never drift apart. Extracted verbatim from S1's
 * inline validation in members.post.ts.
 */
export function validateMemberForm(
  body: Record<string, unknown>,
  opts?: ValidateMemberFormOptions
): MemberFormValidation {
  const errors: Record<string, string> = {}

  const fullName = str(body.full_name)
  if (!fullName) errors.full_name = 'Full name is required.'

  const section = str(body.section)
  if (!section) {
    if (opts?.requireSection !== false) errors.section = 'Section is required.'
  } else if (!(SECTIONS as readonly string[]).includes(section)) {
    errors.section = 'Section must be one of the CYO age bands.'
  }

  // E04 story 4.3 — a drawn signature (validated PNG dataURL → bytes) is a
  // full replacement for the typed declaration: the endpoint derives
  // `declared_by` from the signed-in secretary once it knows bytes are here.
  const sig = decodeSignature(body.signature)
  let signatureBytes: Uint8Array | null = null
  let signatureMime: string | null = null
  if ('error' in sig) {
    errors.signature = sig.error
  } else {
    signatureBytes = sig.bytes
    signatureMime = sig.mime
  }

  const declaredBy = str(body.declared_by)
  const declarationWaived = opts?.requireDeclaration === false || signatureBytes !== null
  if (!declaredBy && !declarationWaived) {
    errors.declared_by = 'Declaration signature is required.'
  }

  const dateOrNull = (v: unknown, field: string): string | null => {
    if (v === undefined || v === null || v === '') return null
    if (typeof v !== 'string' || !DATE_RE.test(v)) {
      errors[field] = 'Must be a date in YYYY-MM-DD form.'
      return null
    }
    // Reject impossible calendar dates (e.g. 2026-02-31) that DATE_RE alone lets through.
    const [y, m, d] = v.split('-').map(Number)
    const parsed = new Date(`${v}T00:00:00Z`)
    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.getUTCFullYear() !== y ||
      parsed.getUTCMonth() + 1 !== m ||
      parsed.getUTCDate() !== d
    ) {
      errors[field] = 'Must be a real calendar date in YYYY-MM-DD form.'
      return null
    }
    return v
  }

  const dob = dateOrNull(body.dob, 'dob')
  const declarationDate = dateOrNull(body.declaration_date, 'declaration_date')

  let age: number | null = null
  if (body.age !== undefined && body.age !== null && body.age !== '') {
    age = Number(body.age)
    if (!Number.isInteger(age) || age <= 0 || age > 120) {
      errors.age = 'Age must be a whole number.'
      age = null
    }
  }

  const gender = body.gender === 'Male' || body.gender === 'Female' ? body.gender : null
  if (body.gender !== undefined && body.gender !== null && body.gender !== '' && !gender) {
    errors.gender = 'Gender must be Male or Female.'
  }

  const photoConsent =
    body.photo_consent === 'agree' || body.photo_consent === 'disagree' ? body.photo_consent : null
  if (
    body.photo_consent !== undefined &&
    body.photo_consent !== null &&
    body.photo_consent !== '' &&
    !photoConsent
  ) {
    errors.photo_consent = 'Photo consent must be agree or disagree.'
  }

  const activitiesIn: string[] = Array.isArray(body.activities)
    ? (body.activities as unknown[]).filter((a): a is string => typeof a === 'string')
    : []
  const unknownActivities = activitiesIn.filter((a) => !(ACTIVITIES as readonly string[]).includes(a))
  if (unknownActivities.length > 0) {
    errors.activities = 'Unknown activity selected.'
  }
  const otherText = str(body.other_text)
  if (activitiesIn.includes('Other') && !otherText) {
    errors.other_text = 'Enter the "Other" activity text.'
  }

  return {
    errors,
    values: {
      full_name: fullName ?? '',
      preferred_name: str(body.preferred_name),
      dob,
      age,
      gender,
      section: section ?? '',
      class_school: str(body.class_school),
      member_phone: str(body.member_phone),
      home_address: str(body.home_address),
      ghana_post_address: str(body.ghana_post_address),
      guardian_name: str(body.guardian_name),
      guardian_relationship: str(body.guardian_relationship),
      guardian_phone: str(body.guardian_phone),
      guardian_alt_phone: str(body.guardian_alt_phone),
      guardian_email: str(body.guardian_email),
      baptized: bool(body.baptized),
      parish_of_baptism: str(body.parish_of_baptism),
      first_holy_communion: bool(body.first_holy_communion),
      confirmation: bool(body.confirmation),
      emergency_name: str(body.emergency_name),
      emergency_relationship: str(body.emergency_relationship),
      emergency_phone: str(body.emergency_phone),
      medical_conditions: str(body.medical_conditions),
      allergies: str(body.allergies),
      activities: activitiesIn,
      other_text: otherText,
      special_talent: str(body.special_talent),
      photo_consent: photoConsent,
      declared_by: declaredBy ?? '',
      declaration_date: declarationDate,
      signature: signatureBytes,
      signature_mime: signatureMime
    }
  }
}
