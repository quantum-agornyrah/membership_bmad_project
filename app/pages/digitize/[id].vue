<script setup lang="ts">
/**
 * E02-REQ-02..05 / E02-REQ-07 — review screen: the scan beside the A–H
 * MemberForm, and the Confirm button that creates the numbered member through
 * the shared registry path. Nothing is confirmed until this POST lands (INV-2).
 *
 * Story 2.4 — when EXTRACTION_ENABLED is on, opening an UNCONFIRMED review
 * fires one POST to the extract route whose stored proposals pre-fill the
 * form (E02-REQ-02); unreadable fields stay blank (E02-REQ-03). The extract
 * runs in the browser and the form stays unmounted until it lands, because
 * MemberForm seeds its `initial` once at setup (same seeding pattern as
 * submissions/[id].vue). The SSR markup depends only on the flag (a
 * deterministic env read, identical on server and client), never on the
 * extract result or the network — with the switch off this page is exactly as
 * it was, awaits included. The secretary still reviews and confirms everything
 * (INV-2).
 */
interface DigitizationMeta {
  id: number
  scan_mime: string
  member_id: number | null
  confirmed: boolean
  confirmed_at: string | null
  extractionEnabled: boolean
}

const route = useRoute()
const { data: dig, error } = await useFetch<DigitizationMeta>(`/api/digitizations/${route.params.id}`)

const formRef = ref<{ setServerErrors(f: Record<string, string>): void; releaseBusy(): void } | null>(null)
const error_ = ref('')

async function onSubmit(payload: Record<string, unknown>) {
  error_.value = ''
  if (!dig.value) return
  try {
    const res = await $fetch<{ ok: boolean; memberId: number; displayNumber: string }>(
      `/api/digitizations/${dig.value.id}/confirm`,
      { method: 'POST', body: payload }
    )
    // E02-REQ-05 — the numbered member is the landing spot.
    await navigateTo(`/members/${res.memberId}`)
  } catch (e: unknown) {
    formRef.value?.releaseBusy()
    const err = e as { data?: { errors?: Record<string, string> } }
    if (err?.data?.errors && Object.keys(err.data.errors).length > 0) {
      formRef.value?.setServerErrors(err.data.errors)
      error_.value = 'The form has errors — nothing was confirmed.'
    } else {
      error_.value = 'Could not confirm the digitization. Please try again.'
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }
}

// ---- Story 2.4 — AI pre-fill -------------------------------------------------

type ExtractNote = '' | 'reading' | 'failed' | 'setup' | 'capped'

/** Null = nothing was proposed → the form stays as blank as it ever was. */
const proposals = ref<Record<string, string | string[]> | null>(null)
const extractNote = ref<ExtractNote>('')
/** Form mounts only once the extract settled — the one-time `initial` seed. */
const busyGate = ref(false)

const wantsExtract = computed(
  () => !!dig.value && !dig.value.confirmed && dig.value.extractionEnabled === true
)

async function runExtract() {
  if (!dig.value) return
  // Gate first: a re-read (Try again) unmounts the form so the remount
  // re-seeds `initial` with the fresh proposals — MemberForm seeds once at
  // setup, so an already-mounted blank form would never pick them up.
  busyGate.value = true
  extractNote.value = 'reading'
  try {
    const res = await $fetch<{ proposals: Record<string, string | string[]> }>(
      `/api/digitizations/${dig.value.id}/extract`,
      { method: 'POST' }
    )
    proposals.value =
      res.proposals && Object.keys(res.proposals).length > 0 ? res.proposals : null
    extractNote.value = ''
  } catch (e: unknown) {
    const status = (e as { statusCode?: number })?.statusCode
    proposals.value = null
    extractNote.value = status === 503 ? 'setup' : status === 429 ? 'capped' : 'failed'
  }
  busyGate.value = false
}

// The decision must compute identically on server and client so hydration
// matches; only the client ever calls. The route is idempotent (stored
// proposals), so even a re-opened tab never reads the photo twice.
if (wantsExtract.value) {
  busyGate.value = true
  extractNote.value = 'reading'
  if (import.meta.client) void runExtract()
}
</script>

<template>
  <div>
    <AppHeader />

    <main class="container">
      <p v-if="!dig" class="empty">
        {{ error && error.statusCode !== 404 ? 'Could not load this digitization.' : 'Digitization not found.' }}
      </p>

      <template v-else>
        <p class="back-line">
          <NuxtLink class="back-link" to="/digitize">‹ Back to Digitize</NuxtLink>
        </p>
        <div class="list-head">
          <div class="detail-head">
            <h1 class="page-title">Review digitized form</h1>
            <span class="num-pill">#{{ dig.id }}</span>
            <span class="badge" :class="dig.confirmed ? 'badge-active' : 'badge-pending'">
              {{ dig.confirmed ? 'Confirmed' : 'Awaiting review' }}
            </span>
          </div>
        </div>

        <!-- Already confirmed: read-only pointer to the member it produced. -->
        <template v-if="dig.confirmed">
          <p class="banner banner-success">
            This digitization is already confirmed.
          </p>
          <NuxtLink v-if="dig.member_id" class="btn btn-primary" :to="`/members/${dig.member_id}`">
            Open member
          </NuxtLink>
        </template>

        <template v-else>
          <p v-if="error_" class="form-error" role="alert">{{ error_ }}</p>

          <!-- Stitch refresh: the mock's two-pane review — sticky scan left,
               the A–H form right; stacks below the desktop width. -->
          <div class="digit-split">
            <!-- E02-REQ-07 — the scan, served by the authenticated scan route. -->
            <section class="card scan-card">
              <h3 class="section-title">Photographed paper form</h3>
              <img
                class="scan-preview"
                :src="`/api/digitizations/${dig.id}/scan`"
                alt="Photographed paper registration form"
              />
            </section>

            <div>
              <!-- Story 2.4 — AI reader strip, above the form. Manual entry is
                   never blocked: every state except 'reading' shows the form. -->
              <div v-if="extractNote === 'reading'" class="banner ai-strip-reading" role="status">
                <span>The AI reader is reading the photo…</span>
                <span class="skel" aria-hidden="true"></span>
              </div>
              <p v-else-if="proposals" class="banner banner-success" role="status">
                ✦ The AI reader filled in what it could — please check each field before confirming.
              </p>
              <p v-else-if="extractNote === 'setup'" class="banner banner-error" role="status">
                AI reader is not set up — please type the fields.
              </p>
              <p v-else-if="extractNote === 'capped'" class="banner banner-error" role="status">
                Today's AI reading limit is reached — type the fields.
              </p>
              <div v-else-if="extractNote === 'failed'" class="banner banner-error" role="status">
                <span>AI could not read this photo — type the fields.</span>
                <button class="btn btn-plain" type="button" @click="runExtract">Try again</button>
              </div>

              <!-- E02-REQ-03 / E02-REQ-04 — every field editable, the same
                   MemberForm the "New member" page uses; story 2.4 seeds it with
                   the proposals once the reader settles (blank without them). -->
              <MemberForm
                v-if="!busyGate"
                ref="formRef"
                :initial="proposals"
                submit-label="Confirm digitization"
                @submit="onSubmit"
              />
            </div>
          </div>
        </template>
      </template>
    </main>
  </div>
</template>
