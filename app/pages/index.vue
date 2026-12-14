<script setup lang="ts">
interface MemberListItem {
  id: number
  number: number
  displayNumber: string
  name: string
  section: string
  missingContact: boolean
  deleted: boolean
}

const SECTIONS = [
  'Infant Jesus (6–11)',
  'Young Apostles (12–17)',
  'Christian Soldiers (18+)'
]

const ACTIVITIES = [
  'Choir',
  'Dancing',
  'Quiz',
  'Altar Serving',
  'Bible Study',
  'Marching / Drill',
  'Drama',
  'Sports',
  'Visits to the Sick & Charity',
  'Other'
]

// E01-REQ-06 / E01-REQ-07 — server-side search and filters. Selects refetch
// on change; the search box applies on Enter (or its Search button).
const filters = reactive({ q: '', section: '', activity: '', status: 'active' })
const qInput = ref('')

function applyQuery() {
  filters.q = qInput.value.trim()
}

function clearFilters() {
  qInput.value = ''
  filters.q = ''
  filters.section = ''
  filters.activity = ''
  filters.status = 'active'
}

const hasFilters = computed(
  () => filters.q !== '' || filters.section !== '' || filters.activity !== '' || filters.status !== 'active'
)

const { data: members, status } = await useFetch<MemberListItem[]>('/api/members', {
  query: computed(() => ({
    q: filters.q || undefined,
    section: filters.section || undefined,
    activity: filters.activity || undefined,
    status: filters.status !== 'active' ? filters.status : undefined
  })),
  watch: [filters]
})

// E01-REQ-13 — download the export through the guarded $fetch (auth plugin):
// an expired session gets the 401 guard's redirect to /login instead of the
// raw error page a plain <a> navigation would show. The endpoint's
// Content-Disposition filename is kept via onResponse.
const exporting = ref(false)
async function downloadExport() {
  if (exporting.value) return
  exporting.value = true
  try {
    let filename = 'cyo-member-list.pdf'
    const body = await $fetch<ArrayBuffer>('/api/members/export', {
      responseType: 'arrayBuffer',
      onResponse(ctx) {
        const m = /filename="([^"]+)"/.exec(ctx.response.headers.get('content-disposition') ?? '')
        if (m?.[1]) filename = m[1]
      }
    })
    const url = URL.createObjectURL(new Blob([body], { type: 'application/pdf' }))
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  } catch {
    // The plugin's guard already navigated to /login on 401; nothing else to do.
  } finally {
    exporting.value = false
  }
}
</script>

<template>
  <div>
    <AppHeader />

    <main class="container">
      <div class="list-head">
        <h1 class="page-title">Members</h1>
        <NuxtLink class="btn btn-primary" to="/members/new">New member</NuxtLink>
      </div>

      <!-- E01-REQ-06 / E01-REQ-07 — search + filters toolbar -->
      <form class="toolbar card" role="search" @submit.prevent="applyQuery">
        <div class="field">
          <label for="f-q">Search</label>
          <input
            id="f-q"
            v-model="qInput"
            type="search"
            placeholder="Part of a name, or phone digits"
            @keyup.enter="applyQuery"
          />
        </div>
        <div class="field">
          <label for="f-section">Section</label>
          <select id="f-section" v-model="filters.section">
            <option value="">All sections</option>
            <option v-for="s in SECTIONS" :key="s" :value="s">{{ s }}</option>
          </select>
        </div>
        <div class="field">
          <label for="f-activity">Activity</label>
          <select id="f-activity" v-model="filters.activity">
            <option value="">All activities</option>
            <option v-for="a in ACTIVITIES" :key="a" :value="a">{{ a }}</option>
          </select>
        </div>
        <div class="field">
          <label for="f-status">Status</label>
          <select id="f-status" v-model="filters.status">
            <option value="active">Active</option>
            <option value="deleted">Deleted</option>
          </select>
        </div>
        <div class="toolbar-actions">
          <button class="btn btn-primary" type="submit">Search</button>
          <button v-if="hasFilters" class="btn btn-plain" type="button" @click="clearFilters">Clear</button>
          <!-- E01-REQ-13 — full active roster as PDF. The click runs through the
               guarded $fetch (expired session → sign-in, not a raw 401 page);
               href stays for no-JS browsers and mirrors the endpoint path.
               ("Digitize form" / "Submissions" moved to the shared header nav
               in E04 story 4.1.) -->
          <a
            class="btn btn-plain"
            href="/api/members/export"
            download
            :disabled="exporting"
            @click.prevent="downloadExport"
            >Export PDF</a
          >
        </div>
      </form>

      <p v-if="status === 'error'" class="form-error" role="alert">
        Could not load the member list. Please try again.
      </p>

      <!-- E01-REQ-15 — filters matched nothing -->
      <p v-else-if="!members || members.length === 0" class="empty">
        <template v-if="hasFilters">
          No members found. Try a different search or clear the filters.
        </template>
        <template v-else>No members yet. Use “New member” to add the first one.</template>
      </p>

      <ul v-else class="member-list">
        <li v-for="m in members" :key="m.id">
          <NuxtLink :to="`/members/${m.id}`" class="member-row">
            <span class="member-number">{{ m.displayNumber }}</span>
            <span class="member-name">{{ m.name }}</span>
            <span class="member-section">{{ m.section }}</span>
            <span v-if="m.missingContact" class="flag">No usable contact</span>
            <span v-if="m.deleted" class="badge badge-deleted">Deleted</span>
          </NuxtLink>
        </li>
      </ul>
    </main>
  </div>
</template>
