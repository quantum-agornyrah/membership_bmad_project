<script setup lang="ts">
/**
 * E03-REQ-05/06/07/09/10, AD-9 — review screen for one online submission:
 * the applicant's form_data seeds the SAME MemberForm the secretaries know
 * (editable, pre-filled — no read-only component), the section left EMPTY
 * because the secretary assigns it here (E03-REQ-07). Approve posts the
 * reviewed payload to the approve route (shared validator + registry);
 * Reject posts nothing. The applicant's original stays untouched in
 * form_data whatever the secretary edits (AD-6/INV-4). An approved row only
 * offers the member link; a rejected row stays approvable (E03-REQ-10).
 */
interface SubmissionFormData {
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
  activities: string[]
  other_text: string | null
  special_talent: string | null
  photo_consent: string | null
  declared_by: string
  declaration_date: string | null
}

interface Submission {
  id: number
  status: 'pending' | 'approved' | 'rejected'
  form_data: SubmissionFormData
  member_id: number | null
  decided_at: string | null
  submitted_at: string
}

const route = useRoute()
const { data: sub, error, refresh } = await useFetch<Submission>(`/api/submissions/${route.params.id}`)

// Map the stored payload to the form's string shape (the edit.vue helpers).
const str = (v: string | null | undefined): string => v ?? ''
const isoDate = (v: string | null | undefined): string => (v ? String(v).slice(0, 10) : '')
const yesNo = (v: boolean | null | undefined): '' | 'yes' | 'no' =>
  v === true ? 'yes' : v === false ? 'no' : ''

// MemberForm seeds from `initial` ONCE when it first renders — so the parent
// renders the form only after the submission has loaded (v-if below).
const initial = computed<Record<string, string | string[]> | null>(() => {
  const d = sub.value?.form_data
  if (!d) return null
  return {
    full_name: str(d.full_name),
    preferred_name: str(d.preferred_name),
    dob: isoDate(d.dob),
    age: d.age === null || d.age === undefined ? '' : String(d.age),
    gender: d.gender === 'Male' || d.gender === 'Female' ? d.gender : '',
    // The one field the applicant never filled — the secretary picks it now.
    section: '',
    class_school: str(d.class_school),
    member_phone: str(d.member_phone),
    home_address: str(d.home_address),
    ghana_post_address: str(d.ghana_post_address),
    guardian_name: str(d.guardian_name),
    guardian_relationship: str(d.guardian_relationship),
    guardian_phone: str(d.guardian_phone),
    guardian_alt_phone: str(d.guardian_alt_phone),
    guardian_email: str(d.guardian_email),
    baptized: yesNo(d.baptized),
    parish_of_baptism: str(d.parish_of_baptism),
    first_holy_communion: yesNo(d.first_holy_communion),
    confirmation: yesNo(d.confirmation),
    emergency_name: str(d.emergency_name),
    emergency_relationship: str(d.emergency_relationship),
    emergency_phone: str(d.emergency_phone),
    medical_conditions: str(d.medical_conditions),
    allergies: str(d.allergies),
    activities: Array.isArray(d.activities) ? d.activities : [],
    other_text: str(d.other_text),
    special_talent: str(d.special_talent),
    photo_consent: d.photo_consent === 'agree' || d.photo_consent === 'disagree' ? d.photo_consent : '',
    declared_by: str(d.declared_by),
    declaration_date: isoDate(d.declaration_date)
  }
})

const formRef = ref<{ setServerErrors(f: Record<string, string>): void; releaseBusy(): void } | null>(null)
const error_ = ref('')
const rejectBusy = ref(false)

// E04 story 4.1 (REQ-04) — the header chip rides the same keyed fetch;
// refresh it whenever this screen decides a submission.
const { refresh: refreshPendingCount } = usePendingCount()

// E03-REQ-06/07 — approve: the reviewed payload (plus the chosen section)
// becomes the numbered member through the shared registry path.
async function onSubmit(payload: Record<string, unknown>) {
  error_.value = ''
  if (!sub.value) return
  try {
    const res = await $fetch<{ ok: boolean; memberId: number; displayNumber: string }>(
      `/api/submissions/${sub.value.id}/approve`,
      { method: 'POST', body: payload }
    )
    await refreshPendingCount()
    await navigateTo(`/members/${res.memberId}`)
  } catch (e: unknown) {
    formRef.value?.releaseBusy()
    const err = e as { statusCode?: number; data?: { errors?: Record<string, string> } }
    if (err?.data?.errors && Object.keys(err.data.errors).length > 0) {
      formRef.value?.setServerErrors(err.data.errors)
      error_.value = 'The form has errors — nothing was approved.'
    } else if (err?.statusCode === 409) {
      error_.value = 'This submission was already approved by another secretary.'
      await refresh()
      await refreshPendingCount()
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } else {
      error_.value = 'Could not approve the submission. Please try again.'
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }
}

// E03-REQ-09 — reject keeps the submission; the screen then shows the
// rejected banner and the form stays open for a later change of mind.
async function reject() {
  error_.value = ''
  if (!sub.value || rejectBusy.value) return
  rejectBusy.value = true
  try {
    await $fetch(`/api/submissions/${sub.value.id}/reject`, { method: 'POST' })
    await refresh()
    // Rejecting empties a pending row too — the chip must drop with it.
    await refreshPendingCount()
  } catch (e: unknown) {
    const err = e as { statusCode?: number }
    error_.value =
      err?.statusCode === 409
        ? 'This submission was already decided by another secretary.'
        : 'Could not reject the submission. Please try again.'
    await refresh()
    await refreshPendingCount()
  }
  rejectBusy.value = false
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

const fmtDateTime = (v: string | null | undefined): string =>
  v ? `${String(v).slice(0, 10)} ${String(v).slice(11, 16)}` : ''
</script>

<template>
  <div>
    <AppHeader />

    <main class="container">
      <p v-if="!sub" class="empty">
        {{ error && error.statusCode !== 404 ? 'Could not load this submission.' : 'Submission not found.' }}
      </p>

      <template v-else>
        <p class="back-line">
          <NuxtLink class="back-link" to="/submissions">‹ Back to Submissions</NuxtLink>
        </p>
        <div class="list-head">
          <div class="detail-head">
            <h1 class="page-title">Review registration</h1>
            <span class="num-pill">#{{ sub.id }}</span>
            <span
              class="badge"
              :class="
                sub.status === 'approved'
                  ? 'badge-active'
                  : sub.status === 'rejected'
                    ? 'badge-deleted'
                    : 'badge-pending'
              "
            >
              {{ sub.status === 'approved' ? 'Approved' : sub.status === 'rejected' ? 'Rejected' : 'Pending' }}
            </span>
            <span class="detail-number">Submitted {{ fmtDateTime(sub.submitted_at) }}</span>
          </div>
        </div>

        <!-- Already approved: read-only pointer to the member it produced. -->
        <template v-if="sub.status === 'approved'">
          <p class="banner banner-success">
            This submission is already approved.
          </p>
          <NuxtLink v-if="sub.member_id" class="btn btn-primary" :to="`/members/${sub.member_id}`">
            Open member
          </NuxtLink>
        </template>

        <template v-else>
          <!-- Rejected rows stay open and approvable (E03-REQ-10). -->
          <p v-if="sub.status === 'rejected'" class="banner banner-deleted">
            This submission was rejected{{ sub.decided_at ? ` on ${fmtDateTime(sub.decided_at)}` : '' }} —
            it can still be approved below.
          </p>

          <p v-if="error_" class="form-error" role="alert">{{ error_ }}</p>

          <!-- E03-REQ-05 — every submitted field, editable like the digitize
               review; seeded only after the fetch so the form seeds once. -->
          <MemberForm
            v-if="initial"
            ref="formRef"
            :initial="initial"
            submit-label="Approve registration"
            @submit="onSubmit"
          />

          <!-- Reject is for undecided rows only; a rejected row keeps just the
               approvable form (E03-REQ-10). -->
          <div v-if="sub.status === 'pending'" class="form-actions">
            <button class="btn btn-danger" type="button" :disabled="rejectBusy" @click="reject">
              {{ rejectBusy ? 'Rejecting…' : 'Reject submission' }}
            </button>
          </div>
        </template>
      </template>
    </main>
  </div>
</template>
