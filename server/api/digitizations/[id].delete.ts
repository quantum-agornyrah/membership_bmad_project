import { db } from '../../utils/db'
import { requireAuth } from '../../utils/auth'

/**
 * E02-REQ-11 — discard a mistaken upload: a PENDING digitization's row and scan
 * bytes are deleted for good, so it leaves the waiting list and every count.
 * A confirmed digitization is refused (409): its scan stays linked to the
 * member it produced forever (INV-4). The row is locked FOR UPDATE before the
 * delete, exactly like confirm does, so a discard and a confirm racing on the
 * same id serialize — the loser sees the row gone (404) or confirmed (409) and
 * a member is never created without its scan link (INV-4). Gated (INV-1).
 */
export default defineEventHandler(async (event) => {
  await requireAuth(event)

  const rawId = getRouterParam(event, 'id')
  const id = Number(rawId)
  // int4 upper bound: serial ids live in `integer`, and an integral value past
  // it would sail past Number.isInteger and make Postgres error the route.
  if (!Number.isInteger(id) || id <= 0 || id > 2_147_483_647) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid digitization id', fatal: true })
  }

  const sql = db()

  await sql.begin(async (tx) => {
    const [dig] = await tx.unsafe<{ id: number; confirmed_at: string | null }[]>(
      'SELECT id, confirmed_at FROM digitizations WHERE id = $1 FOR UPDATE',
      [id]
    )
    if (!dig) {
      throw createError({ statusCode: 404, statusMessage: 'Digitization not found', fatal: true })
    }
    if (dig.confirmed_at !== null && dig.confirmed_at !== undefined) {
      throw createError({
        statusCode: 409,
        statusMessage: 'This upload was already confirmed into a member and cannot be discarded',
        fatal: true
      })
    }

    await tx`DELETE FROM digitizations WHERE id = ${id}`
  })

  return { ok: true }
})
