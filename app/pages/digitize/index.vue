<script setup lang="ts">
/**
 * E02-REQ-01 / E02-REQ-08 — digitize screen: photograph a paper form, the
 * browser downscales it (Vercel caps request bodies at ~4.5 MB) and uploads
 * it as a pending digitization, then opens the review screen. Below, the
 * pending queue and the confirmed count (which grows by one per confirm).
 */
interface DigitizeStats {
  pending: Array<{ id: number; created_at: string }>
  confirmedCount: number
  correctionsSummary: { proposed: number; changed: number }
}

const { data: stats, refresh } = await useFetch<DigitizeStats>('/api/digitizations')

// E02-REQ-09 — the AI correction rate over every confirmed digitization the
// reader touched; the epic's 30% fallback rule is judged on this line.
const correctionLine = computed(() => {
  const s = stats.value?.correctionsSummary
  if (!s || s.proposed <= 0) return ''
  const pct = Math.round((s.changed / s.proposed) * 100)
  return `AI suggestions corrected ${s.changed} of ${s.proposed} fields (${pct}%)`
})

const cameraInput = ref<HTMLInputElement | null>(null)
const galleryInput = ref<HTMLInputElement | null>(null)
const busy = ref(false)
const error = ref('')
const discardBusy = ref<number | null>(null)

const ACCEPTED_MIMES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_SIDE = 2000
const JPEG_QUALITY = 0.8
const MAX_SCAN_BYTES = 4 * 1024 * 1024

/** Open the camera directly (`capture`) — accepted only as `image/*` so mobile
 * browsers do not hide the camera the way a MIME list does. */
function takePhoto() {
  cameraInput.value?.click()
}

/** Open the gallery / file picker. */
function chooseFromGallery() {
  galleryInput.value?.click()
}

async function onFilePicked(ev: Event) {
  const input = ev.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = '' // allow re-picking the same file after a failure
  await upload(file)
}

/** Decode → resize to ≤ MAX_SIDE per side → re-encode JPEG q≈0.8. */
async function downscaleToJpeg(file: File): Promise<Blob> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const fr = new FileReader()
    fr.onload = () => resolve(fr.result as string)
    fr.onerror = () => reject(new Error('read failed'))
    fr.readAsDataURL(file)
  })
  const img = new Image()
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve()
    img.onerror = () => reject(new Error('decode failed'))
    img.src = dataUrl
  })
  let w = img.naturalWidth
  let h = img.naturalHeight
  const longest = Math.max(w, h)
  if (longest > MAX_SIDE) {
    const s = MAX_SIDE / longest
    w = Math.max(1, Math.round(w * s))
    h = Math.max(1, Math.round(h * s))
  }
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')
  ctx.drawImage(img, 0, 0, w, h)
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode failed'))), 'image/jpeg', JPEG_QUALITY)
  })
}

async function upload(file?: File) {
  if (!file || busy.value) return
  error.value = ''
  if (!ACCEPTED_MIMES.includes(file.type)) {
    error.value = 'The photo must be a JPEG, PNG or WebP image.'
    return
  }
  busy.value = true
  try {
    const blob = await downscaleToJpeg(file)
    if (blob.size > MAX_SCAN_BYTES) {
      error.value = 'The photo is still too large after resizing. Take it again from further away.'
      busy.value = false
      return
    }
    const fd = new FormData()
    fd.append('scan', blob, 'form-photo.jpg')
    const res = await $fetch<{ ok: boolean; id: number }>('/api/digitizations', {
      method: 'POST',
      body: fd
    })
    // E02-REQ-03 — straight to the review screen for this scan.
    await navigateTo(`/digitize/${res.id}`)
  } catch (e: unknown) {
    busy.value = false
    const err = e as { data?: { errors?: Record<string, string> } }
    const first = err?.data?.errors ? Object.values(err.data.errors)[0] : undefined
    error.value = first ?? 'Upload failed. Please try again.'
  }
}

const fmtDateTime = (v: string): string => `${String(v).slice(0, 10)} ${String(v).slice(11, 16)}`

/**
 * E02-REQ-11 — discard a photo uploaded by mistake: the pending row and its
 * scan are deleted for good (with a confirm step, like the member delete).
 * Confirmed digitizations are protected by INV-4 — the server refuses those.
 */
async function discard(d: DigitizeStats['pending'][number]) {
  if (discardBusy.value !== null) return
  if (!window.confirm(`Discard Upload #${d.id}? The photo is deleted for good.`)) {
    return
  }
  discardBusy.value = d.id
  error.value = ''
  try {
    await $fetch(`/api/digitizations/${d.id}`, { method: 'DELETE' })
  } catch {
    error.value = 'Could not discard the upload. Please try again.'
    discardBusy.value = null
    return
  }
  // The row is gone for good at this point — a failed list refresh must not
  // claim the discard itself failed; the row just lingers until the next load.
  await refresh().catch(() => {})
  discardBusy.value = null
}
</script>

<template>
  <div>
    <AppHeader />

    <main class="container">
      <div class="list-head">
        <div class="list-title">
          <h1 class="page-title">Digitize paper forms</h1>
          <!-- Frozen verify string: "<n> digitized" must keep its exact text. -->
          <span v-if="stats" class="list-count">{{ stats.confirmedCount }} digitized</span>
        </div>
      </div>

      <!-- E02-REQ-09 — the 30% fallback measure, muted under the header. -->
      <p v-if="correctionLine" class="reg-note" style="margin: 0 2px 14px">{{ correctionLine }}</p>

      <p v-if="error" class="form-error" role="alert">{{ error }}</p>

      <!-- E02-REQ-01 — upload a photographed form -->
      <section class="card">
        <h3 class="section-title">Upload a photographed form</h3>
        <p class="form-note">
          Take a photo of the paper form (or pick an existing picture). The photo is resized in your
          browser and kept private to signed-in secretaries. Nothing is added to the member list until
          you review it and press <strong>Confirm digitization</strong>.
        </p>
        <div class="form-actions" style="margin-top: 0">
          <button class="btn btn-primary" type="button" :disabled="busy" @click="takePhoto">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M3 8a2 2 0 0 1 2-2h2l1.5-2h7L17 6h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />
              <circle cx="12" cy="13" r="3.5" />
            </svg>
            {{ busy ? 'Uploading…' : 'Take photo' }}
          </button>
          <button class="btn btn-plain" type="button" :disabled="busy" @click="chooseFromGallery">
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <circle cx="9" cy="10" r="1.6" />
              <path d="m5 17 4.5-4.5 3 3L16 12l3 3.5" />
            </svg>
            Choose from gallery
          </button>
        </div>
        <input
          ref="cameraInput"
          type="file"
          accept="image/*"
          capture="environment"
          style="display: none"
          @change="onFilePicked"
        />
        <input
          ref="galleryInput"
          type="file"
          accept="image/*"
          style="display: none"
          @change="onFilePicked"
        />
      </section>

      <!-- Pending queue — these exist only here, never in the member list. -->
      <section class="card">
        <h3 class="section-title">Waiting for review</h3>
        <p v-if="!stats || stats.pending.length === 0" class="form-note" style="margin: 0">
          No uploads waiting. Digitized forms appear here until you review and confirm them.
        </p>
        <ul v-else class="queue-list" style="margin-bottom: 0">
          <li v-for="d in stats.pending" :key="d.id" class="pending-row">
            <NuxtLink :to="`/digitize/${d.id}`" class="queue-row card queue-pending">
              <span class="queue-line">
                <span class="num-pill">Upload #{{ d.id }}</span>
                <span class="queue-name">Photo uploaded — fill the form</span>
              </span>
              <span class="queue-side">
                <span class="queue-date">{{ fmtDateTime(d.created_at) }}</span>
                <span class="badge badge-pending">Pending</span>
              </span>
            </NuxtLink>
            <button
              class="btn btn-danger queue-discard"
              type="button"
              :disabled="discardBusy !== null"
              @click="discard(d)"
            >
              {{ discardBusy === d.id ? 'Discarding…' : 'Discard' }}
            </button>
          </li>
        </ul>
      </section>
    </main>
  </div>
</template>
