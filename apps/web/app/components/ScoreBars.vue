<script setup lang="ts">
import { LEVEL_BANDS, type LocalDate, STRAIN_BANDS, addDays, diffDays } from '@baseline/shared'

/**
 * One score of each of some days as a bar, on the whole of its scale. A bar has the colour of its
 * band, and the bands have an order, so the height of a bar says the same as its colour, and the
 * word for the band is in the legend, under the pointer and in the table. Colour only fills the
 * marks, as in LoadChart; pointing at a day (or tapping it) shows its number and its word.
 */
const props = withDefaults(
  defineProps<{
    bars: readonly ScoreBar[]
    /** Which score: its scale, the colours of its bands and their words. */
    kind: ScoreKind
    from: LocalDate
    to: LocalDate
    /** What a bar is, in a word or two: the head of its column in the table. */
    name: string
    /** What the chart shows, for people who cannot see it. */
    label: string
    height?: number
  }>(),
  { height: 168 }
)

const { t, d } = useI18n()

const frame = ref<HTMLElement | null>(null)
const { width: measured } = useElementSize(frame)
const width = computed(() => Math.max(240, measured.value || 320))

const PAD = { left: 36, right: 14, top: 12, bottom: 26 }
/** A bar is never lower than this, so that a day with a zero is told from one without a score. */
const LEAST = 3
const bottom = computed(() => props.height - PAD.bottom)

const most = computed(() => SCORE_MOST[props.kind])
const ticks = computed(() => SCORE_TICKS[props.kind])
const count = computed(() => diffDays(props.from, props.to) + 1)
const x = computed(() => linearScale([0, count.value], [PAD.left, width.value - PAD.right]))
const y = computed(() => linearScale([0, most.value], [bottom.value, PAD.top]))
const middleOf = (index: number) => x.value(index + 0.5)

const bandWord = (band: ScoreBar['band']) => t(`scores.bands.${props.kind}.${band}`)
const drawn = computed(() => {
  // Two pixels of the surface between neighbours, and never a slab.
  const wide = Math.min(24, Math.max(2, x.value(1) - x.value(0) - 2))
  return props.bars.map(bar => ({
    ...bar,
    color: bandColor(props.kind, bar.band),
    path: barPath(middleOf(bar.index) - wide / 2, Math.min(y.value(bar.value), bottom.value - LEAST), wide, bottom.value)
  }))
})
/** Every band of the scale in its order, whether a day shown has it or not: the order is part of how they are told apart. */
const keys = computed(() => {
  const bands: readonly ScoreBar['band'][] = props.kind === 'strain' ? STRAIN_BANDS : LEVEL_BANDS
  return bands.map(band => ({ band, color: bandColor(props.kind, band), word: bandWord(band) }))
})

const noon = (date: LocalDate) => new Date(`${date}T12:00:00Z`)
const shortDate = (date: LocalDate) => d(noon(date), { day: 'numeric', month: 'short', timeZone: 'UTC' })
const longDate = (date: LocalDate) => d(noon(date), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
/** In the table: the year only where it is not that of the last day. */
const rowDate = (date: LocalDate) => d(noon(date), { day: 'numeric', month: 'long', year: yearSaid(date, props.to), timeZone: 'UTC' })

/** Dates under the axis: both ends, and the middle when there is room. */
const dateTicks = computed(() => {
  const found: { date: LocalDate, x: number, anchor: 'start' | 'middle' | 'end' }[] = [{ date: props.from, x: PAD.left, anchor: 'start' }]
  const middle = Math.floor(count.value / 2)
  if (count.value >= 5 && width.value >= 300) found.push({ date: addDays(props.from, middle), x: middleOf(middle), anchor: 'middle' })
  if (count.value > 1) found.push({ date: props.to, x: width.value - PAD.right, anchor: 'end' })
  return found
})

const valueText = (value: number) => t('scores.outOf', { value: scoreText(props.kind, value), most: most.value })

// ---- pointing at a day ------------------------------------------------------------------------

const pointed = ref<LocalDate | null>(null)

function onPointer(event: PointerEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect()
  pointed.value = props.bars[nearestIndex(props.bars.map(({ index }) => middleOf(index)), event.clientX - box.left)]?.date ?? null
}

const readout = computed(() => {
  const bar = drawn.value.find(({ date }) => date === pointed.value)
  if (!bar) return null
  const half = 84
  return { ...bar, left: Math.max(Math.min(middleOf(bar.index), width.value - half), Math.min(half, width.value / 2)) }
})

const showTable = ref(false)
const rows = computed(() => [...props.bars].reverse())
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
          v-for="bar in drawn"
          :key="bar.date"
          :d="bar.path"
          :fill="bar.color"
          :fill-opacity="pointed === null || pointed === bar.date ? 1 : 0.55"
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
          <span class="font-medium tabular-nums">{{ valueText(readout.value) }}</span>
          <span class="text-muted">{{ bandWord(readout.band) }}</span>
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
              {{ name }}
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
              {{ scoreText(kind, row.value) }} <span class="text-muted">{{ bandWord(row.band) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
