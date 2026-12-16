/**
 * Birthday flyer (owner ask, Dec 2026; restyled Dec 2026 to the owner's
 * template) — draws a 1080×1350 WhatsApp-ready PNG on a canvas: white
 * poster, a tilted polaroid held by green tape holding the CYO roundel and
 * the member's name, a gold-and-cream balloon cluster, a date badge, big
 * HAPPY BIRTHDAY type with a blessing, and a "Wishes from all of us at"
 * footer. Runs in the browser only (event handlers); PT Sans is
 * self-hosted, so the flyer carries the same type as the site.
 */
export interface FlyerSpec {
  name: string
  section: string | null
  /** Next birthday as ISO (yyyy-mm-dd) — drives the badge + blessing. */
  birthdayIso: string
}

const GREEN = '#006830'
const DEEP = '#0C3B21'
const GOLD = '#f0b429'
const LIME = '#9CCC30'
const MINT = '#E4F2E6'
const MUTED = '#5c6b5d'

const W = 1080
const H = 1350

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
]

async function ensureFonts(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load('700 110px "PT Sans"'),
      document.fonts.load('400 30px "PT Sans"'),
      document.fonts.load('700 36px "PT Sans"')
    ])
  } catch {
    /* fall back to the generic stack below */
  }
}

const sans = (weight: number, size: number): string =>
  `${weight} ${size}px "PT Sans", "Trebuchet MS", sans-serif`

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0])
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`image load failed: ${src}`))
    img.src = src
  })
}

function balloon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  gold: boolean,
  knotY: number
): void {
  // String first so the balloon body overlaps its top end.
  ctx.strokeStyle = '#b9a25a'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x, y + r * 1.12)
  ctx.quadraticCurveTo(x + (x < 790 ? -18 : 18), (y + r + knotY) / 2, 790, knotY)
  ctx.stroke()
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.15)
  if (gold) {
    g.addColorStop(0, '#ffe9a8')
    g.addColorStop(0.45, GOLD)
    g.addColorStop(1, '#a97c10')
  } else {
    g.addColorStop(0, '#ffffff')
    g.addColorStop(0.55, '#f2ead2')
    g.addColorStop(1, '#c9bd97')
  }
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(x, y, r * 0.88, r, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = GOLD
  ctx.beginPath()
  ctx.moveTo(x - 7, y + r * 1.02)
  ctx.lineTo(x + 7, y + r * 1.02)
  ctx.lineTo(x, y + r * 1.18)
  ctx.closePath()
  ctx.fill()
}

export async function makeBirthdayFlyer(spec: FlyerSpec): Promise<Blob> {
  await ensureFonts()

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')

  const [, mRaw, dRaw] = spec.birthdayIso.split('-')
  const month = MONTHS[Number(mRaw) - 1]
  const dayNum = Number(dRaw)
  const dayOrd = ordinal(dayNum)

  // White poster + faint mint corner triangles (template backdrop).
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = MINT
  ctx.beginPath()
  ctx.moveTo(W, 250)
  ctx.lineTo(W, 430)
  ctx.lineTo(W - 120, 340)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(W, 610)
  ctx.lineTo(W, 740)
  ctx.lineTo(W - 95, 675)
  ctx.closePath()
  ctx.fill()

  // Vertical cursive "happy birthday" up the left edge (outlined script).
  ctx.save()
  ctx.translate(64, 1250)
  ctx.rotate(-Math.PI / 2)
  ctx.font = '120px cursive'
  ctx.strokeStyle = GREEN
  ctx.lineWidth = 2.2
  ctx.strokeText('happy birthday', 0, 0)
  ctx.restore()

  // Date badge — italic month + green ordinal circle.
  ctx.textAlign = 'right'
  ctx.fillStyle = DEEP
  ctx.font = 'italic ' + sans(700, 40)
  const monthW = ctx.measureText(month).width
  ctx.fillText(month, 905, 145)
  ctx.beginPath()
  ctx.arc(965, 132, 48, 0, Math.PI * 2)
  ctx.fillStyle = GREEN
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.textAlign = 'center'
  ctx.font = sans(700, 28)
  ctx.fillText(dayOrd, 965, 142)

  // Balloon cluster above the headline.
  const knot = 560
  const golds: [number, number, number][] = [
    [790, 240, 52],
    [720, 300, 46],
    [860, 296, 46],
    [672, 372, 40],
    [908, 368, 40],
    [762, 380, 42],
    [826, 386, 42]
  ]
  const creams: [number, number, number][] = [
    [700, 232, 36],
    [858, 234, 34],
    [742, 452, 34],
    [846, 456, 32],
    [792, 330, 30]
  ]
  for (const [x, y, r] of golds) balloon(ctx, x, y, r, true, knot)
  for (const [x, y, r] of creams) balloon(ctx, x, y, r, false, knot)

  // Headline: small spaced HAPPY over big BIRTHDAY + underline. BIRTHDAY
  // auto-fits its width so no browser font — bold or fallback — ever clips.
  ctx.textAlign = 'center'
  const cx2 = 812
  ctx.fillStyle = DEEP
  ctx.font = sans(700, 42)
  ctx.fillText('H A P P Y', cx2, 668)
  ctx.fillStyle = GREEN
  let bSize = 96
  ctx.font = sans(700, bSize)
  const maxW = 440
  let bW = ctx.measureText('BIRTHDAY').width
  if (bW > maxW) {
    bSize = Math.floor((bSize * maxW) / bW)
    ctx.font = sans(700, bSize)
    bW = ctx.measureText('BIRTHDAY').width
  }
  ctx.fillText('BIRTHDAY', cx2, 778)
  ctx.strokeStyle = '#111111'
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(cx2 - bW / 2 - 6, 800)
  ctx.lineTo(cx2 + bW / 2 + 6, 800)
  ctx.stroke()

  // Blessing.
  ctx.fillStyle = DEEP
  ctx.font = sans(400, 27)
  ctx.fillText('May God bless, enrich you abundantly', cx2, 858)
  ctx.fillText('and cause His face to shine upon you', cx2, 894)
  ctx.fillText('always all your days.', cx2, 930)

  // Dashed drop to the wishes-from block.
  ctx.strokeStyle = GREEN
  ctx.lineWidth = 3
  ctx.setLineDash([8, 9])
  ctx.beginPath()
  ctx.moveTo(cx2, 950)
  ctx.lineTo(cx2, 998)
  ctx.stroke()
  ctx.setLineDash([])
  ctx.fillStyle = GREEN
  ctx.beginPath()
  ctx.moveTo(cx2 - 8, 996)
  ctx.lineTo(cx2 + 8, 996)
  ctx.lineTo(cx2, 1012)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = MUTED
  ctx.font = sans(400, 26)
  ctx.fillText('Wishes from all of us at:', cx2, 1058)
  ctx.fillStyle = GREEN
  ctx.font = sans(700, 38)
  ctx.fillText('CYO MEMBERSHIP', cx2, 1102)
  ctx.fillStyle = MUTED
  ctx.font = sans(400, 24)
  ctx.fillText('St. John the Baptist Parish · Akwaley, Kasoa', cx2, 1140)

  // Motto foot strip.
  ctx.fillStyle = GOLD
  ctx.font = sans(700, 26)
  ctx.fillText('For God and Ghana · Thanks Be to God', W / 2, 1288)

  // ---- Polaroid: tilted white frame, lime plate, roundel, name caption.
  const px = 96
  const py = 130
  const pw = 470
  const ph = 640
  ctx.save()
  ctx.translate(px + pw / 2, py + ph / 2)
  ctx.rotate((-2.4 * Math.PI) / 180)
  ctx.translate(-(px + pw / 2), -(py + ph / 2))
  ctx.save()
  ctx.shadowColor = 'rgba(12, 59, 33, 0.25)'
  ctx.shadowBlur = 34
  ctx.shadowOffsetY = 14
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(px, py, pw, ph)
  ctx.restore()
  ctx.fillStyle = '#0C3B21'
  ctx.fillRect(px, py, pw, 6)

  // Lime plate with the roundel on its white chip (logo rule).
  const ix = px + 30
  const iy = py + 34
  const iw = pw - 60
  const ih = 440
  ctx.fillStyle = LIME
  ctx.fillRect(ix, iy, iw, ih)
  const ccx = ix + iw / 2
  const ccy = iy + ih / 2
  ctx.beginPath()
  ctx.arc(ccx, ccy, 118, 0, Math.PI * 2)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  try {
    const logo = await loadImage('/cyo-logo.png')
    ctx.drawImage(logo, ccx - 82, ccy - 82, 164, 164)
  } catch {
    // No roundel (offline preview): the member's initial keeps the chip alive.
    ctx.fillStyle = DEEP
    ctx.font = sans(700, 110)
    ctx.fillText((spec.name.trim()[0] ?? 'C').toUpperCase(), ccx, ccy + 38)
  }

  // Name caption (italic, like the template's "Joy Jaden").
  ctx.textAlign = 'center'
  ctx.fillStyle = DEEP
  ctx.font = 'italic ' + sans(700, 42)
  ctx.fillText(spec.name, px + pw / 2, iy + ih + 72)
  if (spec.section) {
    ctx.fillStyle = MUTED
    ctx.font = sans(400, 26)
    ctx.fillText(spec.section, px + pw / 2, iy + ih + 116)
  }

  // Green tape strips: top-right and bottom-left of the frame.
  ctx.fillStyle = 'rgba(0, 104, 48, 0.92)'
  ctx.save()
  ctx.translate(px + pw - 26, py + 8)
  ctx.rotate(Math.PI / 4)
  ctx.fillRect(-24, -70, 48, 140)
  ctx.restore()
  ctx.save()
  ctx.translate(px + 20, py + ph - 40)
  ctx.rotate(Math.PI / 4)
  ctx.fillRect(-24, -70, 48, 140)
  ctx.restore()
  ctx.restore()

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('flyer render failed')
  return blob
}
