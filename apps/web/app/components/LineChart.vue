<script setup lang="ts">
import { type LocalDate, addDays, dateRange, diffDays } from '@baseline/shared'

/**
 * A small chart of values over days: lines, dots, days a value held for, or all of them. Colour
 * only fills the marks; axis labels, the legend and the numbers stay in the text colours. Pointing
 * at the chart (or tapping it) shows the values of the nearest day, and the same data is there as
 * a table.
 */
export interface ChartSeries {
  key: string
  label: string
  /** A CSS colour for the marks. */
  color: string
  /** Spans: every value from its day until its last one, with nothing in between. */
  mark: 'line' | 'dots' | 'spans'
  /** A line without a marker on each point: for a computed line drawn among measured dots. */
  plain?: boolean
  /** A broken line: for another source of the same thing, which has the same colour. */
  dashed?: boolean
  points: { date: LocalDate, value: number, until?: LocalDate }[]
}

const props = withDefaults(
  defineProps<{
    series: ChartSeries[]
    /** What the chart shows, for people who cannot see it. */
    label: string
    unit: string
    height?: number
    digits?: number
    /** Each point stands for the week that begins on its day. */
    weekly?: boolean
    /** Every number has at least this many decimal places, as prices do. */
    places?: number
    /** The screen has all the values next to the chart. */
    noTable?: boolean
    /** The values that are usual, drawn as a band behind the lines, in the colour of the line it belongs to. */
    band?: { low: number, high: number, label: string, color: string } | null
  }>(),
  { height: 220, digits: 1, places: 0, weekly: false, noTable: false, band: null }
)

const { t, d } = useI18n()

const frame = ref<HTMLElement | null>(null)
const { width: measured } = useElementSize(frame)
const width = computed(() => Math.max(240, measured.value || 320))

const PAD = { left: 44, right: 14, top: 12, bottom: 26 }

const points = computed(() => props.series.flatMap(series => series.points))
const firstDate = computed(() => points.value.reduce((earliest, point) => (point.date < earliest ? point.date : earliest), points.value[0]?.date ?? '1970-01-01'))
const lastDate = computed(() => points.value.reduce((latest, { date, until = date }) => (until > latest ? until : latest), points.value[0]?.date ?? '1970-01-01'))
const spanDays = computed(() => diffDays(firstDate.value, lastDate.value))

const axis = computed(() => {
  const values = [...points.value.map(point => point.value), ...(props.band ? [props.band.low, props.band.high] : [])]
  return niceAxis(Math.min(...values), Math.max(...values))
})
const x = computed(() => linearScale([0, spanDays.value], [PAD.left, width.value - PAD.right]))
const y = computed(() => linearScale(axis.value.domain, [props.height - PAD.bottom, PAD.top]))
const xOf = (date: LocalDate) => x.value(diffDays(firstDate.value, date))

const drawn = computed(() =>
  props.series.map((series) => {
    const marks = [...series.points].sort((a, b) => (a.date < b.date ? -1 : 1)).map(point => ({ ...point, x: xOf(point.date), end: xOf(point.until ?? point.date), y: y.value(point.value) }))
    return { ...series, marks, path: series.mark === 'line' ? linePath(marks) : '' }
  })
)

const shortDate = (date: LocalDate) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'short', timeZone: 'UTC' })
const monthAndYear = (date: LocalDate) => d(new Date(`${date}T12:00:00Z`), { month: 'short', year: 'numeric', timeZone: 'UTC' })
const longDate = (date: LocalDate) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const pointDate = (date: LocalDate) => (props.weekly ? t('chart.week', { date: longDate(date) }) : longDate(date))
const number = (value: number) => formatDecimal(value, props.digits, props.places)
/** A tick may lie between two values the chart would show, such as 7.25, and is not rounded to one of them. */
const tickNumber = (tick: number) => formatDecimal(tick, Math.max(props.digits, 2), props.places)

/** Over this many days the same day comes round again, or nearly, and only the year tells which it is. */
const YEARS_FROM_DAYS = 300
const tickDate = (date: LocalDate) => (spanDays.value > YEARS_FROM_DAYS ? monthAndYear(date) : shortDate(date))

/** Dates under the axis: both ends, and the middle when there is room and something between. */
const dateTicks = computed(() => {
  const ticks: { date: LocalDate, x: number, anchor: 'start' | 'middle' | 'end' }[] = []
  if (spanDays.value === 0) return [...ticks, { date: firstDate.value, x: xOf(firstDate.value), anchor: 'middle' as const }]
  ticks.push({ date: firstDate.value, x: PAD.left, anchor: 'start' })
  if (spanDays.value >= 4 && width.value >= 300) {
    const middle = addDays(firstDate.value, Math.round(spanDays.value / 2))
    ticks.push({ date: middle, x: xOf(middle), anchor: 'middle' })
  }
  ticks.push({ date: lastDate.value, x: width.value - PAD.right, anchor: 'end' })
  return ticks
})

// ---- pointing at a day ------------------------------------------------------------------------

const dates = computed(() => [...new Set(points.value.map(point => point.date))].sort())
/** A value that held for a week is there on each of its days. */
const days = computed(() => [...new Set(points.value.flatMap(({ date, until }) => (until ? dateRange(date, until) : [date])))].sort())
const pointed = ref<LocalDate | null>(null)
const holdsOn = ({ date, until = date }: ChartSeries['points'][number], day: LocalDate | null) => day !== null && date <= day && day <= until

function onPointer(event: PointerEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect()
  const index = nearestIndex(days.value.map(xOf), event.clientX - box.left)
  pointed.value = days.value[index] ?? null
}

const readout = computed(() => {
  const date = pointed.value
  if (!date) return null
  const rows = props.series.flatMap(series => series.points.filter(point => holdsOn(point, date)).map((point, index) => ({ key: `${series.key} ${index}`, label: series.label, color: series.color, value: point.value })))
  const left = Math.min(Math.max(xOf(date), 70), width.value - 70)
  return { date, x: xOf(date), left, rows }
})

const showTable = ref(false)
const tableRows = computed(() => [...dates.value].reverse().map(date => ({ date, values: props.series.map(series => series.points.find(point => point.date === date)?.value ?? null) })))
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
        :aria-label="t('chart.summary', { label, from: longDate(firstDate), to: longDate(lastDate) })"
        class="block touch-pan-y select-none"
        @pointermove="onPointer"
        @pointerdown="onPointer"
        @pointerleave="pointed = null"
      >
        <rect
          v-if="band"
          :x="PAD.left"
          :y="y(band.high)"
          :width="width - PAD.left - PAD.right"
          :height="Math.max(2, y(band.low) - y(band.high))"
          :fill="band.color"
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
          >{{ tickNumber(tick) }}</text>
        </g>
        <text
          v-for="tick in dateTicks"
          :key="tick.date"
          :x="tick.x"
          :y="height - 6"
          :text-anchor="tick.anchor"
          fill="var(--ui-text-muted)"
          font-size="11"
        >{{ tickDate(tick.date) }}</text>

        <line
          v-if="readout"
          :x1="readout.x"
          :x2="readout.x"
          :y1="PAD.top"
          :y2="height - PAD.bottom"
          stroke="var(--ui-border-accented)"
          stroke-width="1"
        />

        <g
          v-for="line in drawn"
          :key="line.key"
        >
          <path
            v-if="line.mark === 'line'"
            :d="line.path"
            fill="none"
            :stroke="line.color"
            stroke-width="2"
            stroke-linejoin="round"
            stroke-linecap="round"
            :stroke-dasharray="line.dashed ? '4 5' : undefined"
          />
          <!-- A ring in the colour of the surface keeps marks apart where they overlap. -->
          <template v-if="line.mark === 'spans'">
            <template
              v-for="mark in line.marks"
              :key="`${mark.date} ${mark.value}`"
            >
              <line
                v-for="ring in [true, false]"
                :key="String(ring)"
                :x1="mark.x"
                :x2="mark.end + 0.01"
                :y1="mark.y"
                :y2="mark.y"
                :stroke="ring ? 'var(--ui-bg)' : line.color"
                :stroke-width="(holdsOn(mark, pointed) ? 9 : 6) + (ring ? 4 : 0)"
                stroke-linecap="round"
              />
            </template>
          </template>
          <template v-else-if="line.mark === 'dots' || (!line.plain && line.marks.length <= 24)">
            <circle
              v-for="mark in line.marks"
              :key="mark.date"
              :cx="mark.x"
              :cy="mark.y"
              :r="pointed === mark.date ? 5.5 : 4"
              :fill="line.color"
              stroke="var(--ui-bg)"
              stroke-width="2"
            />
          </template>
        </g>
      </svg>

      <div
        v-if="readout && readout.rows.length > 0"
        class="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md border border-default bg-default px-2.5 py-1.5 text-xs shadow-md"
        :style="{ left: `${readout.left}px` }"
      >
        <p class="font-medium text-highlighted">
          {{ pointDate(readout.date) }}
        </p>
        <p
          v-for="row in readout.rows"
          :key="row.key"
          class="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-default"
        >
          <span
            class="size-2 rounded-full"
            :style="{ background: row.color }"
          />
          {{ row.label }}: <span class="font-medium tabular-nums">{{ number(row.value) }} {{ unit }}</span>
        </p>
      </div>
    </div>

    <div class="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <ul
        v-if="series.length > 1 || band"
        class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
      >
        <!-- One line needs no name: the chart is called by what it shows. -->
        <li
          v-for="item in series.length > 1 ? series : []"
          :key="item.key"
          class="flex items-center gap-1.5"
        >
          <span
            class="shrink-0 rounded-full"
            :class="{ line: 'h-0.5 w-4', dots: 'size-2', spans: 'h-1.5 w-4' }[item.mark]"
            :style="{ background: item.dashed ? `repeating-linear-gradient(90deg, ${item.color} 0 4px, transparent 4px 6px)` : item.color }"
          />
          <!-- A tracker is called what the person called it, and that may be long. -->
          <span class="min-w-0 wrap-anywhere">{{ item.label }}</span>
        </li>
        <li
          v-if="band"
          class="flex items-center gap-1.5"
        >
          <span
            class="h-2.5 w-4 shrink-0 rounded-sm opacity-30"
            :style="{ background: band.color }"
          />
          {{ band.label }}
        </li>
      </ul>
      <UButton
        v-if="!noTable"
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
            <th
              v-for="item in series"
              :key="item.key"
              class="py-1 pr-3 text-right font-normal"
            >
              {{ item.label }} ({{ unit }})
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-default">
          <tr
            v-for="row in tableRows"
            :key="row.date"
          >
            <td class="py-1 pr-3 text-default">
              {{ pointDate(row.date) }}
            </td>
            <td
              v-for="(value, index) in row.values"
              :key="series[index]?.key"
              class="py-1 pr-3 text-right text-default tabular-nums"
            >
              {{ value === null ? '–' : number(value) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
