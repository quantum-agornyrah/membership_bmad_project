import type { ComputedRef } from 'vue'

/**
 * Birthdays (owner ask, Dec 2026) — how many members celebrate today, for
 * the gold dot on the Birthdays nav item. Same shape and discipline as
 * usePendingCount: one lazy keyed fetch app-wide, and INV-1 — the brand-only
 * header on the public /join passes `enabled: false` and makes no request.
 */
interface BirthdaysPayload {
  today: unknown[]
}

export function useBirthdaysToday(options: { enabled?: boolean } = {}): ComputedRef<number> {
  const enabled = options.enabled ?? true
  if (!enabled) return computed(() => 0)

  const { data } = useFetch<BirthdaysPayload>('/api/birthdays', {
    key: 'birthdays-today',
    lazy: true,
    pick: ['today']
  })

  return computed(() => data.value?.today?.length ?? 0)
}
