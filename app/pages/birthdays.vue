<script setup lang="ts">
/**
 * Birthdays (owner ask, Dec 2026) — the wish register in the shared
 * data-table pattern (Dec 2026 consistency pass): band, No. pill, name,
 * section chip and date columns exactly as the Members and Submissions
 * tables wear them, with one Flyer action per row. Today's celebrants lead
 * under a gold band; the next 30 days follow; the rest of the year opens on
 * demand. Data comes from the gated /api/birthdays register.
 */
interface BirthdayItem {
  id: number
  number: number
  full_name: string
  preferred_name: string | null
  section: string | null
  dob: string
  turning: number
  days_away: number
  next_on: string
}

interface BirthdayPayload {
  today: BirthdayItem[]
  upcoming: BirthdayItem[]
  later: BirthdayItem[]
  total: number
}

const { data: bd } = await useFetch<BirthdayPayload>('/api/birthdays')

const showAll = ref(false)
const busy = ref<number | null>(null)
const note = ref('')

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function dayName(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]}`
}

function birthdayCell(i: BirthdayItem): string {
  if (i.days_away === 0) return 'Today!'
  if (i.days_away === 1) return `${dayName(i.next_on)} · tomorrow`
  return `${dayName(i.next_on)} · in ${i.days_away} days`
}

async function downloadFlyer(i: BirthdayItem): Promise<void> {
  note.value = ''
  busy.value = i.id
  try {
    const blob = await makeBirthdayFlyer({
      name: i.preferred_name || i.full_name,
      section: i.section,
      birthdayIso: i.next_on
    })
    const fileName = `cyo-birthday-${i.preferred_name || i.full_name}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${fileName}.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  } catch {
    note.value = 'Could not draw the flyer on this browser — try Chrome.'
  } finally {
    busy.value = null
  }
}
</script>

<template>
  <div>
    <AppHeader />

    <main class="container">
      <div class="list-head">
        <div class="list-title">
          <h1 class="page-title">Birthdays</h1>
          <span v-if="(bd?.today.length ?? 0) > 0" class="badge badge-pending">
            {{ bd?.today.length }} {{ bd?.today.length === 1 ? 'wish' : 'wishes' }} due today
          </span>
        </div>
        <div class="detail-actions">
          <span class="form-note" style="margin: 0">{{ bd?.total ?? 0 }} members with a recorded date of birth</span>
        </div>
      </div>

      <p v-if="note" class="form-note bd-note">{{ note }}</p>

      <div v-if="!bd" class="empty" aria-hidden="true">
        <p class="empty-lead">Reading the birthday register…</p>
      </div>

      <div v-else-if="bd.total === 0" class="empty">
        <p class="empty-lead">No dates of birth recorded yet.</p>
      </div>

      <template v-else>
        <!-- Due today — wish them before the day passes. -->
        <section v-if="bd.today.length" class="card roster-card bd-card">
          <div class="table-band table-band-gold">🎉 Celebrating today</div>
          <table class="roster">
            <thead>
              <tr>
                <th scope="col" class="col-num">No.</th>
                <th scope="col">Name</th>
                <th scope="col" class="col-section">Section</th>
                <th scope="col" class="col-status">Birthday date</th>
                <th scope="col" class="col-chev"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="i in bd.today" :key="`t-${i.id}`" class="roster-row">
                <td class="roster-num"><span class="num-pill">CYO-{{ String(i.number).padStart(4, '0') }}</span></td>
                <td class="roster-name"><span class="roster-name-static">{{ i.full_name }}</span></td>
                <td class="roster-section">
                  <span v-if="i.section" class="badge badge-section">{{ i.section }}</span>
                  <span v-else class="roster-dash">—</span>
                </td>
                <td class="roster-status"><b class="bd-today-word">Today!</b> · {{ dayName(i.next_on) }}</td>
                <td class="roster-act">
                  <button class="btn btn-primary btn-sm" type="button" :disabled="busy === i.id" @click="downloadFlyer(i)">
                    {{ busy === i.id ? 'Drawing…' : 'Flyer' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <!-- Coming up within the month. -->
        <section v-if="bd.upcoming.length" class="card roster-card bd-card">
          <div class="table-band">Coming up (30 days)</div>
          <table class="roster">
            <thead>
              <tr>
                <th scope="col" class="col-num">No.</th>
                <th scope="col">Name</th>
                <th scope="col" class="col-section">Section</th>
                <th scope="col" class="col-date">Birthday date</th>
                <th scope="col" class="col-chev"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="i in bd.upcoming" :key="`u-${i.id}`" class="roster-row">
                <td class="roster-num"><span class="num-pill">CYO-{{ String(i.number).padStart(4, '0') }}</span></td>
                <td class="roster-name"><span class="roster-name-static">{{ i.full_name }}</span></td>
                <td class="roster-section">
                  <span v-if="i.section" class="badge badge-section">{{ i.section }}</span>
                  <span v-else class="roster-dash">—</span>
                </td>
                <td class="roster-date">{{ birthdayCell(i) }}</td>
                <td class="roster-act">
                  <button class="btn btn-plain btn-sm" type="button" :disabled="busy === i.id" @click="downloadFlyer(i)">
                    {{ busy === i.id ? 'Drawing…' : 'Flyer' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <p v-if="bd.later.length > 0" class="bd-later">
          <button class="linklike" type="button" @click="showAll = !showAll">
            {{ showAll ? 'Hide' : 'Show' }} the other {{ bd.later.length }} birthdays later in the year
          </button>
        </p>

        <section v-if="showAll && bd.later.length" class="card roster-card bd-card">
          <div class="table-band">Later in the year</div>
          <table class="roster">
            <thead>
              <tr>
                <th scope="col" class="col-num">No.</th>
                <th scope="col">Name</th>
                <th scope="col" class="col-section">Section</th>
                <th scope="col" class="col-date">Birthday date</th>
                <th scope="col" class="col-chev"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="i in bd.later" :key="`l-${i.id}`" class="roster-row">
                <td class="roster-num"><span class="num-pill">CYO-{{ String(i.number).padStart(4, '0') }}</span></td>
                <td class="roster-name"><span class="roster-name-static">{{ i.full_name }}</span></td>
                <td class="roster-section">
                  <span v-if="i.section" class="badge badge-section">{{ i.section }}</span>
                  <span v-else class="roster-dash">—</span>
                </td>
                <td class="roster-date">{{ dayName(i.next_on) }}</td>
                <td class="roster-act">
                  <button class="btn btn-plain btn-sm" type="button" :disabled="busy === i.id" @click="downloadFlyer(i)">
                    {{ busy === i.id ? 'Drawing…' : 'Flyer' }}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <p v-if="bd.today.length === 0 && bd.upcoming.length === 0" class="empty-lead bd-quiet">
          Nobody celebrates in the next 30 days — enjoy the quiet!
        </p>
      </template>
    </main>
  </div>
</template>

<style scoped>
/* Only page-specific crumbs remain — the table skin, bands, cells and the
   phone card stack all come from the shared pattern in main.css. */
.bd-card {
  margin-top: 14px;
}

.bd-note {
  margin: 0 0 12px;
}

.bd-today-word {
  color: var(--primary);
}

.btn-sm {
  padding: 6px 12px;
  font-size: 12.5px;
}

.bd-later {
  margin: 14px 0 0;
  text-align: center;
}

.linklike {
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  color: var(--primary);
  cursor: pointer;
  text-decoration: underline;
}

.bd-quiet {
  margin-top: 14px;
  text-align: center;
}
</style>
