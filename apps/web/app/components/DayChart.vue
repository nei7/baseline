<script setup lang="ts">
/**
 * A chart within one day or one workout: a line that breaks where nothing was measured, or a bar for
 * each hour. With `days` it is a bar for each day of a week. Colour only fills the marks, as in
 * LineChart; pointing at it (or tapping) shows the values of the nearest moment, and the same data is
 * there as a table.
 */
const props = withDefaults(
  defineProps<{
    /** One value for each piece of time, from the beginning. null: not measured. */
    values: readonly (number | null)[]
    /** How long a piece is, in minutes. */
    every: number
    kind: 'line' | 'bars'
    color: string
    /** What the chart shows, for people who cannot see it. */
    label: string
    unit: string
    /** How a moment is written, given the minutes since the beginning. */
    timeText: (minute: number) => string
    /** Minutes between the labels under the axis. */
    tickEvery: number
    /** A shorter way to write a moment under the axis, where `timeText` is too long for it. */
    tickText?: ((minute: number) => string) | null
    /** Each piece is a day of its own, not a stretch of one: its name stands under its middle, and it is called by that name alone. */
    days?: boolean
    /** How many decimal places a value has. */
    digits?: number
    /** How many pieces a row of the table covers. */
    tableEvery?: number
    /** The values that are usual, drawn as a band behind the line. */
    band?: { low: number, high: number, label: string } | null
    /** Stretches of time to point out, in minutes. */
    spans?: { from: number, to: number }[]
    spansLabel?: string
    /** Single moments to point out, in minutes. */
    moments?: number[]
    momentsLabel?: string
    height?: number
  }>(),
  { tickText: null, days: false, digits: 0, tableEvery: 1, band: null, spans: () => [], spansLabel: '', moments: () => [], momentsLabel: '', height: 200 }
)

const { t } = useI18n()

const frame = ref<HTMLElement | null>(null)
const { width: measured } = useElementSize(frame)
const width = computed(() => Math.max(240, measured.value || 320))

const PAD = { left: 44, right: 14, top: 14, bottom: 26 }
const MAX_BAR = 32
const bottom = computed(() => props.height - PAD.bottom)

const length = computed(() => props.values.length * props.every)
const axis = computed(() => {
  const found = [...props.values.filter(value => value !== null), ...(props.band ? [props.band.low, props.band.high] : []), ...(props.kind === 'bars' ? [0] : [])]
  // Whole numbers only, unless the values have fractions themselves: half a step is not a thing.
  const { domain, ticks } = niceAxis(Math.min(...found), Math.max(...found))
  return { domain, ticks: ticks.filter(tick => props.digits > 0 || Number.isInteger(tick)) }
})
const x = computed(() => linearScale([0, length.value], [PAD.left, width.value - PAD.right]))
const y = computed(() => linearScale(axis.value.domain, [bottom.value, PAD.top]))
const middleOf = (index: number) => x.value((index + 0.5) * props.every)

const path = computed(() => (props.kind === 'line' ? brokenPath(props.values.map((value, index) => (value === null ? null : { x: middleOf(index), y: y.value(value) }))) : ''))
const bars = computed(() => {
  if (props.kind !== 'bars') return []
  // Two pixels of the surface between neighbours, and never a slab: seven days have a lot of room on a wide screen.
  const wide = Math.min(MAX_BAR, Math.max(2, x.value(props.every) - x.value(0) - 2))
  return props.values.flatMap((value, index) => (value === null || value === 0 ? [] : [{ index, path: barPath(middleOf(index) - wide / 2, y.value(value), wide, bottom.value) }]))
})

const timeTicks = computed(() => {
  const ticks: { minute: number, x: number, anchor: 'start' | 'middle' | 'end' }[] = []
  if (props.days) return props.values.map((_, index) => ({ minute: index * props.every, x: middleOf(index), anchor: 'middle' as const }))
  for (let minute = 0; minute <= length.value; minute += props.tickEvery) {
    const last = minute + props.tickEvery > length.value && length.value - minute < props.tickEvery / 3
    ticks.push({ minute, x: x.value(minute), anchor: minute === 0 ? 'start' : last ? 'end' : 'middle' })
  }
  return ticks
})

// ---- pointing at a moment ---------------------------------------------------------------------

const filled = computed(() => props.values.flatMap((value, index) => (value === null ? [] : [index])))
const pointed = ref<number | null>(null)

function onPointer(event: PointerEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect()
  pointed.value = filled.value[nearestIndex(filled.value.map(middleOf), event.clientX - box.left)] ?? null
}

const number = (value: number) => formatDecimal(value, props.digits)
const spanText = (from: number, to: number) => `${props.timeText(from)}–${props.timeText(Math.min(to, length.value))}`
const readout = computed(() => {
  const index = pointed.value
  const value = index === null ? null : (props.values[index] ?? null)
  if (index === null || value === null) return null
  const at = middleOf(index)
  // A piece of a few seconds is a moment, and a day has a name.
  const time = props.every < 1 || props.days ? props.timeText(index * props.every) : spanText(index * props.every, (index + 1) * props.every)
  return { x: at, y: y.value(value), left: Math.min(Math.max(at, 70), width.value - 70), time, value }
})

const showTable = ref(false)
const rows = computed(() => {
  const found: { time: string, text: string }[] = []
  for (let from = 0; from < props.values.length; from += props.tableEvery) {
    const there = props.values.slice(from, from + props.tableEvery).filter(value => value !== null)
    if (there.length === 0) continue
    const [low, high] = [there.reduce((a, b) => Math.min(a, b)), there.reduce((a, b) => Math.max(a, b))]
    const time = props.days ? props.timeText(from * props.every) : spanText(from * props.every, (from + props.tableEvery) * props.every)
    found.push({ time, text: low === high ? number(low) : `${number(low)}–${number(high)}` })
  }
  return found
})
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
        :aria-label="label"
        class="block touch-pan-y select-none"
        @pointermove="onPointer"
        @pointerdown="onPointer"
        @pointerleave="pointed = null"
      >
        <rect
          v-for="span in spans"
          :key="span.from"
          :x="x(span.from)"
          :y="PAD.top"
          :width="Math.max(2, x(span.to) - x(span.from))"
          :height="bottom - PAD.top"
          fill="var(--ui-bg-accented)"
        />
        <rect
          v-if="band"
          :x="PAD.left"
          :y="y(band.high)"
          :width="width - PAD.left - PAD.right"
          :height="Math.max(2, y(band.low) - y(band.high))"
          :fill="color"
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
          >{{ number(tick) }}</text>
        </g>
        <text
          v-for="tick in timeTicks"
          :key="tick.minute"
          :x="tick.x"
          :y="height - 6"
          :text-anchor="tick.anchor"
          fill="var(--ui-text-muted)"
          font-size="11"
        >{{ (tickText ?? timeText)(tick.minute) }}</text>

        <line
          v-if="readout && kind === 'line'"
          :x1="readout.x"
          :x2="readout.x"
          :y1="PAD.top"
          :y2="bottom"
          stroke="var(--ui-border-accented)"
          stroke-width="1"
        />
        <path
          v-if="path"
          :d="path"
          fill="none"
          :stroke="color"
          stroke-width="2"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <path
          v-for="bar in bars"
          :key="bar.index"
          :d="bar.path"
          :fill="color"
          :fill-opacity="pointed === null || pointed === bar.index ? 1 : 0.55"
        />
        <line
          v-for="(moment, index) in moments"
          :key="index"
          :x1="x(moment)"
          :x2="x(moment)"
          :y1="bottom - 10"
          :y2="bottom"
          stroke="var(--ui-text-muted)"
          stroke-width="2"
        />
        <circle
          v-if="readout && kind === 'line'"
          :cx="readout.x"
          :cy="readout.y"
          r="4.5"
          :fill="color"
          stroke="var(--ui-bg)"
          stroke-width="2"
        />
      </svg>

      <div
        v-if="readout"
        class="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-md border border-default bg-default px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md"
        :style="{ left: `${readout.left}px` }"
      >
        <p class="text-muted tabular-nums">
          {{ readout.time }}
        </p>
        <p class="font-medium text-highlighted tabular-nums">
          {{ number(readout.value) }} {{ unit }}
        </p>
      </div>
    </div>

    <div class="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <ul
        v-if="band || spans.length > 0 || moments.length > 0"
        class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
      >
        <li
          v-if="band"
          class="flex items-center gap-1.5"
        >
          <span
            class="h-2.5 w-4 shrink-0 rounded-sm opacity-30"
            :style="{ background: color }"
          />
          {{ band.label }}
        </li>
        <li
          v-if="spans.length > 0"
          class="flex items-center gap-1.5"
        >
          <span class="h-2.5 w-4 shrink-0 rounded-sm bg-accented" />
          {{ spansLabel }}
        </li>
        <li
          v-if="moments.length > 0"
          class="flex items-center gap-1.5"
        >
          <span class="h-2.5 w-0.5 shrink-0 bg-(--ui-text-muted)" />
          {{ momentsLabel }}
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
              {{ days ? t('chart.date') : t('chart.time') }}
            </th>
            <th class="py-1 pr-3 text-right font-normal">
              {{ unit }}
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-default">
          <tr
            v-for="row in rows"
            :key="row.time"
          >
            <td class="py-1 pr-3 text-default tabular-nums">
              {{ row.time }}
            </td>
            <td class="py-1 pr-3 text-right text-default tabular-nums">
              {{ row.text }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
