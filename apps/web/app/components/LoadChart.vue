<script setup lang="ts">
import { type LoadDay, type LocalDate, STRAIN_BANDS, STRAIN_MOST, WHOLE_DAY_MIN, addDays, diffDays } from '@baseline/shared'

/**
 * The load of each of some days as a bar on its scale from 0 to 21, with what is usual for the person
 * as a band behind them. A bar has the colour of its band on that scale: the bands have an order, so
 * its height says the same, and the word is in the legend, under the pointer and in the table. A day
 * measured for less than a whole one has a bar that is only outlined: its number is as it is, and
 * may be lower than the day was. Colour only fills the marks, as in DayChart; pointing at a day (or
 * tapping it) shows its number and how long it was measured, and the same is there as a table.
 */
const props = withDefaults(
  defineProps<{
    /** The days with a pulse. One without a number has no bar and a dash in the table. */
    days: readonly LoadDay[]
    from: LocalDate
    to: LocalDate
    /** What is usual for the person, on the scale. */
    usual: { low: number, high: number } | null
    /** What the chart shows, for people who cannot see it. */
    label: string
    height?: number
  }>(),
  { height: 200 }
)

const { t, d } = useI18n()

const frame = ref<HTMLElement | null>(null)
const { width: measured } = useElementSize(frame)
const width = computed(() => Math.max(240, measured.value || 320))

const PAD = { left: 32, right: 14, top: 14, bottom: 26 }
/** A bar is never lower than this, so that a quiet day is told from one without a pulse. */
const LEAST = 3
/** The line of a bar that is only outlined. */
const LINE = 1.5
const bottom = computed(() => props.height - PAD.bottom)

const count = computed(() => diffDays(props.from, props.to) + 1)
const marks = computed(() => strainBars(props.days, props.from, props.to))
/** The whole of the scale, on every chart alike: a bar is read against its end, not against the highest of the days shown. */
const ticks = SCORE_TICKS.strain
const x = computed(() => linearScale([0, count.value], [PAD.left, width.value - PAD.right]))
const y = computed(() => linearScale([0, STRAIN_MOST], [bottom.value, PAD.top]))
const middleOf = (index: number) => x.value(index + 0.5)

const bars = computed(() => {
  // Two pixels of the surface between neighbours.
  const wide = Math.min(28, Math.max(2, x.value(1) - x.value(0) - 2))
  return marks.value.map((mark) => {
    const top = Math.min(y.value(mark.strain), bottom.value - LEAST)
    const left = middleOf(mark.index) - wide / 2
    // The line of an outlined bar lies within the place a filled one would take.
    const path = mark.whole ? barPath(left, top, wide, bottom.value) : barPath(left + LINE / 2, top + LINE / 2, wide - LINE, bottom.value - LINE / 2)
    return { ...mark, path, color: strainColor(mark.band) }
  })
})
const partial = computed(() => marks.value.some(({ whole }) => !whole))
/** Every band of the scale in its order, whether a day shown has it or not: the order is part of how they are told apart. */
const keys = computed(() => STRAIN_BANDS.map(band => ({ band, color: strainColor(band), word: t(`scores.bands.strain.${band}`) })))
const strainText = (strain: number) => scoreText('strain', strain)

const shortDate = (date: LocalDate) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'short', timeZone: 'UTC' })
const longDate = (date: LocalDate) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
/** In the table, where three columns have to fit on a phone: the year only where it is not that of the last day. */
const rowDate = (date: LocalDate) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'long', year: yearSaid(date, props.to), timeZone: 'UTC' })

/** Dates under the axis: both ends, and the middle when there is room. */
const dateTicks = computed(() => {
  const ticks: { date: LocalDate, x: number, anchor: 'start' | 'middle' | 'end' }[] = [{ date: props.from, x: PAD.left, anchor: 'start' }]
  const middle = Math.floor(count.value / 2)
  if (count.value >= 5 && width.value >= 300) ticks.push({ date: addDays(props.from, middle), x: middleOf(middle), anchor: 'middle' })
  if (count.value > 1) ticks.push({ date: props.to, x: width.value - PAD.right, anchor: 'end' })
  return ticks
})

const measuredText = (day: Pick<LoadDay, 'measuredMin'>) => formatMinutes(Math.round(day.measuredMin))

// ---- pointing at a day ------------------------------------------------------------------------

const pointed = ref<LocalDate | null>(null)

function onPointer(event: PointerEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect()
  pointed.value = marks.value[nearestIndex(marks.value.map(({ index }) => middleOf(index)), event.clientX - box.left)]?.date ?? null
}

const readout = computed(() => {
  const mark = bars.value.find(({ date }) => date === pointed.value)
  if (!mark) return null
  const at = middleOf(mark.index)
  // Half of the widest it gets, so that it stays within the chart and off the numbers of the axis.
  const half = 108
  return { ...mark, left: Math.max(Math.min(at, width.value - half), Math.min(PAD.left + half, width.value / 2)) }
})

const showTable = ref(false)
const rows = computed(() => props.days.filter(({ date }) => date >= props.from && date <= props.to).reverse())
</script>

<template>
  <div>
    <div
      ref="frame"
      class="relative"
    >
      <svg
        :viewBox="`0 0 ${width} ${height}`"
        :width="width"
        :height="height"
        role="img"
        :aria-label="t('chart.summary', { label, from: longDate(from), to: longDate(to) })"
        class="block touch-pan-y select-none"
        @pointermove="onPointer"
        @pointerdown="onPointer"
        @pointerleave="pointed = null"
      >
        <rect
          v-if="usual"
          :x="PAD.left"
          :y="y(usual.high)"
          :width="width - PAD.left - PAD.right"
          :height="Math.max(2, y(usual.low) - y(usual.high))"
          fill="var(--ui-bg-accented)"
        />
        <g
          v-for="tick in ticks"
          :key="tick"
        >
          <line
            :x1="PAD.left"
            :x2="width - PAD.right"
            :y1="y(tick)"
            :y2="y(tick)"
            stroke="var(--ui-border)"
            stroke-width="1"
          />
          <text
            :x="PAD.left - 8"
            :y="y(tick)"
            text-anchor="end"
            dominant-baseline="middle"
            fill="var(--ui-text-muted)"
            font-size="11"
          >{{ tick }}</text>
        </g>
        <text
          v-for="tick in dateTicks"
          :key="tick.date"
          :x="tick.x"
          :y="height - 6"
          :text-anchor="tick.anchor"
          fill="var(--ui-text-muted)"
          font-size="11"
        >{{ shortDate(tick.date) }}</text>

        <path
          v-for="bar in bars"
          :key="bar.date"
          :d="bar.path"
          :fill="bar.whole ? bar.color : 'var(--ui-bg)'"
          :stroke="bar.whole ? 'none' : bar.color"
          :stroke-width="LINE"
          :opacity="pointed === null || pointed === bar.date ? 1 : 0.55"
        />
      </svg>

      <div
        v-if="readout"
        class="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md border border-default bg-default px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md"
        :style="{ left: `${readout.left}px` }"
      >
        <p class="font-medium text-highlighted">
          {{ longDate(readout.date) }}
        </p>
        <p class="mt-0.5 flex items-center gap-1.5 text-default">
          <span
            class="size-2 shrink-0 rounded-full"
            :style="{ background: readout.color }"
          />
          <span class="font-medium tabular-nums">{{ t('scores.outOf', { value: strainText(readout.strain), most: STRAIN_MOST }) }}</span>
          <span class="text-muted">{{ t(`scores.bands.strain.${readout.band}`) }}</span>
        </p>
        <p class="mt-0.5 text-muted tabular-nums">
          {{ t('signals.load.days.measured') }}: {{ measuredText(readout) }}
        </p>
        <p
          v-if="!readout.whole"
          class="mt-0.5 text-muted"
        >
          {{ t('signals.load.days.partialShort') }}
        </p>
      </div>
    </div>

    <div class="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <li
          v-for="key in keys"
          :key="key.band"
          class="flex items-center gap-1.5"
        >
          <span
            class="size-2.5 shrink-0 rounded-sm"
            :style="{ background: key.color }"
          />
          {{ key.word }}
        </li>
        <li
          v-if="usual"
          class="flex items-center gap-1.5"
        >
          <span class="h-2.5 w-4 shrink-0 rounded-sm bg-accented" />
          {{ t('signals.load.usual') }}
        </li>
        <li
          v-if="partial"
          class="flex items-center gap-1.5"
        >
          <span class="h-3 w-2 shrink-0 rounded-xs border-[1.5px] border-(--ui-text-muted)" />
          {{ t('signals.load.days.partial', { hours: WHOLE_DAY_MIN / 60 }) }}
        </li>
      </ul>
      <UButton
        :label="showTable ? t('chart.hideTable') : t('chart.showTable')"
        color="neutral"
        variant="link"
        size="xs"
        class="ml-auto"
        :aria-expanded="showTable"
        @click="showTable = !showTable"
      />
    </div>

    <div
      v-if="showTable"
      class="mt-2 max-h-64 overflow-y-auto"
    >
      <table class="w-full text-sm">
        <thead class="text-left text-muted">
          <tr>
            <th class="py-1 pr-3 font-normal">
              {{ t('chart.date') }}
            </th>
            <th class="py-1 pr-3 text-right font-normal">
              {{ t('signals.load.title') }}
            </th>
            <th class="py-1 pr-3 text-right font-normal">
              {{ t('signals.load.days.measured') }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-default">
          <tr
            v-for="row in rows"
            :key="row.date"
          >
            <td class="py-1 pr-3 text-default">
              {{ rowDate(row.date) }}
            </td>
            <td class="py-1 pr-3 text-right text-default tabular-nums">
              <template v-if="row.strain === null || row.strainBand === null">
                –
              </template>
              <template v-else>
                {{ strainText(row.strain) }} <span class="text-muted">{{ t(`scores.bands.strain.${row.strainBand}`) }}</span>
              </template>
            </td>
            <td class="py-1 pr-3 text-right text-default tabular-nums">
              {{ row.whole ? measuredText(row) : t('signals.load.days.partialTime', { time: measuredText(row) }) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
