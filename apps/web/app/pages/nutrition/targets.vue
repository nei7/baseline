<script setup lang="ts">
import type { Schemas } from '@baseline/api-client'
import {
  ACTIVITY_LEVELS,
  type ActivityLevel,
  FRANKENFIELD_2005,
  GOALS,
  type Goal,
  MAX_RATE_PERCENT,
  MIFFLIN_1990,
  type NutritionTargets,
  PROTEIN_PER_KG,
  type TargetMethod,
  addDays,
  ageOn,
  findHabitTemplate,
  suggestTargets
} from '@baseline/shared'

/**
 * Daily targets: a starting point worked out from a few facts about the person, which they can
 * then change number by number. The page says what is a measured relationship, what is a
 * convention, and that none of it is a verdict.
 */
const { t } = useI18n()
const toast = useToast()
const session = useSessionStore()
const store = useNutritionStore()
const today = useTodayStore()
const api = useApi()

useHead({ title: () => `${t('nutrition.targets.title')} · ${t('app.name')}` })

const DEFAULT_RATE = 0.5
const profile = session.me?.profile ?? null

const facts = reactive({
  // The select has no value for "not chosen" other than leaving it out.
  sex: (profile?.sex ?? undefined) as 'female' | 'male' | undefined,
  ageYears: (profile?.birthDate ? ageOn(profile.birthDate, today.currentDate()) : null) as number | null,
  heightCm: (profile?.heightCm ?? null) as number | null,
  weightKg: null as number | null,
  activity: 'light' as ActivityLevel,
  goal: 'maintain' as Goal,
  ratePercent: DEFAULT_RATE,
  proteinPerKg: PROTEIN_PER_KG.default as number,
  measuredKcal: null as number | null
})

/** What four weeks of the diary and the scale say, next to what the equation says. */
const expenditure = ref<Schemas['Expenditure'] | null>(null)

/** The numbers that will be saved: the suggestion, until the person changes one. */
const numbers = reactive<{ kcal: number | null, proteinG: number | null, fatG: number | null, carbsG: number | null, fiberG: number | null }>({
  kcal: null,
  proteinG: null,
  fatG: null,
  carbsG: null,
  fiberG: null
})
/** A number was typed in by hand: the suggestion no longer replaces what is in the fields. */
const touched = ref(false)

/** Starts the form from targets set before: the facts they were worked out from, or the numbers alone. */
function startFrom(targets: NutritionTargets | null) {
  if (!targets) return
  const { kcal, proteinG, fatG, carbsG, fiberG, method } = targets
  // Keeping a pace of zero would leave the pace field empty when the goal is changed.
  if (method) Object.assign(facts, { ...method, ratePercent: method.ratePercent > 0 ? method.ratePercent : DEFAULT_RATE })
  Object.assign(numbers, { kcal, proteinG, fatG, carbsG, fiberG })
  touched.value = method === null
}

/** The form waits for what the server knows, so an answer cannot overwrite what is being typed. */
const ready = ref(false)

onMounted(async () => {
  const to = today.currentDate()
  try {
    startFrom((await unwrap(api.GET('/api/v1/nutrition/targets', { params: { query: { date: to } } }))).targets)
    // The latest weighing is the weight to start from.
    const weighings = (await unwrap(api.GET('/api/v1/measurements', { params: { query: { metric: 'weight', from: addDays(to, -120), to } } }))).items
    const latest = weighings.at(-1)
    expenditure.value = await unwrap(api.GET('/api/v1/nutrition/expenditure', { params: { query: { date: to } } }))
    if (latest) facts.weightKg = latest.value
  } catch {
    // Without a connection the form starts from what the device has.
    startFrom(store.day?.targets ?? null)
  } finally {
    ready.value = true
  }
})

const sexItems = computed(() => (['female', 'male'] as const).map(value => ({ label: t(`nutrition.targets.sex.${value}`), value })))
const activityItems = computed(() => ACTIVITY_LEVELS.map(value => ({ label: t(`nutrition.targets.activity.${value}`), value })))
const goalItems = computed(() => GOALS.map(value => ({ label: t(`nutrition.targets.goal.${value}`), value })))
const rateItems = computed(() => [0.25, 0.5, 0.75, 1].filter(rate => rate <= MAX_RATE_PERCENT[facts.goal]).map(value => ({ label: t('nutrition.targets.rateOption', { rate: formatDecimal(value) }), value })))
const proteinItems = computed(() => [1.6, 1.8, 2, 2.2].map(value => ({ label: t('nutrition.targets.proteinOption', { grams: formatDecimal(value, 1) }), value })))

watch(
  () => facts.goal,
  (goal) => {
    // A pace the new goal does not allow gives way to the fastest one it does.
    if (goal !== 'maintain' && facts.ratePercent > MAX_RATE_PERCENT[goal]) facts.ratePercent = MAX_RATE_PERCENT[goal]
  }
)

const method = computed<TargetMethod | null>(() => {
  const { sex, ageYears, heightCm, weightKg } = facts
  if (!sex || ageYears === null || heightCm === null || weightKg === null) return null
  if (ageYears < 14 || heightCm < 100 || weightKg < 30) return null
  return { sex, ageYears, heightCm, weightKg, activity: facts.activity, goal: facts.goal, ratePercent: facts.goal === 'maintain' ? 0 : facts.ratePercent, proteinPerKg: facts.proteinPerKg, measuredKcal: facts.measuredKcal }
})
const suggestion = computed(() => (method.value ? suggestTargets(method.value) : null))

function fill() {
  if (!suggestion.value) return
  const { kcal, proteinG, fatG, carbsG, fiberG } = suggestion.value
  Object.assign(numbers, { kcal, proteinG, fatG, carbsG, fiberG })
}

watch(suggestion, () => {
  if (!touched.value) fill()
})

function useSuggestion() {
  touched.value = false
  fill()
}

const saving = ref(false)
const fields = ['kcal', 'proteinG', 'fatG', 'carbsG', 'fiberG'] as const
/** The most each field takes: the limits of the contract, so a slip of the finger stops here. */
const limits = { kcal: 10_000, proteinG: 1000, fatG: 1000, carbsG: 2000, fiberG: 200 } as const

/** A target typed in below what the body uses at rest gets a calm note, not a refusal. */
const belowResting = computed(() => suggestion.value !== null && numbers.kcal !== null && numbers.kcal < suggestion.value.restingKcal)

async function save() {
  const { kcal, proteinG, fatG, carbsG, fiberG } = numbers
  if (kcal === null || proteinG === null || fatG === null || carbsG === null || fiberG === null || kcal < 800) {
    toast.add({ title: t('nutrition.targets.incomplete'), color: 'neutral', icon: 'i-lucide-pencil' })
    return
  }
  saving.value = true
  try {
    // The way the numbers were worked out is kept only while they are still the worked-out ones.
    await store.saveTargets({ kcal, proteinG, fatG, carbsG, fiberG, method: touched.value ? null : method.value })
    toast.add({ title: t('nutrition.targets.saved'), icon: 'i-lucide-check' })
    await navigateTo('/nutrition')
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}

const sources = [MIFFLIN_1990, FRANKENFIELD_2005, ...(findHabitTemplate('protein')?.sources.slice(0, 1) ?? [])]
</script>

<template>
  <div>
    <UButton
      to="/nutrition"
      :label="t('nutrition.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader
      :title="t('nutrition.targets.title')"
      :description="t('nutrition.targets.lead')"
    />

    <USkeleton
      v-if="!ready"
      class="h-96 rounded-lg"
    />
    <form
      v-else
      class="grid gap-6"
      novalidate
      @submit.prevent="save"
    >
      <UCard>
        <h2 class="font-medium text-highlighted">
          {{ t('nutrition.targets.about') }}
        </h2>
        <div class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <UFormField :label="t('nutrition.targets.sexLabel')">
            <USelect
              v-model="facts.sex"
              :items="sexItems"
              :placeholder="t('nutrition.targets.choose')"
              class="w-full"
            />
          </UFormField>
          <UFormField :label="t('nutrition.targets.age')">
            <NumberField
              v-model="facts.ageYears"
              integer
              :max="110"
              :label="t('nutrition.targets.age')"
            />
          </UFormField>
          <UFormField :label="t('nutrition.targets.height')">
            <NumberField
              v-model="facts.heightCm"
              :max="250"
              :label="t('nutrition.targets.height')"
            />
          </UFormField>
          <UFormField :label="t('nutrition.targets.weight')">
            <NumberField
              v-model="facts.weightKg"
              :max="400"
              :label="t('nutrition.targets.weight')"
            />
          </UFormField>
        </div>
        <div class="mt-4 grid gap-4 sm:grid-cols-2">
          <UFormField :label="t('nutrition.targets.activityLabel')">
            <USelect
              v-model="facts.activity"
              :items="activityItems"
              class="w-full"
            />
          </UFormField>
          <UFormField :label="t('nutrition.targets.goalLabel')">
            <USelect
              v-model="facts.goal"
              :items="goalItems"
              class="w-full"
            />
          </UFormField>
          <UFormField
            v-if="facts.goal !== 'maintain'"
            :label="t('nutrition.targets.rateLabel')"
            :help="t('nutrition.targets.rateHelp')"
          >
            <USelect
              v-model="facts.ratePercent"
              :items="rateItems"
              class="w-full"
            />
          </UFormField>
          <UFormField :label="t('nutrition.targets.proteinLabel')">
            <USelect
              v-model="facts.proteinPerKg"
              :items="proteinItems"
              class="w-full"
            />
          </UFormField>
        </div>
      </UCard>

      <UCard
        v-if="expenditure"
        as="section"
        :aria-label="t('nutrition.targets.measured.title')"
      >
        <h2 class="font-medium text-highlighted">
          {{ t('nutrition.targets.measured.title') }}
        </h2>
        <p
          v-if="expenditure.kcal === null"
          class="mt-1 text-sm text-muted"
        >
          {{ t('nutrition.targets.measured.missing', { days: expenditure.diaryDays, weighings: expenditure.weighings }) }}
        </p>
        <template v-else>
          <p class="mt-1 text-default tabular-nums">
            {{ t('nutrition.targets.measured.result', { kcal: expenditure.kcal }) }}
          </p>
          <p class="mt-1 text-sm text-muted tabular-nums">
            {{ t('nutrition.targets.measured.basis', { eaten: expenditure.eatenKcal ?? 0, days: expenditure.diaryDays, pace: formatDecimal(expenditure.perWeekKg) }) }}
          </p>
          <USwitch
            class="mt-3"
            :model-value="facts.measuredKcal !== null"
            :label="t('nutrition.targets.measured.use')"
            :description="t('nutrition.targets.measured.useHelp')"
            @update:model-value="facts.measuredKcal = $event ? (expenditure?.kcal ?? null) : null"
          />
        </template>
      </UCard>

      <UCard>
        <div class="flex items-center justify-between gap-3">
          <h2 class="font-medium text-highlighted">
            {{ t('nutrition.targets.numbers') }}
          </h2>
          <UButton
            v-if="touched && suggestion"
            :label="t('nutrition.targets.useSuggestion')"
            color="neutral"
            variant="link"
            size="sm"
            @click="useSuggestion"
          />
        </div>
        <p
          v-if="suggestion"
          class="mt-1 text-sm text-muted"
        >
          {{ t('nutrition.targets.basis', { resting: suggestion.restingKcal, maintenance: suggestion.maintenanceKcal }) }}
          <template v-if="suggestion.raisedToResting">
            {{ t('nutrition.targets.raised') }}
          </template>
        </p>
        <p
          v-else
          class="mt-1 text-sm text-muted"
        >
          {{ t('nutrition.targets.fillIn') }}
        </p>
        <div class="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-5">
          <UFormField
            v-for="field in fields"
            :key="field"
            :label="t(`nutrition.targets.fields.${field}`)"
          >
            <NumberField
              v-model="numbers[field]"
              integer
              :max="limits[field]"
              :label="t(`nutrition.targets.fields.${field}`)"
              @update:model-value="touched = true"
            />
          </UFormField>
        </div>
        <UAlert
          v-if="belowResting && suggestion"
          color="neutral"
          variant="subtle"
          icon="i-lucide-info"
          :title="t('nutrition.targets.belowResting', { resting: suggestion.restingKcal })"
          class="mt-4"
        />
        <UButton
          type="submit"
          :label="t('nutrition.targets.save')"
          :loading="saving"
          size="lg"
          class="mt-5"
        />
      </UCard>

      <div class="grid gap-2 text-sm text-muted">
        <p>{{ t('nutrition.targets.honest') }}</p>
        <p>{{ t('nutrition.targets.protein') }}</p>
        <p>{{ t('nutrition.targets.conventions') }}</p>
        <p>{{ t('nutrition.targets.startingPoint') }}</p>
        <ul class="grid gap-1">
          <li
            v-for="source in sources"
            :key="source.url"
          >
            <a
              :href="source.url"
              target="_blank"
              rel="noopener noreferrer"
              class="underline decoration-1 underline-offset-2"
            >{{ source.citation }}</a>
          </li>
        </ul>
      </div>
    </form>
  </div>
</template>
