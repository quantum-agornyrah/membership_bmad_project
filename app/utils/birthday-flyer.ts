/**
 * Birthday flyer (owner ask, Dec 2026) — draws a 1080×1350 WhatsApp-ready
 * PNG on a canvas: deep-green field with confetti dots, a white card with
 * the CYO roundel, the greeting, the member's name and the wish line, and
 * the motto strip at the foot. Runs in the browser only (event handlers);
 * PT Sans is self-hosted, so the flyer carries the same type as the site.
 */
export interface FlyerSpec {
  name: string
  /** e.g. "turns 14 · Young Apostles (12–17)" — the wish line under the name. */
  line: string
  /** e.g. "today, 16 December" — when the birthday falls. */
  when: string
}

const GREEN = '#006830'
const DEEP = '#0C3B21'
const GOLD = '#f0b429'
const MUTED = '#5c6b5d'

const W = 1080
const H = 1350

async function ensureFonts(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load('700 92px "PT Sans"'),
      document.fonts.load('400 34px "PT Sans"'),
      document.fonts.load('700 44px "PT Sans"')
    ])
  } catch {
    /* fall back to the generic stack below */
  }
}

const sans = (weight: number, size: number): string =>
  `${weight} ${size}px "PT Sans", "Trebuchet MS", sans-serif`

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    const trial = cur ? `${cur} ${w}` : w
    if (ctx.measureText(trial).width > maxWidth && cur) {
      lines.push(cur)
      cur = w
    } else {
      cur = trial
    }
  }
  if (cur) lines.push(cur)
  return lines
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

export async function makeBirthdayFlyer(spec: FlyerSpec): Promise<Blob> {
  await ensureFonts()

  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')
  const cx = W / 2

  // Deep-green field + quiet confetti dots.
  ctx.fillStyle = DEEP
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = GOLD
  const dots: [number, number, number, number][] = [
    [90, 120, 10, 0.9],
    [990, 90, 7, 0.7],
    [60, 1240, 8, 0.8],
    [1015, 1210, 11, 0.9],
    [150, 690, 6, 0.5],
    [940, 720, 6, 0.5]
  ]
  for (const [x, y, r, a] of dots) {
    ctx.globalAlpha = a
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.globalAlpha = 1

  // White card.
  const cardX = 56
  const cardY = 56
  const cardW = W - cardX * 2
  const cardH = H - cardY * 2
  roundRect(ctx, cardX, cardY, cardW, cardH, 44)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()

  ctx.textAlign = 'center'

  // Roundel on its white chip, brand line under it.
  try {
    const logo = await loadImage('/cyo-logo.png')
    ctx.drawImage(logo, cx - 70, 120, 140, 140)
  } catch {
    /* flyer still works without the roundel */
  }

  ctx.fillStyle = GREEN
  ctx.font = sans(700, 40)
  ctx.fillText('Catholic Youth Organization', cx, 330)
  ctx.fillStyle = MUTED
  ctx.font = sans(400, 30)
  ctx.fillText('St. John the Baptist Parish · Akwaley, Kasoa', cx, 378)

  // Gold hairline divider.
  ctx.strokeStyle = GOLD
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(cx - 110, 428)
  ctx.lineTo(cx + 110, 428)
  ctx.stroke()

  // Greeting.
  ctx.fillStyle = GREEN
  ctx.font = sans(700, 96)
  ctx.fillText('Happy Birthday!', cx, 570)

  // Name — wraps, growing downward.
  ctx.fillStyle = DEEP
  ctx.font = sans(700, 74)
  const nameLines = wrapLines(ctx, spec.name, cardW - 160)
  let y = 690
  for (const ln of nameLines) {
    ctx.fillText(ln, cx, y)
    y += 88
  }

  // Wish line + date.
  ctx.fillStyle = MUTED
  ctx.font = sans(400, 38)
  ctx.fillText(spec.line, cx, y + 20)
  ctx.fillStyle = GREEN
  ctx.font = sans(700, 34)
  ctx.fillText(`🎂 ${spec.when}`, cx, y + 78)

  // Motto strip pinned to the card foot.
  ctx.fillStyle = GOLD
  ctx.font = sans(700, 30)
  ctx.fillText('For God and Ghana · Thanks Be to God', cx, cardY + cardH - 92)

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  if (!blob) throw new Error('flyer render failed')
  return blob
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error(`image load failed: ${src}`))
    img.src = src
  })
}
