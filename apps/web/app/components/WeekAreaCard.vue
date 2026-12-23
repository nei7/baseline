<script setup lang="ts">
import { type LocalDate, type WeekArea, type WeekFacts, addDays } from '@baseline/shared'
import type { ChartSeries } from '~/components/LineChart.vue'

/**
 * One part of a week: the numbers the app counted, each next to the same number of the week before,
 * the days as a small chart where the days are known, and under them what the model wrote about it.
 * A part without a paragraph still has its numbers. Nothing is graded: sleep is hours next to what
 * is usual for the person, food stands next to their own target, and no colour says good or bad.
 */
const props = defineProps<{
  area: WeekArea
  facts: WeekFacts
  /** The paragraph of the model; null when it wrote none. */
  text: string | null
}>()

const { t, d } = useI18n()

const numbers = computed(() => weekNumbers(props.facts, props.area))

// ---- a bar for each day -------------------------------------------------------------------------

const DAY_MIN = 1440
const noon = (date: LocalDate) => new Date(`${date}T12:00:00Z`)
const dayAt = (minute: number) => Math.round(minute / DAY_MIN)
const dayText = (minute: number) => d(noon(addDays(props.facts.from, dayAt(minute))), { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' })
const dayTick = (minute: number) => weekdayShort(dayAt(minute) + 1)

const FOODS = ['kcal', 'protein'] as const
const food = ref<(typeof FOODS)[number]>('kcal')
const foods = computed(() => FOODS.map(value => ({ label: t(`assistant.summary.tiles.${value}`), value })))

const bars = computed(() => {
  const { facts, area } = props
  const monday = facts.from
  if (area === 'nutrition' && facts.nutrition) {
    const protein = food.value === 'protein'
    return { values: byDay(monday, facts.nutrition.days, day => (protein ? day.proteinG : day.kcal)), color: areaColor('nutrition'), label: t(`assistant.week.charts.${food.value}`), unit: protein ? 'g' : 'kcal', digits: 0, band: null }
  }
  if (area === 'sleep' && facts.sleep) {
    const band = facts.sleep.usual && { ...facts.sleep.usual, label: t('assistant.week.usualBand') }
    return { values: byDay(monday, facts.sleep.nights, night => night.hours), color: areaColor('mind'), label: t('assistant.week.charts.sleep'), unit: 'h', digits: 1, band }
  }
  if (area === 'movement' && facts.steps) {
    return { values: byDay(monday, facts.steps.days, day => day.steps), color: areaColor('strength'), label: t('assistant.week.charts.steps'), unit: t('signals.steps.unit'), digits: 0, band: null }
  }
  return null
})

/** What the chart needs said next to it to be read right. */
const note = computed(() => {
  if (props.area === 'nutrition' && props.facts.nutrition) return t('assistant.week.notes.food')
  if (props.area === 'sleep' && props.facts.sleep) return [t('assistant.week.notes.sleep'), ...(props.facts.sleep.usual ? [t('nights.usualNote')] : [])].join(' ')
  if (props.area === 'mood' && props.facts.mood) return t('mind.mood.note')
  return null
})

// ---- the mood of each day -----------------------------------------------------------------------

/** One check-in is a number, not a chart. */
const mood = computed<ChartSeries[] | null>(() => {
  const days = props.area === 'mood' ? (props.facts.mood?.days ?? []) : []
  if (days.length < 2) return null
  return [{ key: 'mood', label: t('mind.mood.series'), color: areaColor('mind'), mark: 'line', points: days.map(day => ({ date: day.date, value: day.mood })) }]
})

// ---- training -----------------------------------------------------------------------------------

const training = computed(() => (props.area === 'training' ? props.facts.training : null))
const dayLabel = (date: LocalDate) => d(noon(date), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
</script>

<template>
  <UCard
    as="section"
    :aria-label="t(`assistant.week.areas.${area}`)"
  >
    <h2 class="font-medium text-highlighted">
      {{ t(`assistant.week.areas.${area}`) }}
    </h2>

    <dl
      v-if="numbers.length > 0"
      class="mt-3 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3"
    >
      <div
        v-for="number in numbers"
        :key="number.key"
      >
        <dt class="text-sm text-muted">
          {{ t(`assistant.week.numbers.${number.key}`) }}
        </dt>
        <dd>
          <span class="block text-lg font-semibold text-highlighted tabular-nums">{{ number.value }}</span>
          <span
            v-if="number.aside"
            class="block text-sm text-muted tabular-nums"
          >{{ t(`assistant.week.aside.${number.aside.kind}`, { value: number.aside.value }) }}</span>
          <span
            v-if="number.before"
            class="block text-sm text-muted tabular-nums"
          >{{ t('assistant.week.before', { value: number.before }) }}</span>
        </dd>
      </div>
    </dl>

    <WeekHabits
      v-if="area === 'habits' && facts.habits && facts.habits.each.length > 0"
      :habits="facts.habits.each"
      class="mt-5"
    />

    <template v-if="training">
      <ul
        v-if="training.sessions.length > 0"
        class="mt-4 divide-y divide-default"
      >
        <li
          v-for="(session, index) in training.sessions"
          :key="index"
          class="py-2.5 first:pt-0 last:pb-0"
        >
          <span class="block wrap-anywhere text-default">{{ session.name }}</span>
          <span class="block text-sm text-muted tabular-nums first-letter:uppercase">
            {{ dayLabel(session.date) }} · {{ t('training.setsAndVolume', { sets: session.sets, volume: formatDecimal(session.volumeKg, 0) }) }}
          </span>
        </li>
      </ul>
      <template v-if="training.muscles.length > 0">
        <h3 class="mt-5 text-sm font-medium text-highlighted">
          {{ t('assistant.week.muscles') }}
        </h3>
        <MuscleBars
          :muscles="training.muscles"
          class="mt-3"
        />
        <p class="mt-3 text-sm text-muted">
          {{ t('training.week.note') }}
        </p>
      </template>
    </template>

    <template v-if="bars">
      <UTabs
        v-if="area === 'nutrition'"
        v-model="food"
        :items="foods"
        :content="false"
        color="neutral"
        size="sm"
        class="mt-4"
      />
      <DayChart
        :values="bars.values"
        :every="DAY_MIN"
        kind="bars"
        days
        :color="bars.color"
        :label="bars.label"
        :unit="bars.unit"
        :digits="bars.digits"
        :band="bars.band"
        :time-text="dayText"
        :tick-text="dayTick"
        :tick-every="DAY_MIN"
        :height="170"
        class="mt-4"
      />
    </template>
    <LineChart
      v-if="mood"
      :series="mood"
      :unit="t('mind.mood.unit')"
      :label="t('assistant.week.charts.mood')"
      :digits="0"
      :height="170"
      class="mt-4"
    />
    <p
      v-if="note"
      class="mt-3 text-sm text-muted"
    >
      {{ note }}
    </p>

    <p
      v-if="text"
      class="mt-4 border-t border-default pt-4 whitespace-pre-line text-default"
    >
      {{ text }}
    </p>
  </UCard>
</template>
