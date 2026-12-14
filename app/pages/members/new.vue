<script setup lang="ts">
import { ref } from 'vue'

const formRef = ref<{ setServerErrors(f: Record<string, string>): void; releaseBusy(): void } | null>(null)
const error = ref('')

async function onSubmit(payload: Record<string, unknown>) {
  error.value = ''
  try {
    const res = await $fetch<{ ok: boolean; id: number; displayNumber: string }>('/api/members', {
      method: 'POST',
      body: payload
    })
    // E01-REQ-02: save lands the secretary on the numbered detail page.
    await navigateTo(`/members/${res.id}`)
  } catch (e: unknown) {
    formRef.value?.releaseBusy()
    const err = e as { data?: { errors?: Record<string, string> } }
    if (err?.data?.errors && Object.keys(err.data.errors).length > 0) {
      formRef.value?.setServerErrors(err.data.errors)
      error.value = 'The form has errors — nothing was saved.'
    } else {
      error.value = 'Could not save the member. Please try again.'
      // the banner is at the top of a long page — bring it to the secretary
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }
}
</script>

<template>
  <div>
    <AppHeader />

    <main class="container">
      <div class="list-head">
        <h1 class="page-title">New member</h1>
      </div>

      <p v-if="error" class="form-error" role="alert">{{ error }}</p>

      <MemberForm ref="formRef" @submit="onSubmit" />
    </main>
  </div>
</template>
