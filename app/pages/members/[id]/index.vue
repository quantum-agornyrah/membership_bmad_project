<script setup lang="ts">
interface MemberDetail {
  id: number
  number: number
  displayNumber: string
  missingContact: boolean
  full_name: string
  preferred_name: string | null
  dob: string | null
  age: number | null
  gender: string | null
  section: string
  class_school: string | null
  member_phone: string | null
  home_address: string | null
  ghana_post_address: string | null
  guardian_name: string | null
  guardian_relationship: string | null
  guardian_phone: string | null
  guardian_alt_phone: string | null
  guardian_email: string | null
  baptized: boolean | null
  parish_of_baptism: string | null
  first_holy_communion: boolean | null
  confirmation: boolean | null
  emergency_name: string | null
  emergency_relationship: string | null
  emergency_phone: string | null
  medical_conditions: string | null
  allergies: string | null
  special_talent: string | null
  photo_consent: string | null
  declared_by: string
  declaration_date: string | null
  /** E04 story 4.3 — true when a drawn signature is stored (bytes never ride here). */
  hasSignature: boolean
  created_at: string
  deleted: boolean
  digitizationId: number | null
  submissionId: number | null
  activities: Array<{ name: string; otherText: string | null }>
}

const route = useRoute()
const { data: m, error, refresh } = await useFetch<MemberDetail>(`/api/members/${route.params.id}`)

const actionBusy = ref(false)
const actionError = ref('')

// E01-REQ-09 — soft delete with a confirmation step; the row, its number and
// its history stay (INV-3), the member just leaves the active list.
async function removeMember() {
  if (!m.value || actionBusy.value) return
  if (
    !window.confirm(
      `Delete ${m.value.full_name} (${m.value.displayNumber})?` +
        ' They leave the active list but keep their membership number.'
    )
  ) {
    return
  }
  actionBusy.value = true
  actionError.value = ''
  try {
    await $fetch(`/api/members/${m.value.id}`, { method: 'DELETE' })
    await navigateTo('/')
  } catch {
    actionError.value = 'Could not delete the member. Please try again.'
    actionBusy.value = false
  }
}

// E01-REQ-10 — restore brings the member back with the same number.
async function restoreMember() {
  if (!m.value || actionBusy.value) return
  actionBusy.value = true
  actionError.value = ''
  try {
    await $fetch(`/api/members/${m.value.id}/restore`, { method: 'POST' })
    await refresh()
  } catch {
    actionError.value = 'Could not restore the member. Please try again.'
  }
  actionBusy.value = false
}

const orDash = (v: string | number | null | undefined): string =>
  v === null || v === undefined || v === '' ? '—' : String(v)
const yesNo = (v: boolean | null | undefined): string =>
  v === true ? 'Yes' : v === false ? 'No' : '—'
const consentText = (v: string | null): string =>
  v === 'agree' ? 'Agrees' : v === 'disagree' ? 'Does not agree' : '—'
// DATE / TIMESTAMPS arrive as ISO strings (postgres.js Dates JSON-serialize to ISO) — derive the display text.
const fmtDate = (v: string | null | undefined): string => (v ? String(v).slice(0, 10) : '')
const fmtDateTime = (v: string | null | undefined): string =>
  v ? `${String(v).slice(0, 10)} ${String(v).slice(11, 16)}` : ''
</script>

<template>
  <div>
    <AppHeader />

    <main class="container">
      <p v-if="!m" class="empty">
        {{ error && error.statusCode !== 404 ? 'Could not load this member.' : 'Member not found.' }}
      </p>

      <template v-else>
        <p class="back-line">
          <NuxtLink class="back-link" to="/">‹ Back to Members</NuxtLink>
        </p>
        <div class="list-head">
          <div class="detail-head">
            <h1 class="page-title">{{ m.full_name }}</h1>
            <span class="num-pill">{{ m.displayNumber }}</span>
            <span class="badge badge-section">{{ m.section }}</span>
            <span class="badge" :class="m.deleted ? 'badge-deleted' : 'badge-active'">
              {{ m.deleted ? 'Deleted' : 'Active' }}
            </span>
            <span v-if="m.missingContact" class="detail-flag">No usable contact</span>
          </div>
          <div class="detail-actions">
            <!-- Deleted members are read-only: view + Restore only (no Edit). -->
            <NuxtLink v-if="!m.deleted" class="btn btn-plain" :to="`/members/${m.id}/edit`">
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
                <path d="M17 3a2.8 2.8 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
              </svg>
              Edit
            </NuxtLink>
            <button
              v-if="!m.deleted"
              class="btn btn-danger"
              type="button"
              :disabled="actionBusy"
              @click="removeMember"
            >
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
                <path d="M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
              </svg>
              Delete
            </button>
            <button
              v-else
              class="btn btn-primary"
              type="button"
              :disabled="actionBusy"
              @click="restoreMember"
            >
              Restore
            </button>
          </div>
        </div>

        <p v-if="m.deleted" class="banner banner-deleted">This member is deleted — restore them to make changes.</p>
        <p v-if="actionError" class="form-error" role="alert">{{ actionError }}</p>

        <!-- Contacts — mock's icon boxes (member quiet, guardian tinted). -->
        <section class="card">
          <h3 class="section-title">Contacts</h3>
          <div class="contact-boxes">
            <div class="contact-box">
              <svg
                class="contact-ic"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path
                  d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.13.96.36 1.9.7 2.8a2 2 0 0 1-.45 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.45c.9.34 1.84.57 2.8.7A2 2 0 0 1 22 16.9Z"
                />
              </svg>
              <span class="contact-lab">Member phone</span>
              <span class="contact-val">{{ orDash(m.member_phone) }}</span>
            </div>
            <div class="contact-box contact-box-alt">
              <svg
                class="contact-ic"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.8"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <circle cx="9" cy="8" r="3.5" />
                <path d="M2.5 20c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5" />
                <circle cx="17.5" cy="9.5" r="2.5" />
                <path d="M16 14.7c2.8.2 4.8 2.1 5.5 4.8" />
              </svg>
              <span class="contact-lab">
                Guardian phone<template v-if="m.guardian_name"> ({{ m.guardian_name }})</template>
              </span>
              <span class="contact-val">{{ orDash(m.guardian_phone) }}</span>
            </div>
          </div>
        </section>

        <!-- A. Member's Information -->
        <section class="card">
          <h3 class="section-title">A. Member's Information</h3>
          <dl class="field-pairs">
            <div><dt>Full name</dt><dd>{{ orDash(m.full_name) }}</dd></div>
            <div><dt>Christian / preferred name</dt><dd>{{ orDash(m.preferred_name) }}</dd></div>
            <div><dt>Date of birth</dt><dd>{{ orDash(fmtDate(m.dob)) }}</dd></div>
            <div><dt>Age</dt><dd>{{ orDash(m.age) }}</dd></div>
            <div><dt>Gender</dt><dd>{{ orDash(m.gender) }}</dd></div>
            <div><dt>Section</dt><dd>{{ orDash(m.section) }}</dd></div>
            <div><dt>Class / school (or occupation)</dt><dd>{{ orDash(m.class_school) }}</dd></div>
            <div><dt>Member's phone (18+)</dt><dd>{{ orDash(m.member_phone) }}</dd></div>
            <div><dt>Home address</dt><dd>{{ orDash(m.home_address) }}</dd></div>
            <div><dt>GhanaPost digital address</dt><dd>{{ orDash(m.ghana_post_address) }}</dd></div>
          </dl>
        </section>

        <!-- B. Parent / Guardian Information -->
        <section class="card">
          <h3 class="section-title">B. Parent / Guardian Information</h3>
          <dl class="field-pairs">
            <div><dt>Name of parent / guardian</dt><dd>{{ orDash(m.guardian_name) }}</dd></div>
            <div><dt>Relationship to member</dt><dd>{{ orDash(m.guardian_relationship) }}</dd></div>
            <div><dt>Phone number</dt><dd>{{ orDash(m.guardian_phone) }}</dd></div>
            <div><dt>Alternative phone</dt><dd>{{ orDash(m.guardian_alt_phone) }}</dd></div>
            <div><dt>Email</dt><dd>{{ orDash(m.guardian_email) }}</dd></div>
          </dl>
        </section>

        <!-- C. Religious Information -->
        <section class="card">
          <h3 class="section-title">C. Religious Information</h3>
          <dl class="field-pairs">
            <div><dt>Baptized</dt><dd>{{ yesNo(m.baptized) }}</dd></div>
            <div><dt>Parish of baptism</dt><dd>{{ orDash(m.parish_of_baptism) }}</dd></div>
            <div><dt>First Holy Communion</dt><dd>{{ yesNo(m.first_holy_communion) }}</dd></div>
            <div><dt>Confirmation</dt><dd>{{ yesNo(m.confirmation) }}</dd></div>
          </dl>
        </section>

        <!-- D. Emergency Contact -->
        <section class="card">
          <h3 class="section-title">D. Emergency Contact</h3>
          <dl class="field-pairs">
            <div><dt>Name</dt><dd>{{ orDash(m.emergency_name) }}</dd></div>
            <div><dt>Relationship</dt><dd>{{ orDash(m.emergency_relationship) }}</dd></div>
            <div><dt>Phone number</dt><dd>{{ orDash(m.emergency_phone) }}</dd></div>
          </dl>
        </section>

        <!-- E. Medical Information -->
        <section class="card">
          <h3 class="section-title">E. Medical Information</h3>
          <dl class="field-pairs">
            <div><dt>Medical condition(s)</dt><dd>{{ orDash(m.medical_conditions) }}</dd></div>
            <div><dt>Allergies (if any)</dt><dd>{{ orDash(m.allergies) }}</dd></div>
          </dl>
        </section>

        <!-- F. Activities of Interest -->
        <section class="card">
          <h3 class="section-title">F. Activities of Interest</h3>
          <div class="chips">
            <span v-for="a in m.activities" :key="a.name" class="chip">
              {{ a.name }}<template v-if="a.otherText"> — {{ a.otherText }}</template>
            </span>
            <span v-if="m.activities.length === 0" class="hint">None ticked</span>
          </div>
          <dl class="field-pairs" style="margin-top: 12px">
            <div><dt>Special talent or skill</dt><dd>{{ orDash(m.special_talent) }}</dd></div>
          </dl>
        </section>

        <!-- G. Photo Consent -->
        <section class="card">
          <h3 class="section-title">G. Photo Consent</h3>
          <p>{{ consentText(m.photo_consent) }} — photographs at CYO events may be used on parish notice
          boards and social media.</p>
        </section>

        <!-- H. Declaration -->
        <section class="card">
          <h3 class="section-title">H. Declaration</h3>
          <p class="declaration-text">
            I, the undersigned parent/guardian (or member, if 18 and above), give permission for the member
            to take part in the activities of the Catholic Youth Organization (CYO). I agree to support the
            rules and regulations of the organization and the guidance of the parish priest and CYO officers.
          </p>
          <!-- E04 story 4.3 — the finger-drawn signature, framed like the
               digitize scan card; served only by the gated signature route
               (INV-5), so it shows for signed-in secretaries only. Legacy
               records without a drawing keep today's text lines below. -->
          <div v-if="m.hasSignature" class="sig-card">
            <img
              class="sig-preview"
              :src="`/api/members/${m.id}/signature`"
              alt="Drawn signature"
            />
          </div>
          <dl class="field-pairs">
            <div><dt>Signature</dt><dd>{{ orDash(m.declared_by) }}</dd></div>
            <div><dt>Date</dt><dd>{{ orDash(fmtDate(m.declaration_date)) }}</dd></div>
          </dl>
        </section>

        <!-- INV-4 — the paper form this member was digitized from, if any.
             Hidden while deleted, like the actions above (E02 retro AI-E2-11). -->
        <section v-if="m.digitizationId && !m.deleted" class="card">
          <h3 class="section-title">Original paper form</h3>
          <p class="form-note" style="margin: 0 0 12px">
            This member was created by digitizing a photographed paper form.
          </p>
          <a
            class="btn btn-plain"
            :href="`/api/digitizations/${m.digitizationId}/scan`"
            target="_blank"
            rel="noopener"
            >View scan</a
          >
        </section>

        <!-- E03-REQ-11 / INV-4 — the online submission this approval produced
             this member from, if any: the applicant's original payload. Hidden
             while deleted, same rule as the scan card. -->
        <section v-if="m.submissionId && !m.deleted" class="card">
          <h3 class="section-title">Original online submission</h3>
          <p class="form-note" style="margin: 0 0 12px">
            This member was created by approving an online registration.
          </p>
          <NuxtLink class="btn btn-plain" :to="`/submissions/${m.submissionId}`">View submission</NuxtLink>
        </section>

        <p class="reg-note">
          Registered {{ orDash(fmtDateTime(m.created_at)) }} · by {{ orDash(m.declared_by) }}
          · Form No. {{ m.displayNumber }}
        </p>
      </template>
    </main>
  </div>
</template>
