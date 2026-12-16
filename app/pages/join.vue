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

// "Register another person": fresh form (the component remounts empty).
function registerAgain() {
  submitted.value = false
  honeypot.value = ''
  error.value = ''
  window.scrollTo({ top: 0, behavior: 'smooth' })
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

      <!-- Receipt — the submission is in, a secretary decides next. Centered
           card with a success badge (Dec 2026): wording covers members
           registering themselves, not only parents registering a child. -->
      <template v-if="submitted">
        <div class="receipt">
          <div class="receipt-badge" aria-hidden="true">
            <svg
              width="28"
              height="28"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.5"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <h2>Registration received</h2>
          <p class="receipt-copy">
            Thank you! Your registration has been received. <strong>A secretary will review it</strong> and a
            membership number will be assigned after approval.
          </p>
          <div class="receipt-actions">
            <button class="btn btn-primary" type="button" @click="registerAgain">Register another person</button>
          </div>
          <p class="receipt-note">
            Members can register themselves too — every registration gets the same review.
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

<style scoped>
/* Success receipt — centered card on the page axis, soft-green check badge,
   quiet note under the actions. Sits on the same skin as the login card. */
.receipt {
  width: 100%;
  max-width: 520px;
  margin: 40px auto 0;
  padding: 34px 30px 26px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
  text-align: center;
}

.receipt-badge {
  width: 58px;
  height: 58px;
  margin: 0 auto 16px;
  border-radius: 999px;
  background: var(--primary-soft);
  color: var(--primary);
  display: grid;
  place-items: center;
}

.receipt h2 {
  margin: 0 0 8px;
  font-size: 20px;
  color: var(--primary-deep);
}

.receipt-copy {
  margin: 0 auto;
  max-width: 42ch;
  font-size: 14px;
  line-height: 1.6;
  color: var(--foreground);
}

.receipt-actions {
  margin-top: 22px;
  display: flex;
  justify-content: center;
  gap: 10px;
}

.receipt-note {
  margin: 16px 0 0;
  padding-top: 14px;
  border-top: 1px solid var(--border);
  font-size: 12.5px;
  color: var(--muted-foreground);
}
</style>
