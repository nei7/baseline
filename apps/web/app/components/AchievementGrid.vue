<script setup lang="ts">
import type { AchievementKey, ProgressOverview } from '@baseline/shared'

/** Achievements: what has been reached, when, and how far the next step is. */
const props = defineProps<{ achievements: ProgressOverview['achievements'] }>()

const { t, d } = useI18n()

const ICONS: Record<AchievementKey, string> = {
  active_days: 'i-lucide-calendar-days',
  comeback: 'i-lucide-undo-2',
  workouts: 'i-lucide-dumbbell',
  food_days: 'i-lucide-utensils',
  checkins: 'i-lucide-smile',
  journal_days: 'i-lucide-notebook-pen',
  habit_days: 'i-lucide-repeat',
  tasks: 'i-lucide-list-checks'
}

const items = computed(() =>
  props.achievements.map((achievement) => {
    const reached = achievement.tiers.filter(tier => tier.reachedOn !== null)
    const next = achievement.tiers.find(tier => tier.reachedOn === null) ?? null
    return { ...achievement, reached: reached.length, last: reached.at(-1) ?? null, next }
  })
)
const when = (date: string) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
</script>

<template>
  <ul class="grid gap-3 sm:grid-cols-2">
    <li
      v-for="item in items"
      :key="item.key"
      class="flex gap-3 rounded-lg border border-default p-3"
    >
      <span
        class="flex size-11 shrink-0 items-center justify-center rounded-full"
        :class="item.reached > 0 ? 'bg-primary text-inverted' : 'bg-elevated text-dimmed'"
      >
        <UIcon
          :name="ICONS[item.key]"
          class="size-5"
        />
      </span>
      <div class="min-w-0">
        <p class="font-medium text-highlighted">
          {{ t(`progress.achievements.names.${item.key}`) }}
        </p>
        <p
          v-if="item.last"
          class="text-sm text-default tabular-nums"
        >
          {{ t(`progress.achievements.counts.${item.key}`, { n: item.last.count }, item.last.count) }} · {{ when(item.last.reachedOn!) }}
        </p>
        <p
          v-if="item.next"
          class="text-sm text-muted tabular-nums"
        >
          {{ t('progress.achievements.next', { value: item.value, count: item.next.count }) }}
        </p>
      </div>
    </li>
  </ul>
</template>
