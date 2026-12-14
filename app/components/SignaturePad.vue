<script setup lang="ts">
/**
 * E04 story 4.3 — finger-drawn signature pad (DESIGN.md §signature-pad,
 * EXPERIENCE.md §Component Patterns): white card, dashed border, dotted
 * signing line with a "Sign here" caption and a ghost ✕ Clear, ~180px tall.
 * Ink is the --primary-deep token resolved at runtime (no raw hex outside
 * :root). `touch-action: none` + pointer capture: drawing never scrolls the
 * page (Accessibility Floor).
 *
 * The backing store is sized ONCE on mount (× devicePixelRatio); a window
 * resize only rescales the bitmap (never clears a drawn signature) — later
 * strokes map the current rect back onto the mount-time base size.
 *
 * The parent (MemberForm) drives the contract: isEmpty() gates submit,
 * toDataURL('image/png') ships the drawing as a PNG dataURL, flash() re-runs
 * the red-border animation on a blocked submit, clear() empties the pad.
 */
const props = withDefaults(
  defineProps<{
    /** id of the visible "Signature *" label rendered by the parent, so the canvas is programmatically labelled. */
    labelledBy?: string
  }>(),
  { labelledBy: undefined }
)

const canvasRef = ref<HTMLCanvasElement | null>(null)
const hasInk = ref(false)
const flashRed = ref(false)

const emit = defineEmits<{
  /** Fired on every stroke start so the parent can clear a stale pad error. */
  (e: 'stroke'): void
}>()

let ctx: CanvasRenderingContext2D | null = null
let drawing = false
let lastX = 0
let lastY = 0
// Base size in CSS px, captured once on mount (see header comment).
let baseWidth = 0
let baseHeight = 0

function sizeCanvas() {
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  if (rect.width === 0 || rect.height === 0) return
  const dpr = window.devicePixelRatio || 1
  baseWidth = rect.width
  baseHeight = rect.height
  canvas.width = Math.round(rect.width * dpr)
  canvas.height = Math.round(rect.height * dpr)
  ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.lineWidth = 2.5
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const ink = getComputedStyle(canvas).getPropertyValue('--primary-deep').trim()
  ctx.strokeStyle = ink !== '' ? ink : 'black'
  ctx.fillStyle = ctx.strokeStyle
}

onMounted(sizeCanvas)

/** Pointer position → drawing units (mount-time CSS px, scaled if the card resized). */
function toLocal(ev: PointerEvent): { x: number; y: number } {
  const canvas = canvasRef.value!
  const rect = canvas.getBoundingClientRect()
  const sx = baseWidth > 0 && rect.width > 0 ? baseWidth / rect.width : 1
  const sy = baseHeight > 0 && rect.height > 0 ? baseHeight / rect.height : 1
  return { x: (ev.clientX - rect.left) * sx, y: (ev.clientY - rect.top) * sy }
}

function onDown(ev: PointerEvent) {
  if (!ctx || !ev.isPrimary) return
  ev.preventDefault()
  canvasRef.value?.setPointerCapture(ev.pointerId)
  drawing = true
  const p = toLocal(ev)
  lastX = p.x
  lastY = p.y
  // A tap (no move) is still a mark: draw a dot so it is visible and counted.
  ctx.beginPath()
  ctx.arc(p.x, p.y, ctx.lineWidth / 2, 0, Math.PI * 2)
  ctx.fill()
  hasInk.value = true
  emit('stroke')
}

function onMove(ev: PointerEvent) {
  if (!drawing || !ctx || !ev.isPrimary) return
  const p = toLocal(ev)
  ctx.beginPath()
  ctx.moveTo(lastX, lastY)
  ctx.lineTo(p.x, p.y)
  ctx.stroke()
  lastX = p.x
  lastY = p.y
  hasInk.value = true
}

function onUp(ev: PointerEvent) {
  // Only the primary pointer drives the stroke; a second finger landing or
  // lifting must neither retarget nor kill it.
  if (!ev.isPrimary) return
  drawing = false
}

function clear() {
  const canvas = canvasRef.value
  if (!canvas || !ctx) return
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  ctx.restore()
  hasInk.value = false
}

/** Re-run the red-flash animation (works even when called twice in a row). */
function flash() {
  flashRed.value = false
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      flashRed.value = true
    })
  })
}

defineExpose({
  isEmpty: (): boolean => !hasInk.value,
  toDataURL: (type = 'image/png'): string => canvasRef.value?.toDataURL(type) ?? '',
  clear,
  flash
})
</script>

<template>
  <div class="sig-pad" :class="{ 'pad-error': flashRed }" @animationend="flashRed = false">
    <canvas
      id="f-signature"
      ref="canvasRef"
      class="sig-pad-canvas"
      aria-label="Signature pad"
      :aria-labelledby="props.labelledBy"
      @pointerdown="onDown"
      @pointermove="onMove"
      @pointerup="onUp"
      @pointercancel="onUp"
      @lostpointercapture="onUp"
    />
    <div class="sig-hint">
      <!-- only the decoration is hidden; the Clear button stays announced -->
      <span class="sig-caption" aria-hidden="true">Sign here</span>
      <button class="sig-clear" type="button" aria-label="Clear signature" @click="clear">
        ✕ Clear
      </button>
    </div>
  </div>
</template>
