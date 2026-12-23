<script setup lang="ts">
/** Progress: the level and its areas, the week, goals, the aims of days and weeks, the year at a glance and achievements. */
const { t } = useI18n()
const store = useProgressStore()
const today = useTodayStore()

useHead({ title: () => `${t('progress.title')} · ${t('app.name')}` })

onMounted(() => void store.load())
useEventListener(document, 'visibilitychange', () => {
  if (document.visibilityState === 'visible') void store.load()
})
</script>

<template>
  <div>
    <PageHeader
      :title="t('progress.title')"
      :description="t('progress.lead')"
    />

    <UAlert
      v-if="store.errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(store.errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void store.load() }]"
    />
    <div
      v-else-if="!store.overview"
      class="grid gap-6"
    >
      <USkeleton class="h-64 rounded-lg" />
      <USkeleton class="h-48 rounded-lg" />
    </div>
    <div
      v-else
      class="grid gap-6"
    >
      <LevelCard :progress="store.overview.progress" />

      <UCard
        as="section"
        :aria-label="t('progress.challenges.title')"
      >
        <h2 class="font-medium text-highlighted">
          {{ t('progress.challenges.title') }}
        </h2>
        <p class="mt-1 mb-4 text-sm text-muted">
          {{ t('progress.challenges.lead') }}
        </p>
        <ChallengeList :challenges="store.overview.challenges" />
      </UCard>

      <GoalsCard :goals="store.overview.goals" />

      <AimsForm />

      <UCard
        as="section"
        :aria-label="t('progress.year.title')"
      >
        <h2 class="mb-4 font-medium text-highlighted">
          {{ t('progress.year.title') }}
        </h2>
        <YearMap
          :days="store.overview.days"
          :today="today.currentDate()"
        />
      </UCard>

      <UCard
        as="section"
        :aria-label="t('progress.achievements.title')"
      >
        <h2 class="mb-4 font-medium text-highlighted">
          {{ t('progress.achievements.title') }}
        </h2>
        <AchievementGrid :achievements="store.overview.achievements" />
      </UCard>
    </div>
  </div>
</template>
