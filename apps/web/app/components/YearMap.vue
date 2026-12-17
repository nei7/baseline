<script setup lang="ts">
import { type LocalDate, addDays, dayStep, yearStart } from '@baseline/shared'

/**
 * The last year as a map: a column for each week, a square for each day, darker with more points.
 * One hue, light to dark; a day without points is the quiet grey of the surface, not a hole. The
 * day under the finger is named below, and the same numbers are there month by month as a table.
 */
const props = defineProps<{
  days: { date: LocalDate, xp: number }[]
  today: LocalDate
}>()

const { t, d } = useI18n()

const CELL = 12
const STEP = 15
const TOP = 18

const xp = computed(() => new Map(props.days.map(day => [day.date, day.xp])))
const start = computed(() => yearStart(props.today))
const weeks = computed(() =>
  Array.from({ length: 53 }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => addDays(start.value, week * 7 + weekday)).filter(date => date <= props.today)
  )
)

/** Names of months over the week their first day falls in. */
const months = computed(() =>
  weeks.value.flatMap((week, index) => {
    const first = week.find(date => date.slice(8) === '01')
    return first && index < 51 ? [{ x: index * STEP, label: d(new Date(`${first}T12:00:00Z`), { month: 'short', timeZone: 'UTC' }) }] : []
  })
)

const FILLS = ['var(--ui-bg-accented)', ...[35, 58, 80, 100].map(share => `color-mix(in oklab, var(--ui-primary) ${share}%, var(--ui-bg))`)]
const fill = (date: LocalDate) => FILLS[dayStep(xp.value.get(date) ?? 0)]!

const chosen = ref<LocalDate | null>(null)

/** The day under the pointer, worked out from where it is: the squares are smaller than a finger. */
function point(event: PointerEvent) {
  const box = (event.currentTarget as SVGSVGElement).getBoundingClientRect()
  const week = Math.floor((event.clientX - box.left) / STEP)
  const weekday = Math.floor((event.clientY - box.top - TOP) / STEP)
  const date = weeks.value[week]?.[weekday]
  if (date) chosen.value = date
}

const caption = computed(() => {
  if (!chosen.value) return t('progress.year.hint')
  return t('progress.year.day', { date: d(new Date(`${chosen.value}T12:00:00Z`), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }), xp: xp.value.get(chosen.value) ?? 0 })
})

const byMonth = computed(() => {
  const table = new Map<string, { days: number, xp: number }>()
  for (const day of props.days) {
    const month = day.date.slice(0, 7)
    const row = table.get(month) ?? { days: 0, xp: 0 }
    table.set(month, { days: row.days + 1, xp: row.xp + day.xp })
  }
  return [...table.entries()].sort(([a], [b]) => (a < b ? 1 : -1)).map(([month, row]) => ({ month: d(new Date(`${month}-15T12:00:00Z`), { month: 'long', year: 'numeric', timeZone: 'UTC' }), ...row }))
})

// The present is at the right end; on a phone the map opens there.
const scroller = useTemplateRef<HTMLElement>('scroller')
onMounted(() => {
  if (scroller.value) scroller.value.scrollLeft = scroller.value.scrollWidth
})
</script>

<template>
  <div>
    <div
      ref="scroller"
      class="overflow-x-auto"
    >
      <svg
        :width="53 * STEP"
        :height="TOP + 7 * STEP"
        role="img"
        :aria-label="t('progress.year.summary', { n: days.length }, days.length)"
        class="block touch-pan-x"
        @pointerdown="point"
        @pointermove="point"
      >
        <text
          v-for="month in months"
          :key="month.x"
          :x="month.x"
          y="11"
          class="fill-(--ui-text-muted) text-xs"
        >{{ month.label }}</text>
        <g
          v-for="(week, index) in weeks"
          :key="week[0]"
        >
          <rect
            v-for="(date, weekday) in week"
            :key="date"
            :x="index * STEP"
            :y="TOP + weekday * STEP"
            :width="CELL"
            :height="CELL"
            rx="3"
            :style="{ fill: fill(date) }"
            :stroke="date === chosen ? 'var(--ui-text-highlighted)' : 'none'"
            stroke-width="1.5"
          />
        </g>
      </svg>
    </div>

    <div class="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p class="text-sm text-default first-letter:uppercase">
        {{ caption }}
      </p>
      <p class="flex items-center gap-1 text-xs text-muted">
        {{ t('progress.year.less') }}
        <span
          v-for="color in FILLS"
          :key="color"
          class="size-3 rounded-xs"
          :style="{ background: color }"
        />
        {{ t('progress.year.more') }}
      </p>
    </div>

    <details
      v-if="byMonth.length > 0"
      class="mt-3 text-sm"
    >
      <summary class="cursor-pointer text-default">
        {{ t('progress.year.table') }}
      </summary>
      <table class="mt-2 w-full text-left tabular-nums">
        <thead class="text-muted">
          <tr>
            <th class="py-1 font-normal">
              {{ t('progress.year.month') }}
            </th>
            <th class="py-1 text-right font-normal">
              {{ t('progress.year.days') }}
            </th>
            <th class="py-1 text-right font-normal">
              XP
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-default text-default">
          <tr
            v-for="row in byMonth"
            :key="row.month"
          >
            <td class="py-1.5 first-letter:uppercase">
              {{ row.month }}
            </td>
            <td class="py-1.5 text-right">
              {{ row.days }}
            </td>
            <td class="py-1.5 text-right">
              {{ row.xp }}
            </td>
          </tr>
        </tbody>
      </table>
    </details>
  </div>
</template>
