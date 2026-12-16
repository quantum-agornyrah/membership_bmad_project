<script setup lang="ts">
/**
 * E03-REQ-04 — the review queue for online registrations, in the shared
 * data-table pattern (Dec 2026 consistency pass): same band, No. pill
 * (approved rows carry the CYO number of the member they became), bold
 * name, section chip, guardian, date and status-pill columns as the
 * Members register — 20 rows a page, newest first, whole row linked.
 */
interface QueueEntry {
  id: number
  submitted_at: string
  full_name: string | null
  member_number: number | null
  section: string | null
  guardian_name: string | null
  guardian_phone: string | null
}

interface SubmissionQueue {
  pending: QueueEntry[]
  rejected: QueueEntry[]
  approved: QueueEntry[]
  approvedCount: number
  pendingCount: number
}

const { data: queue } = await useFetch<SubmissionQueue>('/api/submissions')

type QueueRow = QueueEntry & { status: 'pending' | 'rejected' | 'approved' }

// One register, newest first.
const rows = computed<QueueRow[]>(() => {
  if (!queue.value) return []
  return [
    ...queue.value.pending.map((s) => ({ ...s, status: 'pending' as const })),
    ...queue.value.rejected.map((s) => ({ ...s, status: 'rejected' as const })),
    ...queue.value.approved.map((s) => ({ ...s, status: 'approved' as const }))
  ].sort((a, b) => (a.submitted_at < b.submitted_at ? 1 : a.submitted_at > b.submitted_at ? -1 : b.id - a.id))
})

// Client-side paging, 20 per page — the fetch already caps each list at 50,
// so the whole table is at most a page-load's worth of DOM.
const PAGE_SIZE = 20
const page = ref(1)
const totalPages = computed(() => Math.max(1, Math.ceil(rows.value.length / PAGE_SIZE)))
watch(totalPages, (n: number) => {
  if (page.value > n) page.value = n
})
const visible = computed(() => rows.value.slice((page.value - 1) * PAGE_SIZE, page.value * PAGE_SIZE))

const rangeLabel = computed(() => {
  const t = rows.value.length
  if (t === 0) return ''
  return `${(page.value - 1) * PAGE_SIZE + 1}–${Math.min(page.value * PAGE_SIZE, t)}`
})

// Pager page buttons with ellipsis gaps: ‹ 1 2 … 9 ›
const pageItems = computed<(number | 'gap')[]>(() => {
  const n = totalPages.value
  const cur = page.value
  if (n <= 7) return Array.from({ length: n }, (_, i) => i + 1)
  const items: (number | 'gap')[] = [1]
  if (cur > 3) items.push('gap')
  for (let p = Math.max(2, cur - 1); p <= Math.min(n - 1, cur + 1); p++) items.push(p)
  if (cur < n - 2) items.push('gap')
  items.push(n)
  return items
})

function goPage(p: number) {
  if (p >= 1 && p <= totalPages.value && p !== page.value) page.value = p
}

const PILL: Record<QueueRow['status'], { label: string; cls: string }> = {
  pending: { label: 'Pending', cls: 'badge-pending' },
  approved: { label: 'Approved', cls: 'badge-active' },
  rejected: { label: 'Rejected', cls: 'badge-deleted' }
}

const pill = (s: QueueRow['status']) => PILL[s]

const fmtDay = (v: string): string =>
  new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
</script>

<template>
  <div>
    <AppHeader />

    <main class="container">
      <div class="list-head">
        <div class="list-title">
          <h1 class="page-title">Submissions</h1>
          <span v-if="(queue?.pendingCount ?? 0) > 0" class="badge badge-pending">
            {{ queue?.pendingCount }} pending
          </span>
          <span v-else-if="queue" class="list-count">Nothing waiting</span>
        </div>
        <div class="detail-actions">
          <span class="form-note" style="margin: 0">{{ queue?.approvedCount ?? 0 }} approved in all</span>
        </div>
      </div>

      <div v-if="!queue" class="empty" aria-hidden="true">
        <p class="empty-lead">Loading the queue…</p>
      </div>

      <div v-else-if="rows.length === 0" class="empty">
        <p class="empty-lead">No registrations yet.</p>
        <div class="empty-actions">
          <NuxtLink class="btn btn-plain" to="/join">Open the public join form</NuxtLink>
        </div>
      </div>

      <!-- The queue, in the shared register skin. -->
      <div v-else class="card roster-card">
        <div class="table-band">All submissions</div>
        <table class="roster">
          <thead>
            <tr>
              <th scope="col" class="col-num">No.</th>
              <th scope="col">Name</th>
              <th scope="col" class="col-section">Section</th>
              <th scope="col" class="col-guardian">Guardian</th>
              <th scope="col" class="col-date">Submitted</th>
              <th scope="col" class="col-status">Status</th>
              <th class="col-chev"></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in visible" :key="`${s.status}-${s.id}`" class="roster-row">
              <td class="roster-num">
                <span v-if="s.member_number" class="num-pill">CYO-{{ String(s.member_number).padStart(4, '0') }}</span>
                <span v-else class="roster-dash">—</span>
              </td>
              <td class="roster-name">
                <NuxtLink :to="`/submissions/${s.id}`" class="row-link">{{ s.full_name || '(no name)' }}</NuxtLink>
              </td>
              <td class="roster-section">
                <span v-if="s.section" class="badge badge-section">{{ s.section }}</span>
                <span v-else class="roster-dash">—</span>
              </td>
              <td class="roster-guardian">
                <span class="roster-guardian-name">{{ s.guardian_name || '—' }}</span>
                <span v-if="s.guardian_phone" class="roster-guardian-phone">{{ s.guardian_phone }}</span>
              </td>
              <td class="roster-date">{{ fmtDay(s.submitted_at) }}</td>
              <td class="roster-status">
                <span class="badge" :class="pill(s.status).cls">{{ pill(s.status).label }}</span>
              </td>
              <td class="roster-chev" aria-hidden="true">›</td>
            </tr>
          </tbody>
        </table>

        <div class="pager">
          <span class="pager-count">{{ rangeLabel }} of <b>{{ rows.length }}</b></span>
          <nav class="pager-pages" aria-label="Submission pages">
            <button class="pg" type="button" :disabled="page <= 1" aria-label="Previous page" @click="goPage(page - 1)">
              ‹
            </button>
            <template v-for="(item, i) in pageItems" :key="i">
              <span v-if="item === 'gap'" class="pg-gap" aria-hidden="true">…</span>
              <button
                v-else
                class="pg"
                type="button"
                :class="{ on: item === page }"
                :aria-current="item === page ? 'page' : undefined"
                @click="goPage(item)"
              >
                {{ item }}
              </button>
            </template>
            <button
              class="pg"
              type="button"
              :disabled="page >= totalPages"
              aria-label="Next page"
              @click="goPage(page + 1)"
            >
              ›
            </button>
          </nav>
        </div>
      </div>
    </main>
  </div>
</template>
