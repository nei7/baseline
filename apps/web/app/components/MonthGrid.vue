<script setup lang="ts">
import type { LocalDate } from '@baseline/shared'

/** What a day of the grid has: how many things of the plan, and whether training or a questionnaire falls on it. */
export interface DayMarks {
  plan: number
  workout: boolean
  questionnaire: boolean
}

/**
 * A month as a grid of days, Monday first. Each day is a button; under its number are up to
 * three marks, always in the same places: the plan on the left, training in the middle, a
 * questionnaire on the right. Place and colour say the same thing, and the legend names them.
 */
const props = defineProps<{
  /** Any day of the month to show. */
  month: LocalDate
  selected: LocalDate
  today: LocalDate
  marks: Map<LocalDate, DayMarks>
}>()

const emit = defineEmits<{ select: [date: LocalDate] }>()

const { t, d } = useI18n()

const weeks = computed(() => monthGrid(props.month))
const inMonth = (date: LocalDate) => date.slice(0, 7) === props.month.slice(0, 7)

const slots = [
  { key: 'plan', color: areaColor('organisation') },
  { key: 'workout', color: areaColor('strength') },
  { key: 'questionnaire', color: areaColor('mind') }
] as const

const has = (date: LocalDate, key: (typeof slots)[number]['key']) => {
  const marks = props.marks.get(date)
  if (!marks) return false
  return key === 'plan' ? marks.plan > 0 : marks[key]
}

/** The day in words, with what is on it: the marks are too small to be the only way to know. */
function labelOf(date: LocalDate): string {
  const day = d(new Date(`${date}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  const marks = props.marks.get(date)
  const parts: string[] = []
  if (marks && marks.plan > 0) parts.push(t('plan.calendar.inPlan', { n: marks.plan }, marks.plan))
  if (marks?.workout) parts.push(t('plan.calendar.legend.workout'))
  if (marks?.questionnaire) parts.push(t('plan.calendar.legend.questionnaire'))
  return parts.length > 0 ? `${day}: ${parts.join(', ')}` : day
}
</script>

<template>
  <div>
    <div
      class="grid grid-cols-7 text-center text-xs text-muted"
      aria-hidden="true"
    >
      <span
        v-for="day in 7"
        :key="day"
        class="py-1"
      >{{ weekdayShort(day) }}</span>
    </div>
    <div
      v-for="week in weeks"
      :key="week[0]"
      class="grid grid-cols-7"
    >
      <button
        v-for="date in week"
        :key="date"
        type="button"
        :aria-label="labelOf(date)"
        :aria-pressed="date === selected"
        :aria-current="date === today ? 'date' : undefined"
        class="m-0.5 flex min-h-12 flex-col items-center justify-center rounded-md border text-sm tabular-nums transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
        :class="[
          date === selected ? 'border-primary bg-primary/10' : 'border-transparent hover:bg-elevated',
          date === today ? 'font-semibold text-primary' : inMonth(date) ? 'text-default' : 'text-dimmed'
        ]"
        @click="emit('select', date)"
      >
        {{ Number(date.slice(8)) }}
        <span class="mt-1 flex gap-1">
          <span
            v-for="slot in slots"
            :key="slot.key"
            class="size-1.5 rounded-full"
            :style="{ background: has(date, slot.key) ? slot.color : 'transparent' }"
          />
        </span>
      </button>
    </div>

    <ul class="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
      <li
        v-for="slot in slots"
        :key="slot.key"
        class="flex items-center gap-1.5"
      >
        <span
          class="size-1.5 rounded-full"
          :style="{ background: slot.color }"
        />
        {{ t(`plan.calendar.legend.${slot.key}`) }}
      </li>
    </ul>
  </div>
</template>
