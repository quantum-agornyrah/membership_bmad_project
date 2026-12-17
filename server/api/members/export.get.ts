import type { H3Event } from 'h3'
import PDFDocument from 'pdfkit'
import { db } from '../../utils/db'
import { requireAuth } from '../../utils/auth'
import { formatMembershipNumber } from '../../utils/numbers'

interface ExportRow {
  number: number
  full_name: string
  section: string
  age: number | null
  member_phone: string | null
  guardian_name: string | null
  guardian_relationship: string | null
  guardian_phone: string | null
  activities: string | null
}

// --- PDF Export Template tokens (DESIGN.md §PDF Export Template) -----------
const MARGIN = 40 // A4 portrait, 40pt margins
const CYO_GREEN = '#006830'
const DEEP_GREEN = '#0C3B21'
const SEPARATOR = '#D9E4DB'
const ZEBRA = '#F6F8F6'
const MUTED = '#5c6b5d'
const INK = '#212121'
const PARISH = 'St. John the Baptist Parish — Catholic Youth Organization, Akweley, Kasoa'
const MOTTO = 'For God and Ghana · Thanks Be to God'
const LOGO_HEIGHT = 36
const HEAD_FONT = 'Helvetica-Bold'
const BODY_FONT = 'Helvetica'

/**
 * The five register columns inside the A4 content width (595.28 − 2×40 =
 * 515.28pt). Dec 2026 (owner ask): No. · Name · Phone · Age · Guardian —
 * members group under the three age-section heading bands, and every phone
 * number prints in brackets. Widths carry the longest unbreakable tokens
 * with room to spare: "CYO-0001" (39.5pt), the verify-s3 fixture name and
 * guardian lines ("Verifythree Alpha <15-digit token>" ≈ 137.9pt, its
 * guardian ≈ 132.3pt) and the fixture's bracketed 19-digit phones
 * (≈ 89.8 + brackets ≈ 99.2pt) each stay on one line, so text extraction
 * always yields them whole (INV-5).
 */
const PAD_X = 2.5
const PAD_Y = 3
const COLUMNS = [
  { head: 'No. ', width: 45.5 },
  { head: 'Name ', width: 148 },
  { head: 'Phone ', width: 105 },
  { head: 'Age ', width: 38 },
  { head: 'Guardian ', width: 178.78 }
]

/** The three age sections, in register order (0001 CHECK constraint). */
const SECTION_ORDER = ['Infant Jesus (6–11)', 'Young Apostles (12–17)', 'Christian Soldiers (18+)']
const SECTION_BG = '#E8F3EA' // DESIGN.md primary-soft, as a PDF tint

/**
 * E01-REQ-13 — PDF export of the full active member list with contacts.
 * Gated (INV-1); renders only deleted_at IS NULL rows (INV-3: the export is
 * a read — it never touches the number series).
 *
 * Response: application/pdf, A4 portrait, attachment filename carrying the
 * date. An empty registry is a 200 with a "No members." line, not an error.
 *
 * E04 story 4.4 (REQ-12) — the layout follows DESIGN.md §PDF Export
 * Template: logo + title header, a 5-column table (No. · Name · Phone · Age
 * · Guardian, phones in brackets — Dec 2026) whose rows are grouped
 * under the three age-section heading bands (the Section column
 * was removed in favor of the groups), repeating white-on-green heads, zebra
 * rows and 0.5pt separators, a totals line and a motto footer with {i}/{n}
 * on every page. Nothing is set above 13pt. The gate and the
 * response headers are untouched (INV-1, INV-5).
 */
export default defineEventHandler(async (event) => {
  await requireAuth(event)

  // Same active-rows shape as members.get.ts, plus the activity names.
  const rows = await db().unsafe<ExportRow[]>(
    `SELECT number, full_name, section, age, member_phone,
            guardian_name, guardian_relationship, guardian_phone,
            (SELECT string_agg(a.name, ', ' ORDER BY a.name)
               FROM member_activities ma
               JOIN activities a ON a.id = ma.activity_id
              WHERE ma.member_id = m.id) AS activities
     FROM members m
     WHERE deleted_at IS NULL
     ORDER BY number`
  )

  const date = new Date().toISOString().slice(0, 10)
  const logo = await loadLogo()
  const pdf = await renderRosterPdf(rows, date, logo)

  setHeader(event, 'content-type', 'application/pdf')
  setHeader(
    event,
    'content-disposition',
    `attachment; filename="cyo-member-list-${date}.pdf"`
  )
  return pdf
})

/**
 * The roundel, riding the server bundle as a Nitro server asset (baseName
 * 'branding' → app/public, see nuxt.config.ts). getItemRaw is the binary
 * path: the dev fs driver answers with a Buffer, the inlined production
 * build (no raw support) falls through to its Uint8Array. A missing logo is
 * fail-safe: the export renders, just without the image.
 */
async function loadLogo(): Promise<Buffer | null> {
  try {
    const raw = await useStorage('assets:branding').getItemRaw('cyo-logo.png')
    if (!raw) return null
    if (Buffer.isBuffer(raw)) return raw
    if (raw instanceof Uint8Array) return Buffer.from(raw)
    if (typeof raw === 'string') return Buffer.from(raw, 'base64')
    return null
  } catch {
    return null
  }
}

/** Width × height from the IHDR chunk of a PNG; null if the bytes are not one. */
function pngSize(buf: Buffer): { w: number; h: number } | null {
  if (buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) }
  }
  return null
}

/** Guardian cell keeps today's substance: "name (relationship) · phone". */
function guardianCell(m: ExportRow): string {
  if (m.guardian_name) {
    const rel = m.guardian_relationship ? ` (${m.guardian_relationship})` : ''
    const phone = m.guardian_phone ? ` (${m.guardian_phone})` : ''
    return `${m.guardian_name}${rel}${phone}`
  }
  return m.guardian_phone ? `(${m.guardian_phone})` : '—'
}

function renderRosterPdf(rows: ExportRow[], date: string, logo: Buffer | null): Promise<Buffer> {
  const doc = new PDFDocument({
    size: 'A4',
    layout: 'portrait',
    margin: MARGIN,
    // Keep pages in the buffer until the end so stampFooters can walk
    // bufferedPageRange/switchToPage and number all of them.
    bufferPages: true,
    info: { Title: 'CYO Membership List', Author: 'CYO Membership Registry' }
  })

  const chunks: Buffer[] = []
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
  })

  const width = doc.page.width - MARGIN * 2

  // --- Header block: logo left, 13pt title, 8.5pt sub-line ----------------
  // Fail-safe: a missing logo, or bytes that are not a readable PNG (pngSize
  // null/degenerate), renders the header without the image — doc.image()
  // would throw "Unknown image format" on those.
  let headerTextX = MARGIN
  const logoSize = logo ? pngSize(logo) : null
  if (logo && logoSize && logoSize.w > 0 && logoSize.h > 0) {
    const logoWidth = (logoSize.w / logoSize.h) * LOGO_HEIGHT
    doc.image(logo, MARGIN, MARGIN, { width: logoWidth, height: LOGO_HEIGHT })
    headerTextX = MARGIN + logoWidth + 10
  }
  doc
    .font(HEAD_FONT)
    .fontSize(13)
    .fillColor(DEEP_GREEN)
    .text('CYO Membership List', headerTextX, MARGIN + 4, { lineBreak: false })
  const count = rows.length
  const subLine =
    count === 0
      ? `${PARISH} · Generated ${date}`
      : `${PARISH} · Generated ${date} · ${count} ${count === 1 ? 'member' : 'members'}`
  doc
    .font(BODY_FONT)
    .fontSize(8.5)
    .fillColor(MUTED)
    .text(subLine, headerTextX, MARGIN + 22, { lineBreak: false })

  const tableTop = MARGIN + LOGO_HEIGHT + 18
  if (count === 0) {
    doc.font(BODY_FONT).fontSize(9).fillColor(INK).text('No members.', MARGIN, tableTop + 6)
  } else {
    // Grouped by the three age sections (Dec 2026) — each group gets a
    // tinted heading band instead of a Section column. A row outside the
    // three sections (the 0001 CHECK says impossible) would ride a final
    // "Other" band, so nothing silently vanishes from the register printout.
    const groups = [
      ...SECTION_ORDER.map((name) => ({
        name,
        members: rows.filter((r) => r.section === name)
      })),
      { name: 'Other', members: rows.filter((r) => !SECTION_ORDER.includes(r.section)) }
    ].filter((g) => g.members.length > 0)

    const bottomLimit = () => doc.page.height - doc.page.margins.bottom - 24
    const bandH = sectionBandHeight(doc)
    const headH = headRowHeight(doc)

    let y = tableTop
    for (const g of groups) {
      // Never strand a band + head row at the foot of a page.
      if (y + bandH + headH + 14 > bottomLimit()) {
        doc.addPage()
        y = doc.page.margins.top
      }
      y = drawSectionBand(doc, y, g.name, g.members.length)
      y = drawHeadRow(doc, y)

      g.members.forEach((m, i) => {
        const cells = [
          formatMembershipNumber(m.number),
          m.full_name,
          m.member_phone ? `(${m.member_phone})` : '—',
          m.age != null ? String(m.age) : '—',
          guardianCell(m)
        ]
        // Row height = the tallest wrapped cell.
        const height =
          Math.max(
            ...cells.map((cell, c) =>
              doc
                .font(BODY_FONT)
                .fontSize(8.5)
                .heightOfString(cell, { width: COLUMNS[c].width - PAD_X * 2 })
            )
          ) +
          PAD_Y * 2

        // Page break: fresh page, the section band and the green head row
        // repeat at the top margin. The table stops 24pt above the bottom
        // margin — the footer strip, which pdfkit would otherwise page-break
        // around (text() never draws below page.maxY() without adding a page).
        if (y + height > bottomLimit()) {
          doc.addPage()
          y = drawSectionBand(doc, doc.page.margins.top, g.name, g.members.length, true)
          y = drawHeadRow(doc, y)
        }

        if (i % 2 === 1) doc.rect(MARGIN, y, width, height).fill(ZEBRA)
        cells.forEach((cell, c) => {
          const x = MARGIN + COLUMNS.slice(0, c).reduce((s, col) => s + col.width, 0)
          doc
            .font(BODY_FONT)
            .fontSize(8.5)
            .fillColor(INK)
            .text(cell, x + PAD_X, y + PAD_Y, { width: COLUMNS[c].width - PAD_X * 2 })
        })
        // Hairline at the very bottom edge of the row (inside it, so the next
        // row's zebra fill never clips it).
        doc
          .lineWidth(0.5)
          .strokeColor(SEPARATOR)
          .moveTo(MARGIN, y + height - 0.25)
          .lineTo(MARGIN + width, y + height - 0.25)
          .stroke()
        y += height
      })

      y += 8 // air between sections
    }

    doc
      .font(HEAD_FONT)
      .fontSize(9)
      .fillColor(INK)
      .text(`Total: ${count} ${count === 1 ? 'member' : 'members'}`, MARGIN, y + 4, {
        lineBreak: false
      })
  }

  stampFooters(doc)
  doc.end()
  return done
}

/** Height of the white-on-green head row (also used for page-break math). */
function headRowHeight(doc: InstanceType<typeof PDFDocument>): number {
  return doc.font(HEAD_FONT).fontSize(9).heightOfString('Ag') + 9
}

/** White-on-CYO-green head row starting at y; returns the y below it. */
function drawHeadRow(doc: InstanceType<typeof PDFDocument>, y: number): number {
  const width = doc.page.width - MARGIN * 2
  const height = headRowHeight(doc)
  doc.rect(MARGIN, y, width, height).fill(CYO_GREEN)
  let x = MARGIN
  for (const col of COLUMNS) {
    doc
      .font(HEAD_FONT)
      .fontSize(9)
      .fillColor('#FFFFFF')
      .text(col.head, x + PAD_X, y + 4.5, { width: col.width - PAD_X * 2, lineBreak: false })
    x += col.width
  }
  return y + height
}

/** Height of a section heading band (also used for page-break math). */
function sectionBandHeight(doc: InstanceType<typeof PDFDocument>): number {
  return doc.font(HEAD_FONT).fontSize(9.5).heightOfString('Ag') + 9
}

/**
 * Soft-green band naming the age section above its group of rows, with the
 * group's member count at the right. `continued` marks the band redrawn on a
 * fresh page mid-section.
 */
function drawSectionBand(
  doc: InstanceType<typeof PDFDocument>,
  y: number,
  name: string,
  count: number,
  continued = false
): number {
  const width = doc.page.width - MARGIN * 2
  const height = sectionBandHeight(doc)
  doc.rect(MARGIN, y, width, height).fill(SECTION_BG)
  doc
    .font(HEAD_FONT)
    .fontSize(9.5)
    .fillColor(DEEP_GREEN)
    .text(`${name}${continued ? ' — continued' : ''}`, MARGIN + PAD_X * 2, y + 4.5, {
      lineBreak: false
    })
  const label = `${count} ${count === 1 ? 'member' : 'members'}`
  const labelW = doc.font(BODY_FONT).fontSize(8.5).widthOfString(label)
  doc
    .font(BODY_FONT)
    .fontSize(8.5)
    .fillColor(MUTED)
    .text(label, MARGIN + width - PAD_X * 2 - labelW, y + 5, { lineBreak: false })
  return y + height
}

/**
 * Motto + "{i}/{n}" on every page, stamped after all content is written via
 * the bufferedPageRange/switchToPage trick so the total is known. The strip
 * sits inside the bottom margin, which the table never draws into.
 */
function stampFooters(doc: InstanceType<typeof PDFDocument>): void {
  const { start, count } = doc.bufferedPageRange()
  const width = doc.page.width - MARGIN * 2
  // Just above page.maxY(): pdfkit's text() would otherwise open a new page
  // for any line that starts inside the bottom margin.
  const y = doc.page.height - MARGIN - 13
  for (let i = 0; i < count; i++) {
    doc.switchToPage(start + i)
    doc
      .font(BODY_FONT)
      .fontSize(7.5)
      .fillColor(MUTED)
      .text(MOTTO, MARGIN, y, { width, align: 'center', lineBreak: false })
    doc.text(`${i + 1}/${count}`, MARGIN, y, { width, align: 'right', lineBreak: false })
  }
}
