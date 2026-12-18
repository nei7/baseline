<script setup lang="ts">
import { type WorkoutSummary, addDays } from '@baseline/shared'

/** Every workout of the last year, newest first, month by month. */
const { t, d } = useI18n()
const today = useTodayStore()
const api = useApi()

useHead({ title: () => `${t('training.history.title')} · ${t('app.name')}` })

const items = ref<WorkoutSummary[] | null>(null)
const errorKey = ref<string | null>(null)

async function load() {
  errorKey.value = null
  try {
    const to = today.currentDate()
    items.value = (await unwrap(api.GET('/api/v1/workouts', { params: { query: { from: addDays(to, -365), to } } }))).items
  } catch (error) {
    errorKey.value = problemMessageKey(error)
  }
}

onMounted(load)

const monthLabel = (date: string) => d(new Date(`${date.slice(0, 7)}-15T12:00:00Z`), { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayLabel = (date: string) => d(new Date(`${date}T12:00:00Z`), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })

const months = computed(() => {
  const groups: { month: string, items: WorkoutSummary[] }[] = []
  for (const item of items.value ?? []) {
    const month = item.date.slice(0, 7)
    const last = groups.at(-1)
    if (last?.month === month) last.items.push(item)
    else groups.push({ month, items: [item] })
  }
  return groups
})
</script>

<template>
  <div>
    <UButton
      to="/training"
      :label="t('training.title')"
      icon="i-lucide-chevron-left"
      color="neutral"
      variant="link"
      class="mb-2 -ml-2.5"
    />
    <PageHeader
      :title="t('training.history.title')"
      :description="t('training.history.lead')"
    />

    <UAlert
      v-if="errorKey"
      color="error"
      variant="subtle"
      icon="i-lucide-wifi-off"
      :title="t(errorKey)"
      :actions="[{ label: t('common.retry'), color: 'neutral', variant: 'outline', onClick: () => void load() }]"
    />
    <USkeleton
      v-else-if="!items"
      class="h-56 rounded-lg"
    />
    <UCard v-else-if="items.length === 0">
      <p class="text-sm text-muted">
        {{ t('training.history.empty') }}
      </p>
    </UCard>
    <div
      v-else
      class="grid gap-6"
    >
      <UCard
        v-for="group in months"
        :key="group.month"
      >
        <template #header>
          <div class="flex items-baseline justify-between gap-3">
            <h2 class="font-medium text-highlighted first-letter:uppercase">
              {{ monthLabel(group.items[0]!.date) }}
            </h2>
            <p class="text-sm text-muted">
              {{ t('training.week.workouts', { n: group.items.length }, group.items.length) }}
            </p>
          </div>
        </template>
        <ul class="divide-y divide-default">
          <li
            v-for="item in group.items"
            :key="item.id"
            class="group/row"
          >
            <NuxtLink
              :to="`/training/workout/${item.id}`"
              class="flex items-center gap-3 py-3 group-first/row:pt-0 group-last/row:pb-0"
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
    </div>
  </div>
</template>
