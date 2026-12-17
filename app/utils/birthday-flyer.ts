/**
 * Birthday flyer (owner ask, Dec 2026; v3 — "simple, breathing room, texture,
 * profile icon"). A 1080×1350 WhatsApp-ready PNG drawn on a canvas:
 *
 * - textured mint field (fine dot grid + soft corner circles) with a white
 *   card floating on a soft shadow
 * - one centered column on a 12px spacing grid — generous, even gaps, nothing
 *   colliding: roundel chip, association lines, a green profile medallion
 *   (person glyph — there is no member photo), script Happy over a bold
 *   BIRTHDAY, a slim divider, the name, section, a quiet date pill, a single
 *   wish line, and a small letter-spaced footer
 * - PT Sans (body) and Great Vibes (the script "Happy", OFL-licensed,
 *   self-hosted under public/fonts/) are loaded explicitly, so the flyer
 *   looks identical on every phone instead of whatever fonts are installed.
 *
 * Runs in the browser only (event handlers).
 */
export interface FlyerSpec {
  name: string
  section: string | null
  /** Next birthday as ISO (yyyy-mm-dd) — drives the date pill. */
  birthdayIso: string
}

const GREEN = '#006830'
const DEEP = '#0C3B21'
const GOLD = '#c9a227'
const MINT = '#DCEBDD'
const SOFT = '#EEF4EE'
const INK = '#14210F'
const MUTED = '#5c6b5d'
const LINE = '#C9D6C9'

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
  // Script face is self-hosted (same reasoning as PT Sans): every phone gets
  // the SAME "Happy", not whatever cursive happens to be installed.
  try {
    const gv = new FontFace('Great Vibes', "url('/fonts/great-vibes-latin.woff2')")
    await gv.load()
    document.fonts.add(gv)
  } catch {
    /* fall back to the system script stack */
  }
  try {
    await Promise.all([
      document.fonts.load('700 110px "PT Sans"'),
      document.fonts.load('700 64px "PT Sans"'),
      document.fonts.load('400 30px "PT Sans"')
    ])
  } catch {
    /* fall back to the generic stack below */
  }
}

const sans = (weight: number, size: number): string =>
  `${weight} ${size}px "PT Sans", "Trebuchet MS", sans-serif`

/** Letter-spaced caps, done by hand so every browser renders it alike. */
const spaced = (s: string, gap = '\u2009'): string => s.toUpperCase().split('').join(gap)

/** Draw text at the current textAlign, auto-shrunk to maxWidth. */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  size: number,
  x: number,
  y: number,
  maxWidth: number
): void {
  ctx.font = sans(weight, size)
  if (ctx.measureText(text).width > maxWidth) {
    const fitted = Math.floor((size * maxWidth) / ctx.measureText(text).width)
    ctx.font = sans(weight, fitted)
  }
  ctx.fillText(text, x, y)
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

/** The person silhouette inside the medallion (no member photo exists). */
function personGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number): void {
  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, R, 0, Math.PI * 2)
  ctx.clip()
  ctx.fillStyle = '#FFFFFF'
  // head
  ctx.beginPath()
  ctx.arc(cx, cy - 0.2 * R, 0.3 * R, 0, Math.PI * 2)
  ctx.fill()
  // shoulders — an ellipse clipped by the medallion reads as a classic avatar
  ctx.beginPath()
  ctx.ellipse(cx, cy + 0.78 * R, 0.62 * R, 0.55 * R, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export async function makeBirthdayFlyer(spec: FlyerSpec): Promise<Blob> {
  await ensureFonts()

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')

  const [yRaw, mRaw, dRaw] = spec.birthdayIso.split('-')
  const dateLine = `${Number(dRaw)} ${MONTHS[Number(mRaw) - 1]} ${yRaw}`

  // ---- Textured mint field.
  ctx.fillStyle = SOFT
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = GREEN
  ctx.globalAlpha = 0.05
  for (let y = 26; y < H; y += 44) {
    for (let x = 26; x < W; x += 44) {
      ctx.beginPath()
      ctx.arc(x, y, 1.6, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 0.05
  ctx.beginPath()
  ctx.arc(1044, 40, 190, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(36, 1310, 220, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1

  // ---- White card, floating on a soft shadow.
  ctx.save()
  ctx.shadowColor = 'rgba(12, 59, 33, 0.16)'
  ctx.shadowBlur = 40
  ctx.shadowOffsetY = 14
  roundRect(ctx, 64, 64, W - 128, H - 128, 44)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.restore()

  const cx = W / 2

  // ---- Header: roundel chip (white circle — logo rule), association lines.
  try {
    const logo = await loadImage('/cyo-logo.png')
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, 168, 34, 0, Math.PI * 2)
    ctx.closePath()
    ctx.clip()
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(cx - 34, 134, 68, 68)
    ctx.drawImage(logo, cx - 26, 142, 52, 52)
    ctx.restore()
  } catch {
    ctx.beginPath()
    ctx.arc(cx, 168, 34, 0, Math.PI * 2)
    ctx.fillStyle = MINT
    ctx.fill()
    ctx.fillStyle = DEEP
    ctx.textAlign = 'center'
    ctx.font = sans(700, 18)
    ctx.fillText('CYO', cx, 174)
  }

  ctx.textAlign = 'center'
  ctx.fillStyle = INK
  fitText(ctx, spaced('Catholic Youth Organization'), 700, 21, cx, 244, 840)
  ctx.fillStyle = MUTED
  fitText(ctx, 'St. John the Baptist Parish · Akweley, Kasoa', 400, 19, cx, 276, 700)

  // ---- Profile medallion: gradient disc, person glyph, quiet ring.
  const R = 126
  const my = 440
  ctx.beginPath()
  ctx.arc(cx, my, R + 16, 0, Math.PI * 2)
  ctx.strokeStyle = MINT
  ctx.lineWidth = 3
  ctx.stroke()
  const disc = ctx.createLinearGradient(cx, my - R, cx, my + R)
  disc.addColorStop(0, '#8FCBA8')
  disc.addColorStop(1, GREEN)
  ctx.beginPath()
  ctx.arc(cx, my, R, 0, Math.PI * 2)
  ctx.fillStyle = disc
  ctx.fill()
  personGlyph(ctx, cx, my, R)

  // ---- Headline: script Happy over bold BIRTHDAY.
  ctx.save()
  ctx.textAlign = 'center'
  ctx.fillStyle = GREEN
  ctx.font = '400 126px "Great Vibes", "Segoe Script", "Bradley Hand", cursive'
  ctx.fillText('Happy', cx, 690)
  ctx.restore()

  ctx.textAlign = 'center'
  ctx.fillStyle = INK
  fitText(ctx, 'BIRTHDAY', 700, 104, cx, 812, 800)

  // ---- Slim divider with a gold lozenge — the one piece of jewellery.
  ctx.strokeStyle = LINE
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(cx - 200, 866)
  ctx.lineTo(cx - 24, 866)
  ctx.moveTo(cx + 24, 866)
  ctx.lineTo(cx + 200, 866)
  ctx.stroke()
  ctx.fillStyle = GOLD
  ctx.save()
  ctx.translate(cx, 866)
  ctx.rotate(Math.PI / 4)
  ctx.fillRect(-7, -7, 14, 14)
  ctx.restore()

  // ---- Name, section, date — each on its own line, even rhythm.
  ctx.textAlign = 'center'
  ctx.fillStyle = DEEP
  fitText(ctx, spec.name.toUpperCase(), 700, 62, cx, 940, 840)
  if (spec.section) {
    ctx.fillStyle = MUTED
    fitText(ctx, spec.section, 400, 26, cx, 982, 700)
  }

  // Date pill.
  ctx.font = sans(700, 24)
  const pw = ctx.measureText(dateLine).width + 64
  roundRect(ctx, cx - pw / 2, 1014, pw, 56, 28)
  ctx.fillStyle = MINT
  ctx.fill()
  ctx.fillStyle = DEEP
  ctx.font = sans(700, 24)
  ctx.fillText(dateLine, cx, 1051)

  // ---- One wish, then quiet space.
  ctx.fillStyle = INK
  fitText(ctx, 'Wishing you a year filled with God’s blessings,', 400, 30, cx, 1124, 860)
  fitText(ctx, 'joy and good health.', 400, 30, cx, 1164, 860)

  // ---- Footer — kept well inside the card edge.
  ctx.fillStyle = MUTED
  fitText(ctx, spaced('Wishes from all of us at CYO'), 700, 18, cx, 1222, 760)
  ctx.fillStyle = GREEN
  fitText(ctx, 'For God and Ghana · Thanks Be to God', 700, 21, cx, 1258, 700)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('flyer render failed')
  return blob
}
