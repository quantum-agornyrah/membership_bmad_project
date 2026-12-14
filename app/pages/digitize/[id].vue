<script setup lang="ts">
/**
 * E02-REQ-03 / E02-REQ-04 — review screen: the scan beside a blank A–H
 * MemberForm (no extraction exists yet), and the Confirm button that creates
 * the numbered member through the shared registry path. Nothing is confirmed
 * until this POST lands (INV-2).
 */
interface DigitizationMeta {
  id: number
  scan_mime: string
  member_id: number | null
  confirmed: boolean
  confirmed_at: string | null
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
</script>

<template>
  <div>
    <AppHeader />

    <main class="container">
      <p v-if="!dig" class="empty">
        {{ error && error.statusCode !== 404 ? 'Could not load this digitization.' : 'Digitization not found.' }}
      </p>

      <template v-else>
        <div class="list-head">
          <div class="detail-head">
            <h1 class="page-title">Review digitized form</h1>
            <span class="detail-number">Upload #{{ dig.id }}</span>
          </div>
          <NuxtLink class="btn" to="/digitize">Back to digitize</NuxtLink>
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

          <!-- E02-REQ-07 — the scan, served by the authenticated scan route. -->
          <section class="card">
            <h3 class="section-title">Original photo</h3>
            <img class="scan-preview" :src="`/api/digitizations/${dig.id}/scan`" alt="Photographed paper registration form" />
          </section>

          <!-- E02-REQ-03 / E02-REQ-04 — every field blank and editable,
               the same MemberForm the "New member" page uses. -->
          <MemberForm ref="formRef" submit-label="Confirm digitization" @submit="onSubmit" />
        </template>
      </template>
    </main>
  </div>
</template>
