/**
 * Birthday flyer (owner ask, Dec 2026; second restyle to the owner's cleaner
 * template) — draws a 1080×1350 WhatsApp-ready PNG on a canvas: soft-mint
 * field, white poster card, a deep-green side band, a big rounded photo
 * frame (CYO roundel inside) with the birthday date on a round badge at its
 * corner, script "Happy" over a giant black BIRTHDAY, a green gradient name
 * bar, the wish, and a letter-spaced footer. Runs in the browser only
 * (event handlers); PT Sans is self-hosted, so the flyer carries the same
 * type as the site.
 */
export interface FlyerSpec {
  name: string
  section: string | null
  /** Next birthday as ISO (yyyy-mm-dd) — drives the date badge. */
  birthdayIso: string
}

const GREEN = '#006830'
const DEEP = '#0C3B21'
const MINT = '#DCEBDD'
const SOFT = '#EEF4EE'
const INK = '#14210F'
const MUTED = '#5c6b5d'

const W = 1080
const H = 1350

const MONTHS_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']

async function ensureFonts(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load('700 150px "PT Sans"'),
      document.fonts.load('400 34px "PT Sans"'),
      document.fonts.load('700 34px "PT Sans"')
    ])
  } catch {
    /* fall back to the generic stack below */
  }
}

const sans = (weight: number, size: number): string =>
  `${weight} ${size}px "PT Sans", "Trebuchet MS", sans-serif`

function ordinal(n: number): string {
  const s = ['TH', 'ST', 'ND', 'RD']
  const v = n % 100
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0])
}

/** Letter-spaced caps, done by hand so every browser renders it alike. */
const spaced = (s: string, gap = '\u2009'): string => s.toUpperCase().split('').join(gap)

/** Draw text auto-shrunk to maxWidth; returns the drawn width. */
function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  size: number,
  x: number,
  y: number,
  maxWidth: number
): number {
  ctx.font = sans(weight, size)
  let wpx = ctx.measureText(text).width
  if (wpx > maxWidth) {
    const fitted = Math.floor((size * maxWidth) / wpx)
    ctx.font = sans(weight, fitted)
    wpx = ctx.measureText(text).width
  }
  ctx.fillText(text, x, y)
  return wpx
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

export async function makeBirthdayFlyer(spec: FlyerSpec): Promise<Blob> {
  await ensureFonts()

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')

  const [, mRaw, dRaw] = spec.birthdayIso.split('-')
  const monthShort = MONTHS_SHORT[Number(mRaw) - 1]
  const dayOrd = ordinal(Number(dRaw))

  // Soft-mint field + white poster card.
  ctx.fillStyle = SOFT
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  ctx.shadowColor = 'rgba(12, 59, 33, 0.14)'
  ctx.shadowBlur = 36
  ctx.shadowOffsetY = 12
  roundRect(ctx, 46, 46, W - 92, H - 92, 40)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.restore()

  // Deep-green side band with a faint texture.
  roundRect(ctx, 46, 250, 262, 810, 46)
  ctx.fillStyle = DEEP
  ctx.fill()
  ctx.globalAlpha = 0.07
  ctx.fillStyle = '#FFFFFF'
  ctx.beginPath()
  ctx.arc(150, 430, 120, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(250, 900, 150, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = 1

  // Header: roundel chip, divider, association lines.
  try {
    const logo = await loadImage('/cyo-logo.png')
    ctx.save()
    ctx.beginPath()
    ctx.arc(352, 152, 44, 0, Math.PI * 2)
    ctx.closePath()
    ctx.clip()
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(308, 108, 88, 88)
    ctx.drawImage(logo, 316, 116, 72, 72)
    ctx.restore()
  } catch {
    ctx.beginPath()
    ctx.arc(352, 152, 44, 0, Math.PI * 2)
    ctx.fillStyle = MINT
    ctx.fill()
    ctx.fillStyle = DEEP
    ctx.textAlign = 'center'
    ctx.font = sans(700, 30)
    ctx.fillText('CYO', 352, 162)
  }
  ctx.strokeStyle = '#C9D6C9'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(416, 118)
  ctx.lineTo(416, 188)
  ctx.stroke()
  ctx.textAlign = 'left'
  ctx.fillStyle = INK
  fitText(ctx, 'CATHOLIC YOUTH ORGANIZATION', 700, 31, 436, 146, 600)
  ctx.fillStyle = MUTED
  fitText(ctx, 'St. John the Baptist Parish · Akwaley, Kasoa', 400, 25, 436, 184, 600)

  // ---- Photo frame: gradient plate offset behind a white rounded frame.
  const grad = ctx.createLinearGradient(150, 430, 560, 980)
  grad.addColorStop(0, '#9FD4B2')
  grad.addColorStop(1, GREEN)
  roundRect(ctx, 158, 456, 400, 530, 70)
  ctx.fillStyle = grad
  ctx.fill()
  roundRect(ctx, 126, 420, 400, 530, 70)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  roundRect(ctx, 146, 440, 360, 490, 56)
  ctx.strokeStyle = '#E2EAE2'
  ctx.lineWidth = 2
  ctx.stroke()

  // Roundel inside the frame (or the member's initial as fallback).
  const fcx = 326
  const fcy = 660
  let roundel: HTMLImageElement | null = null
  try {
    roundel = await loadImage('/cyo-logo.png')
  } catch {
    roundel = null
  }
  if (roundel) {
    ctx.drawImage(roundel, fcx - 105, fcy - 105, 210, 210)
  } else {
    ctx.textAlign = 'center'
    ctx.fillStyle = DEEP
    ctx.font = sans(700, 170)
    ctx.fillText((spec.name.trim()[0] ?? 'C').toUpperCase(), fcx, fcy + 58)
  }

  // Date badge on the frame's bottom-right corner.
  ctx.beginPath()
  ctx.arc(516, 944, 84, 0, Math.PI * 2)
  ctx.fillStyle = MINT
  ctx.fill()
  ctx.textAlign = 'center'
  ctx.fillStyle = DEEP
  ctx.font = sans(700, 29)
  ctx.fillText(monthShort, 516, 932)
  ctx.font = sans(700, 38)
  ctx.fillText(dayOrd, 516, 978)

  // ---- Right column: script Happy over giant BIRTHDAY.
  ctx.textAlign = 'left'
  ctx.save()
  ctx.translate(572, 584)
  ctx.rotate((-4 * Math.PI) / 180)
  ctx.fillStyle = GREEN
  // Script stack first — every platform has at least one handwriting-style face.
  ctx.font = '120px "Segoe Script", "Bradley Hand", "Brush Script MT", "Comic Sans MS", cursive'
  ctx.fillText('Happy', 0, 0)
  ctx.restore()

  ctx.textAlign = 'center'
  const cx = 782
  ctx.fillStyle = INK
  ctx.font = sans(700, 130)
  let bW = ctx.measureText('BIRTHDAY').width
  if (bW > 440) {
    const bs = Math.floor((130 * 440) / bW)
    ctx.font = sans(700, bs)
    bW = ctx.measureText('BIRTHDAY').width
  }
  ctx.fillText('BIRTHDAY', cx, 720)

  // Green gradient name bar.
  const barY = 772
  const barH = 92
  const barGrad = ctx.createLinearGradient(540, 0, 1004, 0)
  barGrad.addColorStop(0, '#DCEBDD')
  barGrad.addColorStop(1, GREEN)
  roundRect(ctx, 540, barY, 464, barH, 12)
  ctx.fillStyle = barGrad
  ctx.fill()
  ctx.fillStyle = INK
  const nameLine = `NAME: ${spec.name.toUpperCase()}`
  ctx.textAlign = 'center'
  fitText(ctx, nameLine, 700, 36, cx, barY + 60, 420)

  // Section caption under the bar.
  if (spec.section) {
    ctx.fillStyle = MUTED
    fitText(ctx, spec.section, 400, 26, cx, barY + 132, 420)
  }

  // Wish.
  ctx.fillStyle = INK
  fitText(ctx, "Here's to another year of amazing", 400, 30, cx, 1024, 440)
  fitText(ctx, 'adventures and cherished memories', 400, 30, cx, 1062, 440)
  fitText(ctx, 'in the CYO family.', 400, 30, cx, 1100, 440)

  // Footer: spaced caps + motto.
  ctx.fillStyle = INK
  const foot = spaced('Wishes from all of us at CYO', '\u2009')
  fitText(ctx, foot, 700, 22, cx, 1186, 640)
  ctx.fillStyle = GREEN
  fitText(ctx, 'For God and Ghana · Thanks Be to God', 700, 24, cx, 1228, 520)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('flyer render failed')
  return blob
}
