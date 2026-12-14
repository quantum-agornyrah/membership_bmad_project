import { computed, type ComputedRef } from 'vue'

/** The one number the header chip may know (INV-5 — a count, never data). */
interface PendingCountPayload {
  pendingCount: number
}

/**
 * E04 story 4.1 — the header's gold pending-submissions chip.
 *
 * Rides the existing secretaries-only GET /api/submissions and picks the
 * uncapped `pendingCount` integer only (INV-5 — no names or fields cross the
 * gate). The call is keyed, so every consumer (AppHeader on each page, the
 * submission review screen refreshing after a decision) shares one cached
 * fetch app-wide. INV-1: callers outside the signed-in area — the brand-only
 * header on the public /join — pass `enabled: false` and get a constant 0
 * with no request at all. Callers on app pages are already behind the
 * auth-plugin gate (app/plugins/auth.ts), so anything that does fetch is a
 * secretary.
 */
export function usePendingCount(options: { enabled?: boolean } = {}): {
  pendingCount: ComputedRef<number>
  refresh: () => Promise<unknown>
} {
  const enabled = options.enabled ?? true
  if (!enabled) {
    return { pendingCount: computed(() => 0), refresh: async () => {} }
  }

  const { data, refresh } = useFetch<PendingCountPayload>('/api/submissions', {
    key: 'pending-count',
    lazy: true,
    // The header consumes only this field; keep it out of the page payload.
    pick: ['pendingCount']
  })

  const pendingCount = computed(() => data.value?.pendingCount ?? 0)
  return { pendingCount, refresh }
}
