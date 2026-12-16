import { db } from '../utils/db'
import { requireAuth } from '../utils/auth'

/** Accepted scan formats — matches the digitizations.scan_mime CHECK. */
const SCAN_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const

/** Trust boundary: the browser downscales, the server re-checks the bytes. */
const MAX_SCAN_BYTES = 4 * 1024 * 1024

function fieldError(field: string, message: string): never {
  throw createError({
    statusCode: 400,
    statusMessage: 'Validation failed',
    data: { errors: { [field]: message } },
    fatal: true
  })
}

/**
 * E02-REQ-01 — upload a photographed paper form. Stores the scan bytes plus a
 * pending row in `digitizations`; nothing touches `members` until the review
 * screen POSTs confirm (INV-2), so the pending scan is invisible to the
 * member list/search/export (E02-REQ-06). Gated (INV-1/INV-5).
 */
export default defineEventHandler(async (event) => {
  const user = await requireAuth(event)

  // Door pre-check (2026-12-16): the multipart body is the scan plus a few
  // kilobytes of boundary/field overhead, so a content-length that far over
  // the cap is guaranteed oversize — reject before readMultipartFormData
  // buffers the whole upload into memory. Smaller bodies still get the
  // exact decoded-byte check below (the 64 KB tolerance covers the overhead).
  const contentLength = Number(getHeader(event, 'content-length') ?? 0)
  if (contentLength > MAX_SCAN_BYTES + 64 * 1024) {
    fieldError('scan', 'The photo is too large (max 4 MB). Take it again from further away.')
  }

  const parts = await readMultipartFormData(event).catch(() => undefined)
  const file = (parts ?? []).find((p) => p.name === 'scan' && p.data && p.data.length > 0)

  if (!file || !file.data || file.data.length === 0) {
    fieldError('scan', 'Attach a photo of the registration form.')
  }
  const mime = file.type ?? ''
  if (!(SCAN_MIMES as readonly string[]).includes(mime)) {
    fieldError('scan', 'The photo must be a JPEG, PNG or WebP image.')
  }
  if (file.data.length > MAX_SCAN_BYTES) {
    fieldError('scan', 'The photo is too large (max 4 MB). Take it again from further away.')
  }

  const [row] = await db().unsafe<{ id: number }[]>(
    'INSERT INTO digitizations (scan, scan_mime, created_by) VALUES ($1, $2, $3) RETURNING id',
    [file.data, mime, user.id]
  )

  setResponseStatus(event, 201)
  return { ok: true, id: row.id }
})
