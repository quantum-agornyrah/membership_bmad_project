<script setup lang="ts">
import { ref } from 'vue'

interface MemberDetail {
  id: number
  number: number
  displayNumber: string
  deleted: boolean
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
  activities: Array<{ name: string; otherText: string | null }>
}

const route = useRoute()
// number (not String): matches how members/[id]/index.vue calls the API, and
// keeps Nitro's typed $fetch from narrowing this route's method to GET only
// (the PATCH/DELETE handlers are siblings the typed routes do not register).
const id = Number(route.params.id)
const { data: m, error: fetchError } = await useFetch<MemberDetail>(`/api/members/${id}`)

// Map the stored record to the form's string shape (E01-REQ-04 pre-fill):
// booleans → yes/no, ISO timestamps → YYYY-MM-DD, null → ''.
const str = (v: string | null | undefined): string => v ?? ''
const isoDate = (v: string | null | undefined): string => (v ? String(v).slice(0, 10) : '')
const yesNo = (v: boolean | null | undefined): '' | 'yes' | 'no' =>
  v === true ? 'yes' : v === false ? 'no' : ''

const initial = computed<Record<string, string | string[]> | null>(() => {
  const d = m.value
  if (!d) return null
  const other = d.activities.find((a) => a.name === 'Other')
  return {
    full_name: d.full_name,
    preferred_name: str(d.preferred_name),
    dob: isoDate(d.dob),
    age: d.age === null || d.age === undefined ? '' : String(d.age),
    gender: d.gender === 'Male' || d.gender === 'Female' ? d.gender : '',
    section: d.section,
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
    activities: d.activities.map((a) => a.name),
    other_text: other?.otherText ?? '',
    special_talent: str(d.special_talent),
    photo_consent: d.photo_consent === 'agree' || d.photo_consent === 'disagree' ? d.photo_consent : '',
    declared_by: d.declared_by,
    declaration_date: isoDate(d.declaration_date)
  }
})

const formRef = ref<{ setServerErrors(f: Record<string, string>): void; releaseBusy(): void } | null>(null)
const error = ref('')

async function onSubmit(payload: Record<string, unknown>) {
  error.value = ''
  try {
    await $fetch(`/api/members/${id}`, { method: 'PATCH', body: payload })
    await navigateTo(`/members/${id}`)
  } catch (e: unknown) {
    formRef.value?.releaseBusy()
    const err = e as { data?: { errors?: Record<string, string> } }
    if (err?.data?.errors && Object.keys(err.data.errors).length > 0) {
      formRef.value?.setServerErrors(err.data.errors)
      error.value = 'The form has errors — nothing was saved.'
    } else {
      error.value = 'Could not save the changes. Please try again.'
      // the banner is at the top of a long page — bring it to the secretary
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }
}
</script>

<template>
  <div>
    <AppHeader />

    <main class="container">
      <p v-if="!m" class="empty">
        {{ fetchError && fetchError.statusCode !== 404 ? 'Could not load this member.' : 'Member not found.' }}
      </p>

      <template v-else>
        <!-- Deleted members are frozen: restore (from the detail page) is the only fix path. -->
        <div v-if="m.deleted" class="card">
          <p class="banner banner-deleted">This member is deleted.</p>
          <p>Restore the member first to make changes.</p>
          <NuxtLink class="btn btn-primary" :to="`/members/${m.id}`">Open member</NuxtLink>
        </div>

        <template v-else>
          <div class="list-head">
            <h1 class="page-title">Edit member · {{ m.displayNumber }}</h1>
          </div>

          <p v-if="error" class="form-error" role="alert">{{ error }}</p>

          <MemberForm
            v-if="initial"
            ref="formRef"
            :initial="initial"
            submit-label="Save changes"
            @submit="onSubmit"
          />
        </template>
      </template>
    </main>
  </div>
</template>
