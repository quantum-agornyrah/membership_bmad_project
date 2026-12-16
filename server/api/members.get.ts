import type { H3Event } from 'h3'
import { db } from '../utils/db'
import { requireAuth } from '../utils/auth'
import { formatMembershipNumber } from '../utils/numbers'

interface MemberRow {
  id: number
  number: number
  full_name: string
  section: string
  member_phone: string | null
  guardian_phone: string | null
  deleted: boolean
}

const DEFAULT_PAGE_SIZE = 20
const MAX_PAGE_SIZE = 100

/**
 * E01-REQ-05 / E01-REQ-06 / E01-REQ-07 — the member list with server-side
 * search and filters, newest first. Gated (INV-5).
 *
 * Query params:
 * - `q`        case-insensitive part of full_name/preferred_name, digits
 *              contained in the digit-normalized member/guardian phone, or a
 *              membership number as typed (CYO-1234, cyo 1234, CYO0042).
 * - `section`  exact section match.
 * - `activity` member has that activity (EXISTS on member_activities).
 * - `status`   'active' (default, deleted_at IS NULL) | 'deleted' (IS NOT NULL).
 * - `page`     optional 1-based page (E04-REQ-07). When `page` or `pageSize`
 *              is present the list is paginated and `X-Total-Count` carries
 *              the filtered total; a `page` past the last page is an empty
 *              200 list with the true total. Non-integer/zero/negative values
 *              or `pageSize` > 100 → 400. Without them the full list is
 *              returned as today (the JSON body stays a plain array either way).
 * No matches is an empty 200 list, never an error (E01-REQ-15).
 */
export default defineEventHandler(async (event) => {
  await requireAuth(event)

  const q = (getQueryValue(event, 'q') ?? '').trim()
  const section = (getQueryValue(event, 'section') ?? '').trim()
  const activity = (getQueryValue(event, 'activity') ?? '').trim()
  const status = (getQueryValue(event, 'status') ?? '').trim() || 'active'

  if (status !== 'active' && status !== 'deleted') {
    throw createError({ statusCode: 400, statusMessage: "status must be 'active' or 'deleted'", fatal: true })
  }

  // E04-REQ-07 — optional pagination. Activated only when `page` or
  // `pageSize` is present so no-param callers keep today's full-list body.
  const pageRaw = getQueryValue(event, 'page')
  const sizeRaw = getQueryValue(event, 'pageSize')
  const paginating = pageRaw !== undefined || sizeRaw !== undefined
  let page = 1
  let pageSize = DEFAULT_PAGE_SIZE
  if (paginating) {
    const p = parsePositiveInt(pageRaw ?? '1')
    const s = parsePositiveInt(sizeRaw ?? String(DEFAULT_PAGE_SIZE))
    if (p === null || s === null) {
      throw createError({ statusCode: 400, statusMessage: 'page and pageSize must be positive integers', fatal: true })
    }
    if (s > MAX_PAGE_SIZE) {
      throw createError({ statusCode: 400, statusMessage: `pageSize must be at most ${MAX_PAGE_SIZE}`, fatal: true })
    }
    page = p
    pageSize = s
  }

  const where: string[] = []
  const params: string[] = []
  const param = (v: string): string => {
    params.push(v)
    return `$${params.length}`
  }

  // Status: active list hides soft-deleted rows (S1); status=deleted shows them (S2).
  where.push(status === 'deleted' ? 'deleted_at IS NOT NULL' : 'deleted_at IS NULL')

  if (q !== '') {
    // Escape LIKE metacharacters so a typed %, _ or \ matches literally
    // (backslash is Postgres ILIKE's default escape character).
    const likeQ = q.replace(/[\\%_]/g, '\\$&')
    const name = param(`%${likeQ}%`)
    const digits = q.replace(/\D/g, '')
    // 2026-12-16: a typed membership number (CYO-1234 / cyo 1234 / CYO0042,
    // leading zeros optional) also matches the member's number column — the
    // roster's natural key. The "cyo" prefix means it never fires on the
    // phone-digit queries, which carry no prefix.
    const numMatch = /^cyo[- ]?0*(\d{1,4})$/i.exec(q)
    if (digits !== '') {
      // Digit-normalized phone match: q's digits anywhere in either phone.
      // ::text keeps the operator unambiguous for the parameter ("~" is overloaded).
      const digitParam = param(digits)
      const numberOr = numMatch ? ` OR number = ${param(numMatch[1])}::int` : ''
      where.push(
        `(full_name ILIKE ${name} OR preferred_name ILIKE ${name}
          OR regexp_replace(COALESCE(member_phone, ''), '\\D', '', 'g') ~ ${digitParam}::text
          OR regexp_replace(COALESCE(guardian_phone, ''), '\\D', '', 'g') ~ ${digitParam}::text${numberOr})`
      )
    } else {
      where.push(`(full_name ILIKE ${name} OR preferred_name ILIKE ${name})`)
    }
  }

  if (section !== '') where.push(`section = ${param(section)}`)

  if (activity !== '') {
    where.push(
      `EXISTS (SELECT 1 FROM member_activities ma
        JOIN activities a ON a.id = ma.activity_id
        WHERE ma.member_id = members.id AND a.name = ${param(activity)})`
    )
  }

  const whereSql = where.join(' AND ')
  let total: number | undefined

  // Companion COUNT keeps the filtered total exact even when the requested
  // page falls past the last page (E04-REQ-07: empty array with true total).
  if (paginating) {
    const countRows = await db().unsafe<{ count: number }[]>(
      `SELECT COUNT(*)::int AS count FROM members WHERE ${whereSql}`,
      params
    )
    total = countRows[0]?.count ?? 0
  }

  // Newest first (E04-REQ-07): membership numbers are sequential. The verify
  // scripts assert set-membership/counts only, never order.
  const listSql = `
    SELECT id, number, full_name, section, member_phone, guardian_phone,
           deleted_at IS NOT NULL AS deleted
    FROM members
    WHERE ${whereSql}
    ORDER BY number DESC${paginating ? ' LIMIT $' + (params.length + 1) + ' OFFSET $' + (params.length + 2) : ''}`
  const listParams = paginating ? [...params, String(pageSize), String((page - 1) * pageSize)] : params
  const rows = await db().unsafe<MemberRow[]>(listSql, listParams)

  if (paginating && total !== undefined) {
    setHeader(event, 'x-total-count', String(total))
  }

  return rows.map((m) => ({
    id: m.id,
    number: m.number,
    displayNumber: formatMembershipNumber(m.number),
    name: m.full_name,
    section: m.section,
    // E04-REQ-06 / OQ-1 — the roster Contact column: member phone, else
    // guardian phone. The same authenticated secretary already sees both on
    // the member detail page, so the INV-1/INV-5 gate is untouched.
    contact: m.member_phone || m.guardian_phone || null,
    // Derived, never stored: neither member phone nor guardian phone usable.
    missingContact: !m.member_phone && !m.guardian_phone,
    // Soft-delete flag so the list can badge deleted rows (status=deleted).
    deleted: m.deleted
  }))
})

/** Strictly "digits, value ≥ 1"; anything else → null (caller 400s). */
function parsePositiveInt(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null
  const n = Number(raw)
  return Number.isSafeInteger(n) && n >= 1 ? n : null
}

/** First value of a query param, tolerating repeated keys (first wins). */
function getQueryValue(event: H3Event, key: string): string | undefined {
  const raw = getQuery(event)[key]
  if (Array.isArray(raw)) return typeof raw[0] === 'string' ? raw[0] : undefined
  return typeof raw === 'string' ? raw : undefined
}
