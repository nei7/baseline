<script setup lang="ts">
import { localDateAt } from '@baseline/shared'
import { useQuery } from '@pinia/colada'

const { t, d } = useI18n()
const session = useSessionStore()
const api = useApi()

useHead({ title: () => `${t('today.title')} · ${t('app.name')}` })

const profile = computed(() => session.me?.profile ?? null)
const name = computed(() => profile.value?.displayName ?? session.me?.user.name ?? '')

const now = useNow({ interval: 60_000 })

const greeting = computed(() => {
  const hour = now.value.getHours()
  const key = hour < 5 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'
  return t(`today.${key}`, { name: name.value })
})

/** The person's own day: at 01:30 with a day that starts at 3, this is still yesterday. */
const today = computed(() => {
  const zone = profile.value?.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  return localDateAt(now.value, zone, profile.value?.dayStartHour ?? 0)
})

// Noon UTC of that day shows the same calendar date in every time zone.
const todayLabel = computed(() => d(new Date(`${today.value}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }))

const { data: progress, error: progressError } = useQuery({
  key: ['progress'],
  query: () => unwrap(api.GET('/api/v1/progress'))
})

const roadmap = ['habits', 'training', 'journal', 'nutrition', 'planner', 'assistant'] as const
</script>

<template>
  <div class="grid gap-6">
    <header>
      <p class="text-sm text-muted first-letter:uppercase">
        {{ todayLabel }}
      </p>
      <h1 class="mt-1 text-2xl font-semibold tracking-tight text-highlighted">
        {{ greeting }}
      </h1>
    </header>

    <LevelCard
      v-if="progress"
      :progress="progress"
    />
    <UAlert
      v-else-if="progressError"
      color="error"
      variant="subtle"
      :title="t(problemMessageKey(progressError))"
    />
    <USkeleton
      v-else
      class="h-64 rounded-lg"
    />

    <UCard>
      <h2 class="font-medium text-highlighted">
        {{ t('today.emptyTitle') }}
      </h2>
      <p class="mt-1 text-sm text-muted">
        {{ t('today.emptyBody') }}
      </p>
      <h3 class="mt-5 text-sm font-medium text-highlighted">
        {{ t('today.nextUp') }}
      </h3>
      <ol class="mt-2 grid gap-2">
        <li
          v-for="(step, index) in roadmap"
          :key="step"
          class="flex items-center gap-3 text-sm text-default"
        >
          <span class="flex size-6 shrink-0 items-center justify-center rounded-full bg-elevated text-xs text-muted tabular-nums">{{ index + 1 }}</span>
          {{ t(`today.roadmap.${step}`) }}
        </li>
      </ol>
    </UCard>
  </div>
</template>
