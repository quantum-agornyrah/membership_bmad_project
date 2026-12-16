<script setup lang="ts">
import { computed, nextTick, reactive } from 'vue'
import type { Ref } from 'vue'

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

interface FormState {
  // A. Member's Information
  full_name: string
  preferred_name: string
  dob: string
  age: string
  gender: '' | 'Male' | 'Female'
  section: string
  class_school: string
  member_phone: string
  home_address: string
  ghana_post_address: string
  // B. Parent / Guardian Information
  guardian_name: string
  guardian_relationship: string
  guardian_phone: string
  guardian_alt_phone: string
  guardian_email: string
  // C. Religious Information
  baptized: '' | 'yes' | 'no'
  parish_of_baptism: string
  first_holy_communion: '' | 'yes' | 'no'
  confirmation: '' | 'yes' | 'no'
  // D. Emergency Contact
  emergency_name: string
  emergency_relationship: string
  emergency_phone: string
  // E. Medical Information
  medical_conditions: string
  allergies: string
  // F. Activities of Interest
  activities: string[]
  other_text: string
  special_talent: string
  // G. Photo Consent
  photo_consent: '' | 'agree' | 'disagree'
  // H. Declaration
  declared_by: string
  declaration_date: string
}

const props = withDefaults(
  defineProps<{
    /** Pre-fill for edit: keys as in FormState, all values strings / string[]. */
    initial?: Record<string, string | string[]> | null
    /** Label of the submit button; defaults to the add-form wording. */
    submitLabel?: string
    /** Public /join (E03-REQ-02): skip the section radios and their check — the secretary assigns it. */
    hideSection?: boolean
    /**
     * E04 story 4.3 (E04-REQ-11): the public /join hides the whole H declaration —
     * no signature pad, no typed name. The four secretary forms keep it and swap
     * the old typed input for the finger-drawn SignaturePad.
     */
    hideDeclaration?: boolean
    /** Where Cancel links; the public page must not link back into the app. */
    cancelTo?: string
  }>(),
  { initial: null, submitLabel: 'Save member', hideSection: false, hideDeclaration: false, cancelTo: '/' }
)

const emptyForm = (): FormState => ({
  full_name: '',
  preferred_name: '',
  dob: '',
  age: '',
  gender: '',
  section: '',
  class_school: '',
  member_phone: '',
  home_address: '',
  ghana_post_address: '',
  guardian_name: '',
  guardian_relationship: '',
  guardian_phone: '',
  guardian_alt_phone: '',
  guardian_email: '',
  baptized: '',
  parish_of_baptism: '',
  first_holy_communion: '',
  confirmation: '',
  emergency_name: '',
  emergency_relationship: '',
  emergency_phone: '',
  medical_conditions: '',
  allergies: '',
  activities: [],
  other_text: '',
  special_talent: '',
  photo_consent: '',
  declared_by: '',
  declaration_date: ''
})

const form = reactive<FormState>(emptyForm())

// Edit mode: seed the form from the record the parent page mapped. Only
// known FormState keys are applied, and the empty form is the fallback.
if (props.initial) {
  const seed = emptyForm() as unknown as Record<string, string | string[]>
  for (const key of Object.keys(seed)) {
    if (key in props.initial) seed[key] = props.initial[key] as string | string[]
  }
  Object.assign(form, seed)
}

/* dd/mm/yyyy date entry (owner ask, Dec 2026): secretary and public users
   fill paper forms as 14/05/2012, so both date fields take that shape and
   auto-slash while typing. The payload and the database keep the ISO
   (yyyy-mm-dd) strings the server has always stored — only the input
   presentation changes. A valid date of birth also fills Age automatically
   (the field stays editable for manual corrections). */
function dmyToIso(d: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d.trim())
  if (!m) return null
  const dd = Number(m[1])
  const mm = Number(m[2])
  const yyyy = Number(m[3])
  if (yyyy < 1900 || yyyy > new Date().getFullYear()) return null
  const t = new Date(Date.UTC(yyyy, mm - 1, dd))
  if (t.getUTCFullYear() !== yyyy || t.getUTCMonth() !== mm - 1 || t.getUTCDate() !== dd) return null
  return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`
}

const isoToDmy = (iso: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '')
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

function ageFromIso(iso: string): number | null {
  const b = new Date(`${iso}T00:00:00Z`)
  if (Number.isNaN(b.getTime())) return null
  const now = new Date()
  let a = now.getUTCFullYear() - b.getUTCFullYear()
  const dm = now.getUTCMonth() - b.getUTCMonth()
  if (dm < 0 || (dm === 0 && now.getUTCDate() < b.getUTCDate())) a -= 1
  return a >= 0 ? a : null
}

// Keeps the typed text, inserts the slashes, and pushes a complete valid
// date into the ISO slot (empty text clears it; half-typed text keeps the
// last value out — the submit validator refuses unfinished dates).
function applyDmyInput(ev: Event, text: Ref<string>, apply: (iso: string) => void) {
  const el = ev.target as HTMLInputElement
  const digits = el.value.replace(/\D/g, '').slice(0, 8)
  const t =
    digits.length > 4
      ? `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
      : digits.length > 2
        ? `${digits.slice(0, 2)}/${digits.slice(2)}`
        : digits
  text.value = t
  el.value = t
  if (t === '') apply('')
  else {
    const iso = dmyToIso(t)
    if (iso !== null) apply(iso)
  }
}

const dobText = ref(isoToDmy(form.dob))
const declText = ref(isoToDmy(form.declaration_date))

function onDobInput(ev: Event) {
  applyDmyInput(ev, dobText, (iso) => {
    form.dob = iso
    if (iso) {
      const a = ageFromIso(iso)
      if (a !== null) form.age = String(a)
    }
  })
}

function onDeclInput(ev: Event) {
  applyDmyInput(ev, declText, (iso) => {
    form.declaration_date = iso
  })
}

/* Calendar icon (owner ask, Dec 2026): a button inside each date field opens
   the browser's NATIVE month picker through a hidden <input type="date">.
   The picked date flows back into the dd/mm/yyyy text (and the age
   auto-fill) exactly as typed input does. showPicker() is guarded: browsers
   without it simply render no button, so typing stays the fallback. */
const supportsPicker = ref(false)
const dobPicker = ref<HTMLInputElement | null>(null)
const declPicker = ref<HTMLInputElement | null>(null)

onMounted(() => {
  try {
    const probe = document.createElement('input')
    probe.type = 'date'
    supportsPicker.value = typeof probe.showPicker === 'function'
  } catch {
    supportsPicker.value = false
  }
})

// Opens the picker on the already-filled date, so it shows the right month.
function openPicker(el: HTMLInputElement | null, iso: string): void {
  if (!el) return
  try {
    if (iso) el.value = iso
    el.showPicker()
  } catch {
    /* needs a user gesture or was blocked — the text field still works */
  }
}

const todayIso = new Date().toISOString().slice(0, 10)

function onDobPick(ev: Event) {
  const iso = (ev.target as HTMLInputElement).value
  dobText.value = isoToDmy(iso)
  form.dob = iso
  if (iso) {
    const a = ageFromIso(iso)
    if (a !== null) form.age = String(a)
  }
}

function onDeclPick(ev: Event) {
  const iso = (ev.target as HTMLInputElement).value
  declText.value = isoToDmy(iso)
  form.declaration_date = iso
}

const errors = reactive<Record<string, string>>({})
const busy = ref(false)

// E04 story 4.3 — the finger-drawn pad replaces the typed signature input on
// the four secretary forms; join (hideDeclaration) renders no pad at all.
interface SignaturePadApi {
  isEmpty(): boolean
  toDataURL(type?: string): string
  clear(): void
  flash(): void
}
const padRef = ref<SignaturePadApi | null>(null)

const emit = defineEmits<{
  (e: 'submit', payload: Record<string, unknown>): void
}>()

const otherChecked = computed(() => form.activities.includes('Other'))

// Failed saves must be visible where the secretary is standing (bottom of a
// long form, usually on a phone): scroll the first red note into view.
function scrollToFirstError() {
  nextTick(() => {
    document
      .querySelector('.member-form .field-error')
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  })
}

function toggleActivity(name: string, checked: boolean) {
  if (checked) {
    if (!form.activities.includes(name)) form.activities.push(name)
  } else {
    form.activities = form.activities.filter((a) => a !== name)
  }
}

const trinary = (v: '' | 'yes' | 'no'): boolean | null =>
  v === 'yes' ? true : v === 'no' ? false : null

function buildPayload(): Record<string, unknown> {
  const ageNum = form.age.trim() === '' ? null : Number(form.age)
  const payload: Record<string, unknown> = {
    full_name: form.full_name,
    preferred_name: form.preferred_name,
    dob: form.dob,
    age: ageNum,
    gender: form.gender,
    section: form.section,
    class_school: form.class_school,
    member_phone: form.member_phone,
    home_address: form.home_address,
    ghana_post_address: form.ghana_post_address,
    guardian_name: form.guardian_name,
    guardian_relationship: form.guardian_relationship,
    guardian_phone: form.guardian_phone,
    guardian_alt_phone: form.guardian_alt_phone,
    guardian_email: form.guardian_email,
    baptized: trinary(form.baptized),
    parish_of_baptism: form.parish_of_baptism,
    first_holy_communion: trinary(form.first_holy_communion),
    confirmation: trinary(form.confirmation),
    emergency_name: form.emergency_name,
    emergency_relationship: form.emergency_relationship,
    emergency_phone: form.emergency_phone,
    medical_conditions: form.medical_conditions,
    allergies: form.allergies,
    activities: [...form.activities],
    other_text: form.other_text,
    special_talent: form.special_talent,
    photo_consent: form.photo_consent,
    declared_by: form.declared_by,
    declaration_date: form.declaration_date
  }

  // E04 story 4.3 — ship the drawing as a PNG dataURL when there is one; the
  // server decodes it to bytea and derives `declared_by` from the signed-in
  // secretary. The typed `declared_by` above is the compatibility lane (edit
  // pre-fill / legacy text); the server overwrites it whenever a drawing lands.
  if (padRef.value && !padRef.value.isEmpty()) {
    payload.signature = padRef.value.toDataURL('image/png')
  }

  return payload
}

function submit() {
  const e: Record<string, string> = {}
  if (!form.full_name.trim()) e.full_name = 'Full name is required.'
  if (!props.hideSection && !form.section) e.section = 'Choose a section.'
  if (form.age.trim() !== '' && (!Number.isInteger(Number(form.age)) || Number(form.age) <= 0)) {
    e.age = 'Age must be a whole number.'
  }
  // Half-typed dates must never slide through as blank (owner dd/mm/yyyy ask).
  if (dobText.value.trim() !== '' && dmyToIso(dobText.value) === null) {
    e.dob = 'Enter a real date of birth in dd/mm/yyyy, e.g. 14/05/2012.'
  }
  if (declText.value.trim() !== '' && dmyToIso(declText.value) === null) {
    e.declaration_date = 'Enter the date in dd/mm/yyyy, e.g. 16/12/2026.'
  }
  if (otherChecked.value && !form.other_text.trim()) {
    e.other_text = 'Enter what the member is interested in.'
  }
  // E04 story 4.3 — the four secretary forms (pad present) require a drawing;
  // join (hideDeclaration) has no declaration at all so it is never gated here.
  if (!props.hideDeclaration && padRef.value && padRef.value.isEmpty()) {
    e.declared_by = 'Draw the signature before saving.'
  }
  Object.keys(errors).forEach((k) => delete errors[k])
  Object.assign(errors, e)
  if (Object.keys(e).length > 0) {
    // EXPERIENCE.md: the empty pad flashes its border red when it blocks a save.
    if (e.declared_by) padRef.value?.flash()
    scrollToFirstError()
    return
  }

  busy.value = true
  emit('submit', buildPayload())
}

// Start of any stroke clears a lingering pad error (client-side or a
// server-rejected drawing that the secretary is now redrawing over).
function clearSignatureError() {
  if (errors.declared_by) delete errors.declared_by
  if (errors.signature) delete errors.signature
}

// Called by the parent after the API call fails with server-side validation errors.
defineExpose({
  setServerErrors(fields: Record<string, string>) {
    Object.keys(errors).forEach((k) => delete errors[k])
    Object.assign(errors, fields)
    // A rejected drawing (server forgery check) shows at the pad too.
    if (fields.signature) padRef.value?.flash()
    scrollToFirstError()
  },
  releaseBusy() {
    busy.value = false
  }
})
</script>

<template>
  <form class="member-form" @submit.prevent="submit">
    <!-- Registry wording, secretaries only: the public form (hide-section)
         must not hint at form numbers. -->
    <p v-if="!hideSection" class="form-note">
      Form No. and Date of registration are assigned automatically when the form is saved.
    </p>

    <!-- A. Member's Information -->
    <section class="card">
      <h3 class="section-title">A. Member's Information</h3>
      <div class="field-grid">
        <div class="field">
          <label for="f-full-name">Full name (surname first) *</label>
          <input id="f-full-name" v-model="form.full_name" type="text" />
          <span v-if="errors.full_name" class="hint field-error">{{ errors.full_name }}</span>
        </div>
        <div class="field">
          <label for="f-preferred-name">Christian / preferred name</label>
          <input id="f-preferred-name" v-model="form.preferred_name" type="text" />
        </div>
        <div class="field">
          <label for="f-dob">Date of birth</label>
          <div class="date-field">
            <input
              id="f-dob"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              placeholder="dd/mm/yyyy"
              :value="dobText"
              @input="onDobInput"
            />
            <template v-if="supportsPicker">
              <input
                ref="dobPicker"
                type="date"
                class="picker-src"
                tabindex="-1"
                aria-hidden="true"
                min="1900-01-01"
                :max="todayIso"
                @change="onDobPick"
              />
              <button
                class="date-cal-btn"
                type="button"
                aria-label="Choose date of birth from a calendar"
                @click="openPicker(dobPicker, dmyToIso(dobText) ?? '')"
              >
                <!-- lucide calendar -->
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  aria-hidden="true"
                >
                  <rect x="3" y="4.5" width="18" height="17" rx="2.5" />
                  <path d="M8 2.5v4M16 2.5v4M3 9.5h18" />
                </svg>
              </button>
            </template>
          </div>
          <span v-if="errors.dob" class="hint field-error">{{ errors.dob }}</span>
          <span v-else class="hint">dd/mm/yyyy, e.g. 14/05/2012 — Age fills in automatically.</span>
        </div>
        <div class="field">
          <label for="f-age">Age</label>
          <!-- v-model on type="number" writes a NUMBER into form.age, which
               crashed every save with an age filled ("form.age.trim is not a
               function", found on the deployed site 2026-12-11). This binding
               keeps the string FormState declares while the browser still
               shows the numeric keypad. -->
          <input
            id="f-age"
            type="number"
            min="0"
            max="120"
            :value="form.age"
            @input="form.age = ($event.target as HTMLInputElement).value"
          />
          <span v-if="errors.age" class="hint field-error">{{ errors.age }}</span>
          <span v-else class="hint">From the date of birth — correct it if needed.</span>
        </div>
        <div class="field">
          <label>Gender</label>
          <div class="radio-row">
            <label><input v-model="form.gender" type="radio" value="Male" /> Male</label>
            <label><input v-model="form.gender" type="radio" value="Female" /> Female</label>
          </div>
          <span v-if="errors.gender" class="hint field-error">{{ errors.gender }}</span>
        </div>
        <!-- E03-REQ-02: not shown on the public /join form (hide-section) —
             a secretary assigns the section when they approve the submission. -->
        <div v-if="!hideSection" class="field field-full">
          <label>Section *</label>
          <div class="radio-row">
            <label v-for="s in SECTIONS" :key="s">
              <input v-model="form.section" type="radio" :value="s" /> {{ s }}
            </label>
          </div>
          <span v-if="errors.section" class="hint field-error">{{ errors.section }}</span>
        </div>
        <div class="field">
          <label for="f-class">Class / school (or occupation)</label>
          <input id="f-class" v-model="form.class_school" type="text" />
        </div>
        <div class="field">
          <label for="f-member-phone">Member's phone (18+)</label>
          <input id="f-member-phone" v-model="form.member_phone" type="tel" />
        </div>
        <div class="field">
          <label for="f-home">Home address</label>
          <input id="f-home" v-model="form.home_address" type="text" />
        </div>
        <div class="field">
          <label for="f-ghana-post">GhanaPost digital address</label>
          <input id="f-ghana-post" v-model="form.ghana_post_address" type="text" />
        </div>
      </div>
    </section>

    <!-- B. Parent / Guardian Information -->
    <section class="card">
      <h3 class="section-title">B. Parent / Guardian Information</h3>
      <div class="field-grid">
        <div class="field">
          <label for="f-guardian-name">Name of parent / guardian</label>
          <input id="f-guardian-name" v-model="form.guardian_name" type="text" />
        </div>
        <div class="field">
          <label for="f-guardian-rel">Relationship to member</label>
          <input id="f-guardian-rel" v-model="form.guardian_relationship" type="text" />
        </div>
        <div class="field">
          <label for="f-guardian-phone">Phone number</label>
          <input id="f-guardian-phone" v-model="form.guardian_phone" type="tel" />
        </div>
        <div class="field">
          <label for="f-guardian-alt">Alternative phone</label>
          <input id="f-guardian-alt" v-model="form.guardian_alt_phone" type="tel" />
        </div>
        <div class="field">
          <label for="f-guardian-email">Email (optional)</label>
          <input id="f-guardian-email" v-model="form.guardian_email" type="email" />
        </div>
      </div>
    </section>

    <!-- C. Religious Information -->
    <section class="card">
      <h3 class="section-title">C. Religious Information</h3>
      <div class="field-grid">
        <div class="field">
          <label>Baptized</label>
          <div class="radio-row">
            <label><input v-model="form.baptized" type="radio" value="yes" /> Yes</label>
            <label><input v-model="form.baptized" type="radio" value="no" /> No</label>
          </div>
        </div>
        <div class="field">
          <label for="f-parish">Parish of baptism</label>
          <input id="f-parish" v-model="form.parish_of_baptism" type="text" />
        </div>
        <div class="field">
          <label>First Holy Communion</label>
          <div class="radio-row">
            <label><input v-model="form.first_holy_communion" type="radio" value="yes" /> Yes</label>
            <label><input v-model="form.first_holy_communion" type="radio" value="no" /> No</label>
          </div>
        </div>
        <div class="field">
          <label>Confirmation</label>
          <div class="radio-row">
            <label><input v-model="form.confirmation" type="radio" value="yes" /> Yes</label>
            <label><input v-model="form.confirmation" type="radio" value="no" /> No</label>
          </div>
        </div>
      </div>
    </section>

    <!-- D. Emergency Contact -->
    <section class="card">
      <h3 class="section-title">D. Emergency Contact <span class="hint">(other than parent / guardian if possible)</span></h3>
      <div class="field-grid">
        <div class="field">
          <label for="f-emerg-name">Name</label>
          <input id="f-emerg-name" v-model="form.emergency_name" type="text" />
        </div>
        <div class="field">
          <label for="f-emerg-rel">Relationship</label>
          <input id="f-emerg-rel" v-model="form.emergency_relationship" type="text" />
        </div>
        <div class="field">
          <label for="f-emerg-phone">Phone number</label>
          <input id="f-emerg-phone" v-model="form.emergency_phone" type="tel" />
        </div>
      </div>
    </section>

    <!-- E. Medical Information -->
    <section class="card">
      <h3 class="section-title">E. Medical Information</h3>
      <div class="field-grid">
        <div class="field field-full">
          <label for="f-medical">Medical condition(s)</label>
          <input id="f-medical" v-model="form.medical_conditions" type="text" />
        </div>
        <div class="field field-full">
          <label for="f-allergies">Allergies (if any)</label>
          <input id="f-allergies" v-model="form.allergies" type="text" />
        </div>
      </div>
    </section>

    <!-- F. Activities of Interest -->
    <section class="card">
      <h3 class="section-title">F. Activities of Interest <span class="hint">(tick all that apply)</span></h3>
      <div class="check-grid">
        <label v-for="a in ACTIVITIES" :key="a">
          <input
            type="checkbox"
            :checked="form.activities.includes(a)"
            @change="toggleActivity(a, ($event.target as HTMLInputElement).checked)"
          />
          {{ a }}
        </label>
      </div>
      <span v-if="errors.activities" class="hint field-error">{{ errors.activities }}</span>
      <div v-if="otherChecked" class="other-box">
        <div class="field">
          <label for="f-other">Other</label>
          <input id="f-other" v-model="form.other_text" type="text" />
          <span v-if="errors.other_text" class="hint field-error">{{ errors.other_text }}</span>
        </div>
      </div>
      <div class="field-grid" style="margin-top: 12px">
        <div class="field field-full">
          <label for="f-talent">Special talent or skill</label>
          <input id="f-talent" v-model="form.special_talent" type="text" />
        </div>
      </div>
    </section>

    <!-- G. Photo Consent -->
    <section class="card">
      <h3 class="section-title">G. Photo Consent</h3>
      <p class="declaration-text">
        Photographs of the member taken at CYO events may be used on parish notice boards and social media.
      </p>
      <div class="radio-row">
        <label><input v-model="form.photo_consent" type="radio" value="agree" /> I agree</label>
        <label><input v-model="form.photo_consent" type="radio" value="disagree" /> I do not agree</label>
      </div>
      <span v-if="errors.photo_consent" class="hint field-error">{{ errors.photo_consent }}</span>
    </section>

    <!-- Section H (declaration) — E04 story 4.3: the public /join page shows
         no declaration at all (hideDeclaration); the four secretary forms keep
         it, with the finger-drawn pad in place of the old text input. -->
    <section v-if="!hideDeclaration" class="card">
      <h3 class="section-title">H. Declaration</h3>
      <p class="declaration-text">
        I, the undersigned parent/guardian (or member, if 18 and above), give permission for the member to
        take part in the activities of the Catholic Youth Organization (CYO). I agree to support the rules
        and regulations of the organization and the guidance of the parish priest and CYO officers.
      </p>
      <div class="field-grid">
        <div class="field field-full">
          <label id="f-signature-label">Signature *</label>
          <SignaturePad ref="padRef" labelled-by="f-signature-label" @stroke="clearSignatureError" />
          <span v-if="errors.declared_by || errors.signature" class="hint field-error">
            {{ errors.declared_by || errors.signature }}
          </span>
        </div>
        <div class="field">
          <label for="f-decl-date">Date</label>
          <div class="date-field">
            <input
              id="f-decl-date"
              type="text"
              inputmode="numeric"
              autocomplete="off"
              placeholder="dd/mm/yyyy"
              :value="declText"
              @input="onDeclInput"
            />
            <template v-if="supportsPicker">
              <input
                ref="declPicker"
                type="date"
                class="picker-src"
                tabindex="-1"
                aria-hidden="true"
                :max="todayIso"
                @change="onDeclPick"
              />
              <button
                class="date-cal-btn"
                type="button"
                aria-label="Choose declaration date from a calendar"
                @click="openPicker(declPicker, dmyToIso(declText) ?? '')"
              >
                <!-- lucide calendar -->
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.8"
                  aria-hidden="true"
                >
                  <rect x="3" y="4.5" width="18" height="17" rx="2.5" />
                  <path d="M8 2.5v4M16 2.5v4M3 9.5h18" />
                </svg>
              </button>
            </template>
          </div>
          <span v-if="errors.declaration_date" class="hint field-error">
            {{ errors.declaration_date }}
          </span>
          <span v-else class="hint">dd/mm/yyyy, e.g. 16/12/2026.</span>
        </div>
      </div>
    </section>

    <div class="form-actions">
      <button class="btn btn-primary" type="submit" :disabled="busy">
        {{ busy ? 'Saving…' : submitLabel }}
      </button>
      <NuxtLink
        class="btn btn-plain"
        :to="cancelTo"
      >
        Cancel
      </NuxtLink>
    </div>
  </form>
</template>
