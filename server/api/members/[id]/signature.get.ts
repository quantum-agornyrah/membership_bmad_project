import { db } from '../../../utils/db'
import { requireAuth } from '../../../utils/auth'

/**
 * E04 story 4.3 / INV-5 — serve a member's finger-drawn signature PNG bytes
 * to a signed-in secretary only (401 otherwise), the exact sibling of the
 * digitize scan route. A member with no stored drawing is a 404; nothing is
 * ever served anonymously. no-store: minors' data must not sit in shared caches.
 */
export default defineEventHandler(async (event) => {
  await requireAuth(event)

  const rawId = getRouterParam(event, 'id')
  const id = Number(rawId)
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid member id', fatal: true })
  }

  const rows = await db().unsafe<{ signature: Buffer | null; signature_mime: string | null }[]>(
    'SELECT signature, signature_mime FROM members WHERE id = $1',
    [id]
  )
  if (rows.length === 0 || rows[0].signature === null || rows[0].signature === undefined) {
    throw createError({ statusCode: 404, statusMessage: 'Signature not found', fatal: true })
  }

  setHeader(event, 'content-type', rows[0].signature_mime ?? 'image/png')
  setHeader(event, 'cache-control', 'private, no-store')
  return send(event, rows[0].signature)
})
