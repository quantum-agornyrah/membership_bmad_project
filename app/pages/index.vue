<script setup lang="ts">
interface MemberListItem {
  id: number
  number: number
  displayNumber: string
  name: string
  section: string
  contact: string | null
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

// E04-REQ-07 — server-side pagination, 20 per page, newest first. Any filter
// change re-runs server-side and resets to page 1 (watcher registered before
// the fetch watcher below so the reset lands in the same flush, first).
const PAGE_SIZE = 20
const page = ref(1)
watch(filters, () => {
  page.value = 1
})

// Filtered total from the endpoint's X-Total-Count header (E04-REQ-08).
// useState, not ref: onResponse runs only on the server during SSR, so a
// plain ref would leave the client without the total after hydration.
const total = useState<number | null>('member-total', () => null)

// lazy: the initial fetch must not block mount — the 6 skeleton rows render
// while it runs (EXPERIENCE.md loading state), and refetches keep the stale
// rows visible in flight.
const { data: members, status, refresh } = useFetch<MemberListItem[]>('/api/members', {
  lazy: true,
  query: computed(() => ({
    q: filters.q || undefined,
    section: filters.section || undefined,
    activity: filters.activity || undefined,
    status: filters.status !== 'active' ? filters.status : undefined,
    page: page.value,
    pageSize: PAGE_SIZE
  })),
  watch: [filters, page],
  onResponse({ response }) {
    const raw = response.headers.get('x-total-count')
    if (raw !== null) {
      const n = Number(raw)
      if (Number.isInteger(n) && n >= 0) total.value = n
    }
  }
})

const rows = computed(() => members.value ?? [])
const loading = computed(() => status.value === 'pending' && rows.value.length === 0)
const hasRows = computed(() => rows.value.length > 0)
// Rows can only be truly absent when the server total is zero too (an
// otherwise-valid page past the end comes back empty with a positive total).
const nothingAtAll = computed(() => !hasRows.value && (total.value ?? 0) === 0)

const totalPages = computed(() => Math.max(1, Math.ceil((total.value ?? 0) / PAGE_SIZE)))
watch(totalPages, (n: number) => {
  // Data shrank under the current page (e.g. deletions): snap back to the
  // last real page so the roster never strands the user on an empty view.
  if (page.value > n) page.value = n
})

// E04-REQ-08 — live count beside the title, equals the filtered total.
const countLabel = computed(() => {
  if (total.value === null) return ''
  return `${total.value} member${total.value === 1 ? '' : 's'} · newest first`
})

const rangeLabel = computed(() => {
  const t = total.value ?? 0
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
        <div class="list-title">
          <h1 class="page-title">Members</h1>
          <!-- E04-REQ-08 — filtered total beside the title, announced politely. -->
          <p v-if="total !== null" class="list-count" aria-live="polite">{{ countLabel }}</p>
        </div>
        <NuxtLink class="btn btn-primary" to="/members/new">
          <!-- mock btn-new-member: person + plus glyph -->
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <circle cx="9" cy="7.5" r="3.5" />
            <path d="M2.5 20c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5" />
            <path d="M18.5 8v6M21.5 11h-6" />
          </svg>
          New member
        </NuxtLink>
      </div>

      <!-- E01-REQ-06 / E01-REQ-07 — search + filters toolbar (Stitch refresh:
           search box + pill-chip selects; ids f-q/f-section/f-activity/f-status
           unchanged, search still applies on Enter or its Search button). -->
      <form class="toolbar card" role="search" @submit.prevent="applyQuery">
        <div class="search-wrap">
          <label class="sr-only" for="f-q">Search members</label>
          <svg
            class="search-icon"
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.8-3.8" />
          </svg>
          <input
            id="f-q"
            v-model="qInput"
            type="search"
            placeholder="Part of a name, or phone digits"
            @keyup.enter="applyQuery"
          />
        </div>
        <div class="filter-chips">
          <span class="chip-select" :class="{ on: filters.section !== '' }">
            <label class="sr-only" for="f-section">Filter by section</label>
            <select id="f-section" v-model="filters.section">
              <option value="">Section: All</option>
              <option v-for="s in SECTIONS" :key="s" :value="s">{{ s }}</option>
            </select>
            <svg
              class="chip-caret"
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
          <span class="chip-select" :class="{ on: filters.activity !== '' }">
            <label class="sr-only" for="f-activity">Filter by activity</label>
            <select id="f-activity" v-model="filters.activity">
              <option value="">Activity: All</option>
              <option v-for="a in ACTIVITIES" :key="a" :value="a">{{ a }}</option>
            </select>
            <svg
              class="chip-caret"
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
          <span class="chip-select" :class="{ on: filters.status !== 'active' }">
            <label class="sr-only" for="f-status">Filter by status</label>
            <select id="f-status" v-model="filters.status">
              <option value="active">Status: Active</option>
              <option value="deleted">Status: Deleted</option>
            </select>
            <svg
              class="chip-caret"
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2.4"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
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

      <!-- Error loading: red banner + Retry; filters and page are preserved. -->
      <div v-if="status === 'error'" class="banner banner-error" role="alert">
        <span>Could not load the member list. Please try again.</span>
        <button class="btn btn-plain" type="button" @click="refresh()">Retry</button>
      </div>

      <!-- Loading: 6 skeleton rows in table shape. -->
      <div v-else-if="loading" class="card roster-card" aria-hidden="true">
        <div class="table-band">{{ filters.status === 'deleted' ? 'Deleted members' : 'Active members' }}</div>
        <table class="roster">
          <thead>
            <tr>
              <th scope="col" class="col-num">No.</th>
              <th scope="col">Name</th>
              <th scope="col" class="col-section">Section</th>
              <th scope="col">Contact</th>
              <th scope="col" class="col-status">Status</th>
              <th class="col-chev"></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="i in 6" :key="i" class="roster-row">
              <td class="roster-num"><span class="skel" style="width: 78px"></span></td>
              <td class="roster-name"><span class="skel" style="width: 62%"></span></td>
              <td class="roster-section"><span class="skel" style="width: 110px"></span></td>
              <td class="roster-contact"><span class="skel" style="width: 88px"></span></td>
              <td class="roster-status"><span class="skel" style="width: 54px"></span></td>
              <td class="roster-chev"></td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Empty roster: nothing stored at all, no filters in play. -->
      <div v-else-if="nothingAtAll && !hasFilters" class="empty">
        <p class="empty-lead">No members yet.</p>
        <div class="empty-actions">
          <NuxtLink class="btn btn-primary" to="/members/new">Add the first member</NuxtLink>
          <NuxtLink class="btn btn-plain" to="/digitize">Digitize a paper form</NuxtLink>
        </div>
      </div>

      <!-- E01-REQ-15 — filters matched nothing. -->
      <div v-else-if="nothingAtAll" class="empty">
        <p class="empty-lead">
          <template v-if="filters.q">No members match “{{ filters.q }}”.</template>
          <template v-else>No members match these filters.</template>
        </p>
        <div class="empty-actions">
          <button class="btn btn-plain" type="button" @click="clearFilters">Clear filters</button>
        </div>
      </div>

      <!-- E04-REQ-06 — the register: a real table, one stretched link per row. -->
      <div v-else class="card roster-card">
        <div class="table-band">{{ filters.status === 'deleted' ? 'Deleted members' : 'Active members' }}</div>
        <table class="roster">
          <thead>
            <tr>
              <th scope="col" class="col-num">No.</th>
              <th scope="col">Name</th>
              <th scope="col" class="col-section">Section</th>
              <th scope="col">Contact</th>
              <th scope="col" class="col-status">Status</th>
              <th class="col-chev"></th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="m in rows" :key="m.id" class="roster-row">
              <td class="roster-num"><span class="num-pill">{{ m.displayNumber }}</span></td>
              <td class="roster-name">
                <NuxtLink :to="`/members/${m.id}`" class="row-link">{{ m.name }}</NuxtLink>
              </td>
              <td class="roster-section"><span class="badge badge-section">{{ m.section }}</span></td>
              <td class="roster-contact" :title="m.contact ?? undefined">
                {{ m.contact ?? '—' }}
                <span v-if="m.missingContact" class="flag contact-flag">No usable contact</span>
              </td>
              <!-- The mock's Pending/Confirmed is really the model's state:
                   a member is Active, or Deleted. -->
              <td class="roster-status">
                <span class="badge" :class="m.deleted ? 'badge-deleted' : 'badge-active'">
                  {{ m.deleted ? 'Deleted' : 'Active' }}
                </span>
              </td>
              <td class="roster-chev" aria-hidden="true">›</td>
            </tr>
          </tbody>
        </table>

        <!-- E04-REQ-07 — "1–20 of 23" readout left; ‹ 1 2 … › right. -->
        <div v-if="total !== null && total > 0" class="pager">
          <span class="pager-count">{{ rangeLabel }} of <b>{{ total }}</b></span>
          <nav class="pager-pages" aria-label="Member list pages">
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
