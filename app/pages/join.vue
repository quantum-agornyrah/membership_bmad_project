<script setup lang="ts">
/**
 * E03-REQ-01/02/03, AD-5 — the public registration form: the app's only page
 * outside the secretary sign-in (allowlist in app/plugins/auth.ts). It renders
 * the same MemberForm with the section radios hidden (the secretary assigns
 * the section at approve) and — since E04 story 4.3 — with the whole H
 * declaration hidden too (E04-REQ-11: the public page carries no signature or
 * declaration field); posts to /api/join — no session, no auth-store data,
 * nothing read back. On 201 the form is replaced by the
 * receipt; v1 promises nothing beyond "a secretary will review it".
 */
import { ref } from 'vue'

const formRef = ref<{ setServerErrors(f: Record<string, string>): void; releaseBusy(): void } | null>(null)
const error = ref('')
const submitted = ref(false)

// AD-8 honeypot: this input is visually hidden on the page (see template);
// a real applicant never fills it, a bot usually does — the route then
// answers 201 and stores nothing.
const honeypot = ref('')

async function onSubmit(payload: Record<string, unknown>) {
  error.value = ''
  try {
    await $fetch('/api/join', {
      method: 'POST',
      body: { ...payload, website: honeypot.value }
    })
    submitted.value = true
    window.scrollTo({ top: 0, behavior: 'smooth' })
  } catch (e: unknown) {
    formRef.value?.releaseBusy()
    const err = e as { statusCode?: number; data?: { errors?: Record<string, string> } }
    if (err?.data?.errors && Object.keys(err.data.errors).length > 0) {
      formRef.value?.setServerErrors(err.data.errors)
      error.value = 'The form has errors — please fix them and submit again.'
    } else if (err?.statusCode === 429) {
      error.value = 'We are receiving very many registrations right now — please try again later.'
    } else {
      error.value = 'Could not send your registration. Please try again.'
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }
}
</script>

<template>
  <div>
    <!-- INV-1 — public page: brand chrome only, no nav/chip/user area. -->
    <AppHeader brand-only />

    <main class="container">
      <!-- Stitch refresh: mock title + explainer above the shared form. -->
      <h1 class="page-title">Join CYO</h1>
      <p class="form-note" style="margin: 0 0 14px">
        Your submission is reviewed by the parish secretary — no account needed.
      </p>

      <!-- Receipt — the submission is in, a secretary decides next. -->
      <template v-if="submitted">
        <div class="login-card">
          <h2>Registration received</h2>
          <p>
            Thank you! Your registration has been received. <strong>A secretary will review it</strong>
            and your child's membership number will be assigned after approval.
          </p>
        </div>
      </template>

      <template v-else>
        <p v-if="error" class="form-error" role="alert">{{ error }}</p>

        <!-- Honeypot (AD-8): rendered, but never visible or tabbable. -->
        <div
          aria-hidden="true"
          style="position: absolute; left: -9999px; top: -9999px; width: 1px; height: 1px; overflow: hidden"
        >
          <label for="f-website">Website</label>
          <input id="f-website" v-model="honeypot" type="text" name="website" autocomplete="off" tabindex="-1" />
        </div>

        <MemberForm
          ref="formRef"
          hide-section
          hide-declaration
          cancel-to="/join"
          submit-label="Submit for review"
          @submit="onSubmit"
        />
      </template>
    </main>

    <footer class="login-footer">
      For God and Ghana · Thanks Be to God
    </footer>
  </div>
</template>
