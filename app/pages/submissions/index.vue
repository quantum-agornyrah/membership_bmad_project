<script setup lang="ts">
/**
 * E03-REQ-04 — the review queue for online registrations (the digitize screen's
 * shape): every submission, newest first, each with its decision pill. Pending
 * and rejected submissions live only here — never in the member list
 * (E03-REQ-12). Stitch refresh Dec 2026: one mixed queue of mock card-rows
 * (name + section · guardian · phone · date · status pill); approving and
 * rejecting stay on the review screen behind each row.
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

// One register, newest first — the mock's single mixed list.
const rows = computed<QueueRow[]>(() => {
  if (!queue.value) return []
  return [
    ...queue.value.pending.map((s) => ({ ...s, status: 'pending' as const })),
    ...queue.value.rejected.map((s) => ({ ...s, status: 'rejected' as const })),
    ...queue.value.approved.map((s) => ({ ...s, status: 'approved' as const }))
  ].sort((a, b) => (a.submitted_at < b.submitted_at ? 1 : a.submitted_at > b.submitted_at ? -1 : b.id - a.id))
})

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

      <!-- Error / loading / empty are all rare for this small queue; the
           mock's card rows carry the full story when rows exist. -->
      <div v-if="!queue" class="empty" aria-hidden="true">
        <p class="empty-lead">Loading the queue…</p>
      </div>

      <div v-else-if="rows.length === 0" class="empty">
        <p class="empty-lead">No registrations yet.</p>
        <div class="empty-actions">
          <NuxtLink class="btn btn-plain" to="/join">Open the public join form</NuxtLink>
        </div>
      </div>

      <ul v-else class="queue-list">
        <li v-for="s in rows" :key="`${s.status}-${s.id}`">
          <NuxtLink :to="`/submissions/${s.id}`" class="card queue-row" :class="`queue-${s.status}`">
            <span class="queue-line">
              <span class="queue-name">{{ s.full_name || '(no name)' }}</span>
              <span v-if="s.section" class="badge badge-section">{{ s.section }}</span>
            </span>
            <span class="queue-side">
              <span class="queue-guardian">Guardian: <b>{{ s.guardian_name || '—' }}</b></span>
              <span class="queue-phone">{{ s.guardian_phone || '—' }}</span>
              <span class="queue-date">{{ fmtDay(s.submitted_at) }}</span>
              <span class="badge" :class="pill(s.status).cls">{{ pill(s.status).label }}</span>
            </span>
          </NuxtLink>
        </li>
      </ul>
    </main>
  </div>
</template>
