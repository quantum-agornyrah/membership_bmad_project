<script setup lang="ts">
/**
 * E04 story 4.1 — the single persistent chrome (DESIGN.md/EXPERIENCE.md):
 * roundel chip + wordmark left, nav with the gold active underline, the gold
 * pending-count chip on Submissions, and the signed-in secretary + Sign out
 * at right. `brandOnly` (public /join) keeps brand chrome only: no nav, no
 * chip, no user area — and no submission data fetched (INV-1).
 */
import { watch } from 'vue'

const props = withDefaults(defineProps<{ brandOnly?: boolean }>(), { brandOnly: false })

const auth = useAuthStore()
const route = useRoute()

interface NavItem {
  label: string
  to: string
  /** Which route paths light this item up (Members also covers /members/*). */
  has: (path: string) => boolean
  /** Show the gold pending-count chip on this item. */
  badge?: boolean
  /** Show a gold dot when birthday wishes are due today. */
  dot?: boolean
}

const NAV: NavItem[] = [
  { label: 'Members', to: '/', has: (p) => p === '/' || p.startsWith('/members') },
  { label: 'Digitize', to: '/digitize', has: (p) => p.startsWith('/digitize') },
  { label: 'Submissions', to: '/submissions', has: (p) => p.startsWith('/submissions'), badge: true },
  { label: 'Birthdays', to: '/birthdays', has: (p) => p.startsWith('/birthdays'), dot: true }
]

const { pendingCount, refresh } = usePendingCount({ enabled: !props.brandOnly })
const birthdaysToday = useBirthdaysToday({ enabled: !props.brandOnly })

if (!props.brandOnly) {
  // The component remounts per page, but the keyed useFetch cache is
  // app-wide: refresh on route change so the chip stays fresh.
  watch(
    () => route.path,
    () => {
      if (auth.user) void refresh()
    }
  )
}

async function signOut() {
  await auth.signOut()
  await navigateTo('/login')
}
</script>

<template>
  <header class="app-header">
    <div class="header-inner">
      <NuxtLink class="brand" :to="brandOnly ? '/join' : '/'">
        <span class="logo-chip"><img src="/cyo-logo.png" alt="CYO" width="32" height="32" /></span>
        <span class="wordmark">CYO Membership</span>
      </NuxtLink>

      <nav v-if="!brandOnly" class="app-nav" aria-label="Main">
        <NuxtLink
          v-for="item in NAV"
          :key="item.to"
          :to="item.to"
          :class="{ active: item.has(route.path) }"
          >{{ item.label
          }}<span
            v-if="item.badge && pendingCount > 0"
            class="count-chip"
            aria-live="polite"
            title="Registrations waiting for review"
            >{{ pendingCount }}</span
          ><span
            v-if="item.dot && birthdaysToday > 0"
            class="bd-dot"
            aria-live="polite"
            :title="`${birthdaysToday} birthday wishes due today`"
            aria-label="Birthday wishes due today"
          ></span
          ></NuxtLink
        >
      </nav>

      <div v-if="!brandOnly" class="header-user">
        <span class="header-user-name">{{ auth.user?.name }}</span>
        <button class="btn btn-ghost" type="button" @click="signOut">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <path d="m16 17 5-5-5-5M21 12H9" />
          </svg>
          Sign out
        </button>
      </div>
    </div>
  </header>
</template>
