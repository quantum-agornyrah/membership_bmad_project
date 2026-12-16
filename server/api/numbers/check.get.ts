import { db } from '../../utils/db'
import { requireAuth } from '../../utils/auth'
import { formatMembershipNumber } from '../../utils/numbers'

/**
 * E01-REQ-19 (OKR-2, KR-2.2) — the in-app number-series check.
 * Reports reused numbers, missing numbers and whether the series is gapless,
 * so a secretary can record the KR-2.2 result at any time. Gated (INV-5).
 * All reads run in one transaction; the series row is read FOR SHARE — the
 * writer's FOR UPDATE counterpart (registry.ts) — so a concurrent add blocks
 * until this check finishes and the report is one consistent snapshot. The
 * missing-number scan is clamped to LEAST(max, next-1): numbers beyond the
 * series pointer are the out-of-step clause's business, not "missing".
 */
export default defineEventHandler(async (event) => {
  await requireAuth(event)

  const sql = db()

  const result = await sql.begin(async (tx) => {
    const [series] = await tx.unsafe<{ next: number }[]>(
      'SELECT next FROM number_series WHERE id = 1 FOR SHARE'
    )
    const [maxRow] = await tx.unsafe<{ max_number: number }[]>(
      'SELECT COALESCE(MAX(number), 0)::int AS max_number FROM members'
    )

    const dupRows = await tx.unsafe<{ number: number; n: number }[]>(
      'SELECT number, COUNT(*)::int AS n FROM members GROUP BY number HAVING COUNT(*) > 1 ORDER BY number'
    )

    // Clamped to the range the series has actually handed out: beyond the
    // pointer, a hole means "out of step" (reported by that clause), not a
    // missing member number.
    const missingRows =
      maxRow.max_number > 0
        ? await tx<{ missing_number: number }[]>`
            SELECT n AS missing_number
            FROM generate_series(1, LEAST(${maxRow.max_number}::int, ${series.next} - 1)) AS n
            WHERE n NOT IN (SELECT number FROM members)
            ORDER BY n
          `
        : []

    const total = await tx.unsafe<{ n: number }[]>('SELECT COUNT(*)::int AS n FROM members')

    const reusedNumbers = dupRows.map((r) => r.number)
    const missingNumbers = missingRows.map((r) => r.missing_number)
    const gapless =
      missingNumbers.length === 0 && reusedNumbers.length === 0 && series.next === maxRow.max_number + 1

    return {
      ok: gapless,
      totalMembers: total[0].n,
      maxNumber: maxRow.max_number,
      expectedNext: maxRow.max_number + 1,
      actualNext: series.next,
      reusedNumbers,
      missingNumbers,
      display: {
        maxNumber: maxRow.max_number > 0 ? formatMembershipNumber(maxRow.max_number) : null,
        next: formatMembershipNumber(series.next)
      },
      // The recordable KR-2.2 statement.
      statement: gapless
        ? `Zero reused or missing numbers: gapless CYO-NNNN series up to ${maxRow.max_number > 0 ? formatMembershipNumber(maxRow.max_number) : 'CYO-0000'}, next number ${formatMembershipNumber(series.next)}.`
        : [
            reusedNumbers.length > 0 && `Reused numbers: ${reusedNumbers.map(formatMembershipNumber).join(', ')}`,
            missingNumbers.length > 0 && `Missing numbers: ${missingNumbers.map(formatMembershipNumber).join(', ')}`,
            series.next !== maxRow.max_number + 1 &&
              `Series out of step: expected next ${formatMembershipNumber(maxRow.max_number + 1)}, found ${formatMembershipNumber(series.next)}`
          ]
            .filter(Boolean)
            .join('; ')
    }
  })

  return result
})
