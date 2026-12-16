import { defineStore } from 'pinia'
import { ref } from 'vue'

/**
 * Client-side auth state. The session itself lives in the httpOnly cookie
 * (set by /api/auth/login); this store only mirrors who is signed in.
 */
export const useAuthStore = defineStore('auth', () => {
  const user = ref<{ name: string } | null>(null)
  const checked = ref(false)

  /** Ask the server whether the session cookie is valid (INV-5 gate source). */
  async function fetchMe(): Promise<void> {
    try {
      // useRequestFetch() forwards the incoming request's headers (including
      // the session cookie) to the internal fetch on the server, so the
      // SSR-rendered page sees the same session as the browser. On the client
      // it is the plain $fetch, which sends cookies automatically.
      const res = await useRequestFetch()<{ name: string }>('/api/auth/me')
      user.value = { name: res.name }
    } catch {
      user.value = null
    } finally {
      checked.value = true
    }
  }

  /** E01-REQ-11 / E01-REQ-16 — sign in; one generic error, no user enumeration. */
  async function signIn(name: string, password: string): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await $fetch<{ ok: boolean; name: string }>('/api/auth/login', {
        method: 'POST',
        body: { name, password }
      })
      user.value = { name: res.name }
      checked.value = true
      return { ok: true }
    } catch {
      return { ok: false, error: 'Invalid email or password.' }
    }
  }

  async function signOut(): Promise<void> {
    try {
      await $fetch('/api/auth/logout', { method: 'POST' })
    } catch {
      // The cookie is cleared server-side either way; local state resets below.
    }
    user.value = null
    checked.value = false
  }

  return { user, checked, fetchMe, signIn, signOut }
})
