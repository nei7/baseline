<script setup lang="ts">
import type { ProgramDay, TrainingSummary } from '@baseline/shared'

/** The starting point of training: the workout to do next, this week's work, and the latest workouts. */
const { t, d } = useI18n()
const toast = useToast()
const store = useTrainingStore()
const today = useTodayStore()
const outbox = useOutbox()
const api = useApi()

useHead({ title: () => `${t('training.title')} · ${t('app.name')}` })

const summary = ref<TrainingSummary | null>(null)
const starting = ref(false)

async function loadSummary() {
  try {
    summary.value = await unwrap(api.GET('/api/v1/training/summary', { params: { query: { date: today.currentDate(), weeks: 1 } } }))
  } catch {
    // This week's numbers need the server; without it the rest of the screen still works.
  }
}

onMounted(() => {
  outbox.listen()
  void store.load().then(loadSummary)
})

useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void store.load().then(loadSummary)
})

watch(
  () => store.failed,
  () => toast.add({ title: t('sync.failed'), description: t('sync.failedBody'), color: 'error', icon: 'i-lucide-triangle-alert' })
)

const program = computed(() => store.activeProgram)
const next = computed(() => store.nextDay)
const otherDays = computed(() => program.value?.days.filter(day => day.id !== next.value?.id) ?? [])
const week = computed(() => summary.value?.weeks.at(-1) ?? null)

const names = (day: ProgramDay) => day.exercises.map(exercise => exerciseName(store.exerciseById.get(exercise.exerciseId))).filter(Boolean)

async function start(day: ProgramDay | null) {
  starting.value = true
  try {
    const workout = await store.start(day, day?.name ?? t('training.freeWorkout'))
    await navigateTo(`/training/workout/${workout.id}`)
  } finally {
    starting.value = false
  }
}

const dayLabel = (date: string) => d(new Date(`${date}T12:00:00Z`), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

const links = computed(() => [
  { label: t('training.links.programs'), icon: 'i-lucide-clipboard-list', to: '/training/programs' },
  { label: t('training.links.exercises'), icon: 'i-lucide-dumbbell', to: '/training/exercises' },
  { label: t('training.links.history'), icon: 'i-lucide-history', to: '/training/history' },
  { label: t('training.links.body'), icon: 'i-lucide-scale', to: '/training/body' }
])
</script>

<template>
  <div>
    <PageHeader
      :title="t('training.title')"
      :description="t('training.lead')"
    />

    <div class="grid gap-6">
      <UAlert
        v-if="outbox.pending.value > 0"
        color="neutral"
        variant="subtle"
        icon="i-lucide-cloud-upload"
        :title="t('sync.pending', { n: outbox.pending.value }, outbox.pending.value)"
        :description="t('sync.pendingBody')"
      />

      <UAlert
        v-if="store.errorKey"
        color="error"
        variant="subtle"
        icon="i-lucide-wifi-off"
        :title="t(store.errorKey)"
        :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void store.load() }]"
      />
      <USkeleton
        v-else-if="!store.pack"
        class="h-44 rounded-lg"
      />

      <template v-else>
        <UCard v-if="store.active">
          <p class="text-sm text-muted">
            {{ t('training.inProgress') }}
          </p>
          <h2 class="mt-1 text-xl font-semibold text-highlighted">
            {{ store.active.name }}
          </h2>
          <UButton
            :to="`/training/workout/${store.active.id}`"
            :label="t('training.continue')"
            icon="i-lucide-play"
            class="mt-4"
          />
        </UCard>

        <UCard v-else-if="program && next">
          <p class="text-sm text-muted">
            {{ t('training.next', { program: program.name }) }}
          </p>
          <h2 class="mt-1 text-xl font-semibold text-highlighted">
            {{ next.name }}
          </h2>
          <p class="mt-1 text-sm text-muted">
            {{ names(next).join(' · ') }}
          </p>
          <div class="mt-4 flex flex-wrap gap-2">
            <UButton
              :label="t('training.start')"
              icon="i-lucide-play"
              :loading="starting"
              @click="start(next)"
            />
            <UButton
              v-for="day in otherDays"
              :key="day.id"
              :label="day.name"
              color="neutral"
              variant="outline"
              :disabled="starting"
              @click="start(day)"
            />
            <UButton
              :label="t('training.freeWorkout')"
              color="neutral"
              variant="ghost"
              :disabled="starting"
              @click="start(null)"
            />
          </div>
        </UCard>

        <UCard v-else>
          <h2 class="font-medium text-highlighted">
            {{ t('training.noProgramTitle') }}
          </h2>
          <p class="mt-1 text-sm text-muted">
            {{ t('training.noProgramBody') }}
          </p>
          <div class="mt-4 flex flex-wrap gap-2">
            <UButton
              to="/training/programs/new"
              :label="t('training.makePlan')"
              icon="i-lucide-clipboard-list"
            />
            <UButton
              :label="t('training.freeWorkout')"
              color="neutral"
              variant="outline"
              :loading="starting"
              @click="start(null)"
            />
          </div>
        </UCard>

        <UCard v-if="week && week.workouts > 0">
          <div class="flex items-baseline justify-between gap-3">
            <h2 class="font-medium text-highlighted">
              {{ t('training.week.title') }}
            </h2>
            <p class="text-sm text-muted">
              {{ t('training.week.workouts', { n: week.workouts }, week.workouts) }} · {{ t('training.week.hardSets', { n: week.hardSets }, week.hardSets) }}
            </p>
          </div>
          <MuscleBars
            :muscles="week.muscles"
            class="mt-4"
          />
          <p class="mt-4 text-sm text-muted">
            {{ t('training.week.note') }} {{ week.muscles.some(row => row.parts?.length) ? t('training.week.partsNote') : '' }}
          </p>
        </UCard>

        <UCard v-if="store.pack.recent.length > 0">
          <div class="flex items-center justify-between gap-3">
            <h2 class="font-medium text-highlighted">
              {{ t('training.recent') }}
            </h2>
            <UButton
              to="/training/history"
              :label="t('training.allHistory')"
              color="neutral"
              variant="link"
              size="sm"
            />
          </div>
          <ul class="mt-2 divide-y divide-default">
            <li
              v-for="item in store.pack.recent"
              :key="item.id"
            >
              <NuxtLink
                :to="`/training/workout/${item.id}`"
                class="flex items-center gap-3 py-3"
              >
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-medium text-highlighted">{{ item.name }}</span>
                  <span class="block truncate text-sm text-muted first-letter:uppercase">
                    {{ dayLabel(item.date) }} ·
                    <template v-if="item.finishedAt">{{ t('training.setsAndVolume', { sets: item.sets, volume: formatDecimal(item.volumeKg, 0) }) }}</template>
                    <template v-else>{{ t('training.inProgress') }}</template>
                  </span>
                </span>
                <UIcon
                  name="i-lucide-chevron-right"
                  class="size-5 shrink-0 text-dimmed"
                />
              </NuxtLink>
            </li>
          </ul>
        </UCard>
      </template>

      <nav
        :aria-label="t('training.links.label')"
        class="grid grid-cols-2 gap-2 sm:grid-cols-4"
      >
        <UButton
          v-for="link in links"
          :key="link.to"
          :to="link.to"
          :label="link.label"
          :icon="link.icon"
          color="neutral"
          variant="outline"
          class="justify-start"
        />
      </nav>
    </div>
  </div>
</template>
