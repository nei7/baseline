<script setup lang="ts">
import { type ExerciseInput, type ExerciseProgress, RECORD_KINDS, findStall } from '@baseline/shared'
import type { ChartSeries } from '~/components/LineChart.vue'

/** One exercise: how it is done, which muscles it uses, how it went over time, its bests, and the latest sessions. */
const { t, d } = useI18n()
const route = useRoute()
const toast = useToast()
const store = useTrainingStore()
const today = useTodayStore()
const api = useApi()
const phone = useMediaQuery('(max-width: 639px)')

const id = computed(() => String(route.params.id))
const progress = ref<ExerciseProgress | null>(null)
const errorKey = ref<string | null>(null)

const exercise = computed(() => progress.value?.exercise ?? store.exerciseById.get(id.value) ?? null)

useHead({ title: () => `${exerciseName(exercise.value ?? undefined) || t('training.exercises.title')} · ${t('app.name')}` })

async function load() {
  errorKey.value = null
  try {
    progress.value = await unwrap(api.GET('/api/v1/exercises/{id}/progress', { params: { path: { id: id.value } } }))
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
}

onMounted(() => {
  if (store.exercises.length === 0) void store.load()
  void load()
})

const longDate = (date: string) => d(new Date(`${date}T12:00:00Z`), { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/** The estimated one-rep max where sets have a load; reps for exercises done with the body alone. */
const chart = computed<{ series: ChartSeries[], unit: string, label: string, note: string } | null>(() => {
  const sessions = progress.value?.sessions ?? []
  // One point per day: two sessions on one day would draw a vertical line that says nothing.
  const of = (kind: 'e1rm' | 'reps') => {
    const byDay = new Map<string, number>()
    for (const session of sessions) {
      const value = session.bests[kind]
      if (value !== null) byDay.set(session.date, Math.max(value, byDay.get(session.date) ?? value))
    }
    return [...byDay].map(([date, value]) => ({ date, value }))
  }
  const estimates = of('e1rm')
  const reps = of('reps')
  const base = { key: 'value', color: areaColor('strength'), mark: 'line' as const }
  if (estimates.length >= 2) return { series: [{ ...base, label: t('training.exercise.e1rm'), points: estimates }], unit: 'kg', label: t('training.exercise.e1rmChart'), note: t('training.exercise.e1rmNote') }
  if (reps.length >= 2) return { series: [{ ...base, label: t('training.exercise.reps'), points: reps }], unit: t('training.workout.reps'), label: t('training.exercise.repsChart'), note: t('training.exercise.repsNote') }
  return null
})

const bests = computed(() =>
  RECORD_KINDS.flatMap((kind) => {
    const value = progress.value?.bests[kind] ?? null
    return value === null ? [] : [{ kind, value: formatDecimal(value, kind === 'volume' ? 0 : 1), unit: kind === 'reps' ? '' : 'kg' }]
  })
)

const newestFirst = computed(() => [...(progress.value?.sessions ?? [])].reverse())
const latest = computed(() => newestFirst.value.slice(0, 12))
const stall = computed(() => findStall(pastSessions({ sessions: newestFirst.value }), today.currentDate()))

// ---- the person's own exercise can be changed and removed ---------------------------------------

const editing = ref(false)
/** Whether the form was opened to say how the exercise is done, and not to change anything about it. */
const describing = ref(false)
const confirmingDelete = ref(false)
const saving = ref(false)

function edit(howItIsDone = false) {
  describing.value = howItIsDone
  editing.value = true
}

async function save(input: ExerciseInput) {
  saving.value = true
  try {
    const saved = await store.saveExercise(id.value, input)
    // Shown at once: the photograph before this one is gone from the server.
    if (progress.value) progress.value = { ...progress.value, exercise: saved }
    editing.value = false
    await load()
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}

async function remove() {
  saving.value = true
  try {
    await store.removeExercise(id.value)
    confirmingDelete.value = false
    await navigateTo('/training/exercises', { replace: true })
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div>
    <UButton
      to="/training/exercises"
      :label="t('training.exercises.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />

    <UAlert
      v-if="errorKey && !exercise"
      color="error"
      variant="subtle"
      :title="t(errorKey)"
    />
    <template v-else-if="exercise">
      <PageHeader
        :title="exerciseName(exercise)"
        :description="[exercise.namePl ? exercise.name : null, mainPlaces(exercise).map(place => t(placeKey(place))).join(', '), t(`equipment.${exercise.equipment}`)].filter(Boolean).join(' · ')"
      >
        <template v-if="exercise.custom && !exercise.archived">
          <UButton
            :label="t('training.exercise.edit')"
            icon="i-lucide-pencil"
            color="neutral"
            variant="outline"
            @click="edit()"
          />
          <UButton
            icon="i-lucide-trash-2"
            color="error"
            variant="ghost"
            :aria-label="t('training.exercise.remove')"
            @click="confirmingDelete = true"
          />
        </template>
      </PageHeader>

      <div class="grid gap-6">
        <ExerciseGuide
          :exercise="exercise"
          :editable="exercise.custom && !exercise.archived"
          @describe="edit(true)"
        />
        <ExerciseMuscles :exercise="exercise" />
        <UAlert
          v-if="errorKey"
          color="warning"
          variant="subtle"
          icon="i-lucide-wifi-off"
          :title="t(errorKey)"
        />
        <USkeleton
          v-else-if="!progress"
          class="h-56 rounded-lg"
        />
        <UCard v-else-if="progress.sessions.length === 0">
          <p class="text-sm text-muted">
            {{ t('training.exercise.noSessions') }}
          </p>
        </UCard>
        <template v-else>
          <UCard v-if="bests.length > 0">
            <h2 class="font-medium text-highlighted">
              {{ t('training.exercise.bests') }}
            </h2>
            <dl class="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div
                v-for="best in bests"
                :key="best.kind"
              >
                <dt class="text-sm text-muted">
                  {{ t(`training.exercise.best.${best.kind}`) }}
                </dt>
                <dd class="mt-1 text-2xl font-semibold text-highlighted tabular-nums">
                  {{ best.value }} <span
                    v-if="best.unit"
                    class="text-sm font-normal text-muted"
                  >{{ best.unit }}</span>
                </dd>
              </div>
            </dl>
          </UCard>

          <StallCard
            v-if="stall"
            :stall="stall"
          />

          <UCard v-if="chart">
            <h2 class="font-medium text-highlighted">
              {{ chart.label }}
            </h2>
            <LineChart
              :series="chart.series"
              :unit="chart.unit"
              :label="chart.label"
              class="mt-3"
            />
            <p class="mt-3 text-sm text-muted">
              {{ chart.note }}
            </p>
          </UCard>

          <UCard>
            <h2 class="font-medium text-highlighted">
              {{ t('training.exercise.sessions') }}
            </h2>
            <ul class="mt-2 divide-y divide-default">
              <li
                v-for="session in latest"
                :key="session.workoutId"
              >
                <NuxtLink
                  :to="`/training/workout/${session.workoutId}`"
                  class="block py-2.5"
                >
                  <span class="block text-sm text-muted first-letter:uppercase">{{ longDate(session.date) }}</span>
                  <span class="block text-default tabular-nums">{{ describeSets(session.sets, exercise.tracking) || t('training.exercise.warmupsOnly') }}</span>
                </NuxtLink>
              </li>
            </ul>
          </UCard>
        </template>
      </div>

      <UModal
        v-model:open="editing"
        :title="t('training.exercise.edit')"
        :description="t('training.picker.ownLead')"
        :fullscreen="phone"
      >
        <template #body>
          <ExerciseForm
            :exercise="exercise"
            :describing="describing"
            :submit-label="t('common.save')"
            :loading="saving"
            @submit="save"
            @cancel="editing = false"
          />
        </template>
      </UModal>

      <UModal
        v-model:open="confirmingDelete"
        :title="t('training.exercise.removeTitle', { name: exerciseName(exercise) })"
        :description="t('training.exercise.removeBody')"
      >
        <template #footer>
          <div class="flex w-full justify-end gap-2">
            <UButton
              :label="t('common.cancel')"
              color="neutral"
              variant="ghost"
              @click="confirmingDelete = false"
            />
            <UButton
              :label="t('training.exercise.remove')"
              color="error"
              :loading="saving"
              @click="remove"
            />
          </div>
        </template>
      </UModal>
    </template>
    <USkeleton
      v-else
      class="h-56 rounded-lg"
    />
  </div>
</template>
