import type { H3Event } from 'h3'
import { db } from '../utils/db'
import { requireAuth } from '../utils/auth'

/**
 * Birthdays (owner ask, Dec 2026) — the CYO birthday register: every active
 * member with a date of birth, sorted by how far off the next birthday is,
 * split into "today" (wish them now!) and the next 30 days so the secretary
 * can plan the wishes and the flyer. Read-only, gated like the roster
 * (INV-1/INV-5 — nothing here leaves the sign-in wall).
 */
interface BirthdayRow {
  id: number
  number: number
  full_name: string
  preferred_name: string | null
  section: string | null
  dob: Date | string | null
  age: number | null
}

export interface BirthdayItem {
  id: number
  number: number
  full_name: string
  preferred_name: string | null
  section: string | null
  dob: string
  /** Age the member turns (or turned) on the next birthday. */
  turning: number
  /** 0 = today; 1 = tomorrow; … */
  days_away: number
  /** Next birthday as ISO (yyyy-mm-dd). */
  next_on: string
}

const HORIZON_DAYS = 30

export default defineEventHandler(async (event: H3Event) => {
  await requireAuth(event)

  const sql = db()
  const rows = await sql<BirthdayRow[]>`
    SELECT id, number, full_name, preferred_name, section, dob, age
    FROM members
    WHERE deleted_at IS NULL AND dob IS NOT NULL
  `

  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  const items: BirthdayItem[] = []
  for (const r of rows) {
    // postgres.js hands DATE columns back as JS Dates — read either shape.
    const iso = r.dob instanceof Date ? r.dob.toISOString().slice(0, 10) : String(r.dob ?? '').slice(0, 10)
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
    if (!m) continue
    const birthYear = Number(m[1])
    const mm = Number(m[2])
    const dd = Number(m[3])
    let next = new Date(today.getFullYear(), mm - 1, dd)
    if (next < today) next = new Date(today.getFullYear() + 1, mm - 1, dd)
    const daysAway = Math.round((next.getTime() - today.getTime()) / 86_400_000)
    items.push({
      id: r.id,
      number: r.number,
      full_name: r.full_name,
      preferred_name: r.preferred_name,
      section: r.section,
      dob: iso,
      turning: next.getFullYear() - birthYear,
      days_away: daysAway,
      next_on: `${next.getFullYear()}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`
    })
  }

  items.sort((a, b) => a.days_away - b.days_away || a.full_name.localeCompare(b.full_name))

  return {
    today: items.filter((i) => i.days_away === 0),
    upcoming: items.filter((i) => i.days_away > 0 && i.days_away <= HORIZON_DAYS),
    later: items.filter((i) => i.days_away > HORIZON_DAYS),
    total: items.length
  }
})
