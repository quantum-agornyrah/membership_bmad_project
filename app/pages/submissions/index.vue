<script setup lang="ts">
/**
 * E03-REQ-04 — the review queue for online registrations (the digitize screen's
 * shape): submissions awaiting a decision, the rejected ones kept for the
 * record, and how many have been approved into members. Pending and rejected
 * submissions live only here — never in the member list (E03-REQ-12).
 */
interface QueueEntry {
  id: number
  submitted_at: string
  full_name: string | null
}

interface SubmissionQueue {
  pending: QueueEntry[]
  rejected: QueueEntry[]
  approvedCount: number
}

const { data: queue } = await useFetch<SubmissionQueue>('/api/submissions')

const fmtDateTime = (v: string): string => `${String(v).slice(0, 10)} ${String(v).slice(11, 16)}`
</script>

<template>
  <div>
    <AppHeader />

    <main class="container">
      <div class="list-head">
        <h1 class="page-title">Submissions</h1>
        <div class="detail-actions">
          <span class="form-note" style="margin: 0">{{ queue?.approvedCount ?? 0 }} approved</span>
          <NuxtLink class="btn" to="/">Back to members</NuxtLink>
        </div>
      </div>

      <!-- Waiting for a decision — approve or reject on the review screen. -->
      <section class="card">
        <h3 class="section-title">Waiting for review</h3>
        <p v-if="!queue || queue.pending.length === 0" class="form-note" style="margin: 0">
          No registrations waiting. New online registrations appear here until a secretary approves or
          rejects them.
        </p>
        <ul v-else class="member-list" style="margin-bottom: 0">
          <li v-for="s in queue.pending" :key="s.id">
            <NuxtLink :to="`/submissions/${s.id}`" class="member-row">
              <span>Submission #{{ s.id }}</span>
              <span class="member-name">{{ s.full_name || '(no name)' }}</span>
              <span class="member-section">{{ fmtDateTime(s.submitted_at) }}</span>
            </NuxtLink>
          </li>
        </ul>
      </section>

      <!-- Rejected ones stay: an applicant who comes back can still be approved. -->
      <section class="card">
        <h3 class="section-title">Rejected</h3>
        <p v-if="!queue || queue.rejected.length === 0" class="form-note" style="margin: 0">
          Nothing rejected. Rejected registrations stay here and can still be approved later.
        </p>
        <ul v-else class="member-list" style="margin-bottom: 0">
          <li v-for="s in queue.rejected" :key="s.id">
            <NuxtLink :to="`/submissions/${s.id}`" class="member-row">
              <span>Submission #{{ s.id }}</span>
              <span class="member-name">{{ s.full_name || '(no name)' }}</span>
              <span class="member-section">{{ fmtDateTime(s.submitted_at) }}</span>
            </NuxtLink>
          </li>
        </ul>
      </section>
    </main>
  </div>
</template>
