<script setup lang="ts">
import type { WeekDayMark, WeekHabit } from '@baseline/shared'

/**
 * The habits of a week, each day by day from Monday on. One hue for a habit, that of its area,
 * lighter for less; a day off, a planned break and a day without an entry are drawn without it.
 * Nothing here is red and nothing is called missed: a square says what was written down.
 */
const props = defineProps<{
  habits: WeekHabit[]
}>()

const { t } = useI18n()

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7]

/** How full the hue is: the whole version, the smaller one, a part of it. */
const FILL: Partial<Record<WeekDayMark, number>> = { done: 1, minimal: 0.6, partial: 0.3 }

/** The words of a mark. A day the habit waited on without an entry is "no entry", as on the page of the habit. */
const markText = (mark: WeekDayMark): string => (mark === 'off' ? t('assistant.week.habits.off') : t(`habits.status.${mark === 'open' ? 'none' : mark}`))

function markClass(mark: WeekDayMark): string {
  if (mark === 'skipped') return 'border border-dashed border-accented'
  // A day the habit was not expected on has no square at all, only a dot that keeps its place.
  if (mark === 'off') return 'flex items-center justify-center'
  return FILL[mark] === undefined ? 'bg-elevated' : ''
}

/** The squares of a habit; null for a day the review does not reach, because the week was still going on. */
const squares = (habit: WeekHabit) =>
  WEEKDAYS.map((day) => {
    const mark = habit.days[day - 1]
    if (mark === undefined) return null
    const fill = FILL[mark]
    return { mark, text: t('assistant.week.habits.day', { day: weekdayLong(day), mark: markText(mark) }), style: fill === undefined ? undefined : { background: areaColor(habit.area), opacity: fill } }
  })

/** Only what this week has: a legend of everything would be longer than the week. */
const legend = computed(() => {
  const there = new Set(props.habits.flatMap(habit => habit.days))
  // An entry over a limit is drawn like a day without one, and named only on its own square.
  return (['done', 'minimal', 'partial', 'skipped', 'open', 'off'] as const).filter(mark => there.has(mark))
})
</script>

<template>
  <div>
    <div
      class="grid grid-cols-7 gap-1 text-center text-xs text-muted"
      aria-hidden="true"
    >
      <span
        v-for="day in WEEKDAYS"
        :key="day"
      >{{ weekdayShort(day) }}</span>
    </div>
    <ul class="mt-2 grid gap-3">
      <li
        v-for="habit in habits"
        :key="habit.id"
      >
        <div class="flex items-baseline justify-between gap-3">
          <span class="min-w-0 wrap-anywhere text-default">{{ habit.name }}</span>
          <span class="shrink-0 text-sm text-muted tabular-nums">{{ habit.kept }} / {{ habit.expected }}</span>
        </div>
        <ol class="mt-1.5 grid grid-cols-7 gap-1">
          <li
            v-for="(square, index) in squares(habit)"
            :key="index"
            class="h-5 rounded-sm"
            :class="square ? markClass(square.mark) : 'invisible'"
            :style="square?.style"
            :title="square?.text"
          >
            <span
              v-if="square?.mark === 'off'"
              class="size-1 rounded-full bg-accented"
            />
            <span
              v-if="square"
              class="sr-only"
            >{{ square.text }}</span>
          </li>
        </ol>
      </li>
    </ul>
    <ul class="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      <li
        v-for="mark in legend"
        :key="mark"
        class="flex items-center gap-1.5"
      >
        <span
          class="h-3 w-5 rounded-sm"
          :class="markClass(mark)"
          :style="FILL[mark] === undefined ? undefined : { background: 'var(--ui-text-muted)', opacity: FILL[mark] }"
        ><span
          v-if="mark === 'off'"
          class="size-1 rounded-full bg-accented"
        /></span>{{ markText(mark) }}
      </li>
    </ul>
  </div>
</template>
