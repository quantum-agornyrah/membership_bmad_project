<script setup lang="ts">
/**
 * Birthdays (owner ask, Dec 2026) — the wish list: active members whose
 * birthdays are today or land in the next 30 days, each with a branded CYO
 * flyer the secretary can download or send straight to WhatsApp (Web Share
 * on phones; download + wa.me text on desktop). Data comes from the gated
 * /api/birthdays register — nothing here is public.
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

const firstName = (i: BirthdayItem): string => (i.preferred_name || i.full_name).split(/\s+/)[0]

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
]

function dayName(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]}`
}

function whenShort(i: BirthdayItem): string {
  if (i.days_away === 0) return 'Today!'
  if (i.days_away === 1) return 'Tomorrow'
  return dayName(i.next_on)
}

function whenFlyer(i: BirthdayItem): string {
  if (i.days_away === 0) return `today, ${dayName(i.next_on)}`
  if (i.days_away === 1) return `tomorrow, ${dayName(i.next_on)}`
  return `${dayName(i.next_on)}`
}

function wishLine(i: BirthdayItem): string {
  return `turns ${i.turning}${i.section ? ` · ${i.section}` : ''}`
}

async function renderFlyer(i: BirthdayItem): Promise<Blob> {
  busy.value = i.id
  try {
    return await makeBirthdayFlyer({
      name: i.preferred_name || i.full_name,
      line: wishLine(i),
      when: whenFlyer(i)
    })
  } finally {
    busy.value = null
  }
}

function saveBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

async function downloadFlyer(i: BirthdayItem): Promise<void> {
  note.value = ''
  try {
    const blob = await renderFlyer(i)
    saveBlob(blob, `cyo-birthday-${slug(i.preferred_name || i.full_name)}.png`)
  } catch {
    note.value = 'Could not draw the flyer on this browser — try Chrome.'
  }
}

async function shareWhatsApp(i: BirthdayItem): Promise<void> {
  note.value = ''
  try {
    const blob = await renderFlyer(i)
    const fileName = `cyo-birthday-${slug(i.preferred_name || i.full_name)}.png`
    const text = `Happy birthday, ${firstName(i)}! 🎉 God bless you. — CYO, St. John the Baptist Parish, Akwaley`
    const file = new File([blob], fileName, { type: 'image/png' })
    const nav = navigator as Navigator & {
      canShare?: (d: { files: File[] }) => boolean
      share?: (d: { files?: File[]; title?: string; text?: string }) => Promise<void>
    }
    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: 'CYO birthday wish', text })
        return
      } catch (e: unknown) {
        if ((e as { name?: string })?.name === 'AbortError') return // user backed out
        // fall through to download + wa.me
      }
    }
    saveBlob(blob, fileName)
    note.value = 'Saved the flyer image — WhatsApp opened in a new tab; attach the saved image to the chat.'
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')
  } catch {
    note.value = 'Could not draw the flyer on this browser — try Chrome.'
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
        <section v-if="bd.today.length" class="bd-today">
          <h2 class="bd-band bd-band-today">🎉 Celebrating today</h2>
          <div v-for="i in bd.today" :key="`t-${i.id}`" class="bd-row bd-row-today">
            <span class="bd-avatar bd-avatar-gold">{{ firstName(i)[0] }}</span>
            <span class="bd-who">
              <b class="bd-name">{{ i.full_name }}</b>
              <span class="bd-meta">CYO-{{ String(i.number).padStart(4, '0') }} · {{ wishLine(i) }}</span>
            </span>
            <span class="bd-when">Today!</span>
            <span class="bd-acts">
              <button class="btn btn-primary btn-sm" type="button" :disabled="busy === i.id" @click="shareWhatsApp(i)">
                Wish on WhatsApp
              </button>
              <button class="btn btn-plain btn-sm" type="button" :disabled="busy === i.id" @click="downloadFlyer(i)">
                Flyer
              </button>
            </span>
          </div>
        </section>

        <!-- Coming up within the month. -->
        <section v-if="bd.upcoming.length" class="card bd-card">
          <h2 class="bd-band">Coming up (30 days)</h2>
          <div v-for="i in bd.upcoming" :key="`u-${i.id}`" class="bd-row">
            <span class="bd-avatar">{{ firstName(i)[0] }}</span>
            <span class="bd-who">
              <b class="bd-name">{{ i.full_name }}</b>
              <span class="bd-meta">CYO-{{ String(i.number).padStart(4, '0') }} · {{ wishLine(i) }}</span>
            </span>
            <span class="bd-when">{{ whenShort(i) }}</span>
            <span class="bd-acts">
              <button class="btn btn-plain btn-sm" type="button" :disabled="busy === i.id" @click="shareWhatsApp(i)">
                WhatsApp
              </button>
              <button class="btn btn-plain btn-sm" type="button" :disabled="busy === i.id" @click="downloadFlyer(i)">
                Flyer
              </button>
            </span>
          </div>
        </section>

        <p v-if="bd.later.length > 0" class="bd-later">
          <button class="linklike" type="button" @click="showAll = !showAll">
            {{ showAll ? 'Hide' : 'Show' }} the other {{ bd.later.length }} birthdays later in the year
          </button>
        </p>

        <section v-if="showAll && bd.later.length" class="card bd-card">
          <h2 class="bd-band">Later in the year</h2>
          <div v-for="i in bd.later" :key="`l-${i.id}`" class="bd-row">
            <span class="bd-avatar">{{ firstName(i)[0] }}</span>
            <span class="bd-who">
              <b class="bd-name">{{ i.full_name }}</b>
              <span class="bd-meta">CYO-{{ String(i.number).padStart(4, '0') }} · {{ wishLine(i) }}</span>
            </span>
            <span class="bd-when">{{ dayName(i.next_on) }}</span>
            <span class="bd-acts">
              <button class="btn btn-plain btn-sm" type="button" :disabled="busy === i.id" @click="shareWhatsApp(i)">
                WhatsApp
              </button>
              <button class="btn btn-plain btn-sm" type="button" :disabled="busy === i.id" @click="downloadFlyer(i)">
                Flyer
              </button>
            </span>
          </div>
        </section>

        <p v-if="bd.today.length === 0 && bd.upcoming.length === 0" class="empty-lead bd-quiet">
          Nobody celebrates in the next 30 days — enjoy the quiet!
        </p>
      </template>
    </main>
  </div>
</template>

<style scoped>
.bd-note {
  margin: 0 0 12px;
}

.bd-card {
  padding: 0;
  overflow: hidden;
  border-radius: var(--radius-md);
  margin-top: 14px;
}

.bd-band {
  margin: 0;
  padding: 10px 14px;
  background: var(--primary-soft);
  color: var(--primary-deep);
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  border-bottom: 1px solid var(--border);
}

.bd-band-today {
  background: var(--accent);
  color: var(--accent-foreground);
  border-top-left-radius: var(--radius-md);
  border-top-right-radius: var(--radius-md);
}

.bd-today .bd-card,
.bd-today {
  margin-top: 14px;
}

.bd-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--border);
}

.bd-row:last-child {
  border-bottom: 0;
}

.bd-row-today {
  background: color-mix(in srgb, var(--accent) 10%, white);
  border: 1px solid var(--border);
  border-top: 0;
  border-radius: 0 0 var(--radius-md) var(--radius-md);
}

.bd-avatar {
  width: 38px;
  height: 38px;
  flex: none;
  border-radius: 999px;
  display: grid;
  place-items: center;
  background: var(--primary-soft);
  color: var(--primary-deep);
  font-weight: 700;
  font-size: 16px;
}

.bd-avatar-gold {
  background: var(--card);
  color: var(--primary-deep);
}

.bd-who {
  min-width: 0;
  flex: 1;
  display: block;
}

.bd-name {
  display: block;
  font-size: 14px;
  color: var(--foreground);
}

.bd-meta {
  display: block;
  font-size: 12px;
  color: var(--muted-foreground);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bd-when {
  flex: none;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
}

.bd-acts {
  flex: none;
  display: flex;
  gap: 6px;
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

@media (max-width: 720px) {
  .bd-row {
    flex-wrap: wrap;
  }

  .bd-acts {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
