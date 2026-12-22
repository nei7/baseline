<script setup lang="ts">
import { type LocalDate, addDays, diffDays } from '@baseline/shared'
import type { Axis } from '~/utils/chart'

/**
 * A bar for each night, or for each week: in parts that stand on one another from the bottom up, or
 * hanging between two values on an axis that runs downwards, as the hours of a night do. Colour only
 * fills the marks, as in LineChart; pointing at a bar (or tapping it) shows what it stands for, and
 * the same is there as a table.
 */
export interface NightBar {
  date: LocalDate
  /** From the bottom up when they stand on one another. */
  parts: { color: string, low: number, high: number }[]
  /** What the bar says in words, a text for each of `columns`. */
  cells: string[]
}

export interface BarColumn {
  label: string
  /** The colour of the part it names, when it names one. */
  color?: string
}

const props = withDefaults(
  defineProps<{
    bars: NightBar[]
    columns: BarColumn[]
    axis: Axis
    tickText: (tick: number) => string
    kind: 'stacked' | 'hanging'
    /** What the chart shows, for people who cannot see it. */
    label: string
    /** The first and the last day of the axis. Left out, they are those of the bars. */
    from?: LocalDate
    to?: LocalDate
    /** Each bar stands for the week that begins on its day. */
    weekly?: boolean
    /** Values that are usual, drawn as bands behind the bars. */
    bands?: { low: number, high: number }[]
    bandsLabel?: string
    bandColor?: string
    height?: number
  }>(),
  { from: undefined, to: undefined, weekly: false, bands: () => [], bandsLabel: '', bandColor: 'var(--ui-bg-accented)', height: 200 }
)

const { t, d } = useI18n()

const frame = ref<HTMLElement | null>(null)
const { width: measured } = useElementSize(frame)
const width = computed(() => Math.max(240, measured.value || 320))

const PAD = { left: 44, right: 14, top: 12, bottom: 26 }
const bottom = computed(() => props.height - PAD.bottom)

const first = computed(() => props.from ?? props.bars[0]?.date ?? '1970-01-01')
const last = computed(() => props.to ?? props.bars.at(-1)?.date ?? first.value)
const every = computed(() => (props.weekly ? 7 : 1))
/** The room of one bar, and the bar in it: thin, with two pixels of the surface to the next one. */
const slot = computed(() => (width.value - PAD.left - PAD.right) / (Math.round(diffDays(first.value, last.value) / every.value) + 1))
const wide = computed(() => Math.max(1.5, Math.min(24, slot.value - 2)))
const middleOf = (date: LocalDate) => PAD.left + (diffDays(first.value, date) / every.value + 0.5) * slot.value
const y = computed(() => linearScale(props.axis.domain, props.kind === 'hanging' ? [PAD.top, bottom.value] : [bottom.value, PAD.top]))

const drawn = computed(() =>
  props.bars.map((bar) => {
    const left = middleOf(bar.date) - wide.value / 2
    const pieces: { color: string, top: number, tall: number, path: string }[] = []
    for (const part of bar.parts) {
      if (!(part.high > part.low)) continue
      const [a, b] = [y.value(part.low), y.value(part.high)]
      const [top, foot] = [Math.min(a, b), Math.max(a, b)]
      // Two pixels of the surface between a part and the one it stands on, and no part too thin to see.
      const base = props.kind === 'hanging' || pieces.length === 0 ? foot : foot - 2
      pieces.push({ color: part.color, top: Math.min(top, base - 1), tall: Math.max(props.kind === 'hanging' ? 2 : 1, base - top), path: '' })
    }
    // Only the upper end of the whole bar is round.
    const top = props.kind === 'stacked' ? pieces.at(-1) : undefined
    if (top) top.path = barPath(left, top.top, wide.value, top.top + top.tall)
    return { date: bar.date, left, pieces }
  })
)

const longSpan = computed(() => first.value.slice(0, 4) !== last.value.slice(0, 4))
const shortDate = (date: LocalDate) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'short', year: longSpan.value ? 'numeric' : undefined, timeZone: 'UTC' })
const longDate = (date: LocalDate) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const barDate = (date: LocalDate) => (props.weekly ? t('chart.week', { date: longDate(date) }) : longDate(date))

/** Dates under the axis: both ends, and the middle when there is room and something between. */
const dateTicks = computed(() => {
  const span = diffDays(first.value, last.value)
  if (span === 0) return [{ date: first.value, x: middleOf(first.value), anchor: 'middle' as const }]
  const middle = addDays(first.value, Math.round(span / every.value / 2) * every.value)
  return [
    { date: first.value, x: PAD.left, anchor: 'start' as const },
    ...(span >= 4 * every.value && width.value >= 300 ? [{ date: middle, x: middleOf(middle), anchor: 'middle' as const }] : []),
    { date: last.value, x: width.value - PAD.right, anchor: 'end' as const }
  ]
})

// ---- pointing at a bar ------------------------------------------------------------------------

const pointed = ref<LocalDate | null>(null)

function onPointer(event: PointerEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect()
  pointed.value = props.bars[nearestIndex(props.bars.map(bar => middleOf(bar.date)), event.clientX - box.left)]?.date ?? null
}

const readout = computed(() => {
  const bar = props.bars.find(({ date }) => date === pointed.value)
  if (!bar) return null
  return { date: bar.date, left: Math.min(Math.max(middleOf(bar.date), 80), width.value - 80), rows: props.columns.map((column, index) => ({ ...column, text: bar.cells[index] ?? '' })) }
})

const keys = computed(() => props.columns.filter(column => column.color))
const showTable = ref(false)
/** A table of more than two numbers a row fits a phone only in smaller letters, closer together. */
const tight = computed(() => props.columns.length > 2)
const room = computed(() => (tight.value ? 'pr-2 last:pr-0 sm:pr-3 sm:last:pr-3' : 'pr-3'))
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
        :aria-label="t('chart.summary', { label, from: longDate(first), to: longDate(last) })"
        class="block touch-pan-y select-none"
        @pointermove="onPointer"
        @pointerdown="onPointer"
        @pointerleave="pointed = null"
      >
        <rect
          v-for="band in bands"
          :key="band.low"
          :x="PAD.left"
          :y="Math.min(y(band.low), y(band.high))"
          :width="width - PAD.left - PAD.right"
          :height="Math.max(2, Math.abs(y(band.high) - y(band.low)))"
          :fill="bandColor"
          fill-opacity="0.16"
        />
        <g
          v-for="tick in axis.ticks"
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
          >{{ tickText(tick) }}</text>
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

        <g
          v-for="bar in drawn"
          :key="bar.date"
          :fill-opacity="pointed === null || pointed === bar.date ? 1 : 0.55"
        >
          <template
            v-for="(piece, index) in bar.pieces"
            :key="index"
          >
            <path
              v-if="piece.path"
              :d="piece.path"
              :fill="piece.color"
            />
            <rect
              v-else
              :x="bar.left"
              :y="piece.top"
              :width="wide"
              :height="piece.tall"
              :rx="kind === 'hanging' ? Math.min(3, wide / 2) : 0"
              :fill="piece.color"
            />
          </template>
        </g>
      </svg>

      <div
        v-if="readout"
        class="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md border border-default bg-default px-2.5 py-1.5 text-xs shadow-md"
        :style="{ left: `${readout.left}px` }"
      >
        <p class="font-medium whitespace-nowrap text-highlighted">
          {{ barDate(readout.date) }}
        </p>
        <p
          v-for="row in readout.rows"
          :key="row.label"
          class="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-default"
        >
          <span
            v-if="row.color"
            class="size-2 rounded-full"
            :style="{ background: row.color }"
          />
          {{ row.label }}: <span class="font-medium tabular-nums">{{ row.text }}</span>
        </p>
      </div>
    </div>

    <div class="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <ul
        v-if="keys.length > 1 || bands.length > 0"
        class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
      >
        <template v-if="keys.length > 1">
          <li
            v-for="key in keys"
            :key="key.label"
            class="flex items-center gap-1.5"
          >
            <span
              class="h-2.5 w-4 shrink-0 rounded-sm"
              :style="{ background: key.color }"
            />
            {{ key.label }}
          </li>
        </template>
        <li
          v-if="bands.length > 0"
          class="flex items-center gap-1.5"
        >
          <span
            class="h-2.5 w-4 shrink-0 rounded-sm opacity-30"
            :style="{ background: bandColor }"
          />
          {{ bandsLabel }}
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
      class="mt-2 max-h-64 overflow-auto"
    >
      <table
        class="w-full"
        :class="tight ? 'text-xs sm:text-sm' : 'text-sm'"
      >
        <thead class="text-left text-muted">
          <tr>
            <th
              class="py-1 font-normal"
              :class="room"
            >
              {{ weekly ? t('chart.weekFrom') : t('chart.date') }}
            </th>
            <th
              v-for="column in columns"
              :key="column.label"
              class="py-1 text-right font-normal"
              :class="room"
            >
              {{ column.label }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-default">
          <tr
            v-for="bar in [...bars].reverse()"
            :key="bar.date"
          >
            <td
              class="py-1 text-default"
              :class="[room, tight ? '' : 'whitespace-nowrap']"
            >
              {{ shortDate(bar.date) }}
            </td>
            <td
              v-for="(cell, index) in bar.cells"
              :key="index"
              class="py-1 text-right whitespace-nowrap text-default tabular-nums"
              :class="room"
            >
              {{ cell }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
