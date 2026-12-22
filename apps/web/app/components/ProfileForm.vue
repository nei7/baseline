<script setup lang="ts">
import { NES_2013, OWN_HIGHEST_RANGE, type Profile, ProfileSchema } from '@baseline/shared'
import type { FormError } from '@nuxt/ui'

/**
 * The profile, for onboarding and for settings. The fields hold what the person typed; the
 * profile is built from them on every check, so the form validates exactly what will be sent.
 */
const props = defineProps<{
  initial?: Profile | null
  /** Used when there is no profile yet. */
  suggestedName?: string
  submitLabel: string
  loading?: boolean
}>()

const emit = defineEmits<{ submit: [profile: Profile] }>()

const { t } = useI18n()

const UNSET = 'unset'

const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const timeZones = Intl.supportedValuesOf('timeZone')

const state = reactive({
  displayName: props.initial?.displayName ?? props.suggestedName ?? '',
  timeZone: props.initial?.timeZone ?? browserTimeZone,
  // People who are up after midnight are the reason this setting exists, so it starts at 3.
  dayStartHour: props.initial?.dayStartHour ?? 3,
  sex: props.initial?.sex ?? UNSET,
  birthDate: props.initial?.birthDate ?? '',
  heightCm: formatDecimal(props.initial?.heightCm),
  maxHeartRate: formatDecimal(props.initial?.maxHeartRate)
})

const dayStartItems = computed(() => [0, 1, 2, 3, 4, 5, 6].map(hour => ({ label: t('profile.dayStartOption', { hour }), value: hour })))

const sexItems = computed(() => [
  { label: t('profile.sexUnset'), value: UNSET },
  { label: t('profile.sexFemale'), value: 'female' },
  { label: t('profile.sexMale'), value: 'male' }
])

function candidate() {
  return {
    displayName: state.displayName,
    locale: props.initial?.locale ?? 'pl',
    timeZone: state.timeZone,
    dayStartHour: state.dayStartHour,
    sex: state.sex === UNSET ? null : state.sex,
    birthDate: state.birthDate === '' ? null : state.birthDate,
    heightCm: parseDecimal(state.heightCm),
    // An empty field is sent as null and clears it: left out, the server would keep what it has.
    maxHeartRate: parseDecimal(state.maxHeartRate)
  }
}

function validate(): FormError[] {
  const parsed = ProfileSchema.safeParse(candidate())
  if (parsed.success) return []
  return parsed.error.issues.map((issue) => {
    const name = issue.path.map(String).join('.')
    // The schema's own words for this one speak of types, so the field says what to type instead.
    return { name, message: name === 'maxHeartRate' ? t('profile.maxHeartRateWrong', OWN_HIGHEST_RANGE) : issue.message }
  })
}

function onSubmit() {
  const parsed = ProfileSchema.safeParse(candidate())
  if (parsed.success) emit('submit', parsed.data)
}
</script>

<template>
  <UForm
    :state="state"
    :validate="validate"
    class="grid gap-5"
    @submit="onSubmit"
  >
    <UFormField
      name="displayName"
      :label="t('profile.displayName')"
      :help="t('profile.displayNameHint')"
      required
    >
      <UInput
        v-model="state.displayName"
        autocomplete="given-name"
        class="w-full"
      />
    </UFormField>

    <UFormField
      name="timeZone"
      :label="t('profile.timeZone')"
      :help="t('profile.timeZoneHint')"
      required
    >
      <USelectMenu
        v-model="state.timeZone"
        :items="timeZones"
        virtualize
        class="w-full"
      />
    </UFormField>

    <UFormField
      name="dayStartHour"
      :label="t('profile.dayStartHour')"
      :help="t('profile.dayStartHourHint')"
      required
    >
      <USelect
        v-model="state.dayStartHour"
        :items="dayStartItems"
        class="w-full"
      />
    </UFormField>

    <fieldset class="grid gap-5 rounded-lg border border-default p-4">
      <legend class="px-1 text-sm font-medium text-highlighted">
        {{ t('profile.body') }}
        <span class="font-normal text-muted">({{ t('common.optional') }})</span>
      </legend>
      <p class="-mt-2 text-sm text-muted">
        {{ t('profile.bodyHint') }}
      </p>

      <div class="grid gap-5 sm:grid-cols-3">
        <UFormField
          name="sex"
          :label="t('profile.sex')"
        >
          <USelect
            v-model="state.sex"
            :items="sexItems"
            class="w-full"
          />
        </UFormField>

        <UFormField
          name="birthDate"
          :label="t('profile.birthDate')"
        >
          <UInput
            v-model="state.birthDate"
            type="date"
            autocomplete="bday"
            class="w-full"
          />
        </UFormField>

        <UFormField
          name="heightCm"
          :label="t('profile.heightCm')"
        >
          <UInput
            v-model="state.heightCm"
            inputmode="decimal"
            autocomplete="off"
            class="w-full"
          >
            <template #trailing>
              <span class="text-sm text-muted">{{ t('profile.heightUnit') }}</span>
            </template>
          </UInput>
        </UFormField>
      </div>

      <UFormField
        name="maxHeartRate"
        :label="t('profile.maxHeartRate')"
      >
        <UInput
          v-model="state.maxHeartRate"
          inputmode="numeric"
          autocomplete="off"
          class="w-full sm:w-1/3"
        >
          <template #trailing>
            <span class="text-sm text-muted">{{ t('profile.maxHeartRateUnit') }}</span>
          </template>
        </UInput>
        <template #help>
          {{ t('profile.maxHeartRateHint') }}
          <a
            :href="NES_2013.url"
            target="_blank"
            rel="noopener noreferrer"
            class="underline decoration-1 underline-offset-2"
          >{{ t('profile.maxHeartRateSource') }}</a>
        </template>
      </UFormField>
    </fieldset>

    <div>
      <UButton
        type="submit"
        :label="submitLabel"
        :loading="loading"
        size="lg"
      />
    </div>
  </UForm>
</template>
