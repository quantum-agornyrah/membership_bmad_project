<script setup lang="ts">
/**
 * E03-REQ-04 — the review queue for online registrations (the digitize screen's
 * shape): every submission, newest first, each with its decision pill. Pending
 * and rejected submissions live only here — never in the member list
 * (E03-REQ-12). Dec 2026 refresh: a paginated data table (four columns —
 * Name · Guardian · Submitted · Status) in the roster's table skin, so the
 * page stays light as the register grows; rows still open the review screen.
 */
interface QueueEntry {
  id: number
  submitted_at: string
  full_name: string | null
  guardian_name: string | null
  guardian_phone: string | null
  section: string | null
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

      <!-- The register: four columns, one stretched link per row, paged. -->
      <div v-else class="card roster-card">
        <table class="roster sub-table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col" class="sub-col-guardian">Guardian</th>
              <th scope="col" class="sub-col-date">Submitted</th>
              <th scope="col" class="sub-col-status">Status</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="s in visible" :key="`${s.status}-${s.id}`" class="roster-row sub-row">
              <td class="sub-name">
                <NuxtLink :to="`/submissions/${s.id}`" class="row-link">{{ s.full_name || '(no name)' }}</NuxtLink>
                <span v-if="s.section" class="badge badge-section">{{ s.section }}</span>
              </td>
              <td class="sub-guardian">
                <span class="sub-guardian-name">{{ s.guardian_name || '—' }}</span>
                <span v-if="s.guardian_phone" class="sub-guardian-phone">{{ s.guardian_phone }}</span>
              </td>
              <td class="sub-date">{{ fmtDay(s.submitted_at) }}</td>
              <td class="sub-status">
                <span class="badge" :class="pill(s.status).cls">{{ pill(s.status).label }}</span>
              </td>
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

<style scoped>
.sub-col-guardian {
  width: 220px;
}

.sub-col-date {
  width: 120px;
}

.sub-col-status {
  width: 104px;
}

.sub-name {
  /* full names never truncate or clip — long ones wrap onto a second line */
  white-space: normal;
  overflow-wrap: anywhere;
}

.sub-name .badge-section {
  margin-left: 8px;
  vertical-align: 1px;
}

.sub-guardian {
  color: var(--muted-foreground);
}

.sub-guardian-name {
  display: block;
  /* guardian names show in full too (was clamped at 22ch with an ellipsis) */
  overflow-wrap: anywhere;
}

.sub-guardian-phone {
  display: block;
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 600;
  color: var(--foreground);
}

.sub-date {
  white-space: nowrap;
  color: var(--muted-foreground);
}

.sub-status {
  white-space: nowrap;
}

/* Below 720px the roster skin already turns each row into a stacked card;
   give THIS table's cards the mock's shape: name + status up top, guardian
   and date as quiet lines under a divider-free stack. */
@media (max-width: 720px) {
  .sub-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-areas:
      'name status'
      'guardian guardian'
      'date date';
    gap: 4px 10px;
    align-items: center;
    padding: 12px 14px;
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    margin-bottom: 8px;
    background: var(--card);
  }

  .sub-name {
    grid-area: name;
    white-space: normal;
  }

  .sub-status {
    grid-area: status;
    justify-self: end;
  }

  .sub-guardian {
    grid-area: guardian;
  }

  .sub-date {
    grid-area: date;
  }
}
</style>
