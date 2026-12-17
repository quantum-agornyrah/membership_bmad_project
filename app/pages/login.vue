<script setup lang="ts">
/**
 * E04 story 4.1 (REQ-03/05) — the centered-card login per DESIGN.md: white
 * card over a quiet watermarked page (the roundel at 12%, decorative), the
 * roundel on a 64px white chip, a password eye that keeps the caret, the
 * parish line, the error above the button, and the motto as a card caption.
 * No green header bar. Sign-in takes the secretary's name.
 */
import { nextTick, ref } from 'vue'

const auth = useAuthStore()
const name = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)
const showPassword = ref(false)
const passwordInput = ref<HTMLInputElement | null>(null)

// Already signed in? Straight to the list.
if (!auth.checked) {
  await auth.fetchMe()
}
if (auth.user) {
  await navigateTo('/')
}

/**
 * E04-REQ-05 — toggle the password field's type. The same input element is
 * kept (only its `type` attribute changes), so the browser holds the caret;
 * when flipping back to password we restore the selection explicitly and
 * refocus if the field had focus. The aria-label flips with the state.
 */
async function togglePassword(ev?: MouseEvent) {
  // currentTarget is only readable synchronously during dispatch — capture it
  // before any await.
  const btn = ev ? (ev.currentTarget as HTMLElement | null) : null
  const el = passwordInput.value
  const hadFocus = !!el && el === document.activeElement
  // The caret can only be read while the field is a text input (a password
  // field's selection API throws), so capture it before hiding.
  const start = showPassword.value && el ? el.selectionStart : null
  const end = showPassword.value && el ? el.selectionEnd : null
  showPassword.value = !showPassword.value
  await nextTick()
  const input = passwordInput.value
  if (input && hadFocus) {
    input.focus()
    try {
      if (start !== null && end !== null) input.setSelectionRange(start, end)
    } catch {
      // The field is a password again — the browser keeps the caret anyway.
    }
  }
  // Owner fix (Dec 2026): a POINTER click (detail > 0) leaves the focus ring
  // stuck on the eye button — drop that focus artifact. Keyboard activation
  // (detail === 0) keeps focus, so Tab navigation stays visible.
  if (ev && ev.detail > 0 && btn && btn === document.activeElement) {
    btn.blur()
  }
}

async function submit() {
  if (busy.value) return
  error.value = ''
  busy.value = true
  const res = await auth.signIn(name.value.trim(), password.value)
  busy.value = false
  if (res.ok) {
    await navigateTo('/')
  } else {
    error.value = res.error ?? 'Invalid name or password.'
  }
}
</script>

<template>
  <div class="login-wrap">
    <!-- Decorative roundel watermark (logo rule: on the quiet page bg, 12%). -->
    <img class="login-watermark" src="/cyo-logo.png" alt="" aria-hidden="true" />

    <main class="login-main">
      <div class="login-card">
        <div class="login-head">
          <span class="logo-chip"><img src="/cyo-logo.png" alt="CYO" width="38" height="38" /></span>
          <h1 class="login-title">CYO Membership</h1>
          <p class="login-parish">Secretary sign-in</p>
        </div>

        <form @submit.prevent="submit">
          <div class="field">
            <label for="login-name">Name</label>
            <input
              id="login-name"
              v-model="name"
              type="text"
              placeholder="e.g. Secretary Name"
              autocomplete="username"
              autofocus
              required
            />
          </div>
          <div class="field">
            <label for="login-password">Password</label>
            <div class="pw-field">
              <input
                id="login-password"
                ref="passwordInput"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                placeholder="Enter your password"
                autocomplete="current-password"
                required
              />
              <button
                class="eye-button"
                type="button"
                :aria-label="showPassword ? 'Hide password' : 'Show password'"
                @mousedown.prevent
                @click="togglePassword"
              >
                <!-- lucide eye / eye-off -->
                <svg
                  v-if="!showPassword"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  aria-hidden="true"
                >
                  <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" />
                  <circle cx="12" cy="12" r="2.6" />
                </svg>
                <svg
                  v-else
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  aria-hidden="true"
                >
                  <path d="M4 4l16 16" />
                  <path d="M9.6 6a9.7 9.7 0 0 1 2.4-.3c6.4 0 10 6.3 10 6.3a17 17 0 0 1-2.7 3.5" />
                  <path d="M6.3 8.2A16.6 16.6 0 0 0 2 12s3.6 6.5 10 6.5c1 0 2-.2 2.8-.4" />
                </svg>
              </button>
            </div>
          </div>
          <p v-if="error" class="form-error" role="alert">{{ error }}</p>
          <button class="btn btn-primary login-submit" type="submit" :disabled="busy">
            {{ busy ? 'Signing in…' : 'Sign in' }}
          </button>
        </form>

        <p class="login-motto">For God and Ghana · Thanks Be to God</p>
      </div>
    </main>
  </div>
</template>
