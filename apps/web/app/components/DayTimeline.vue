<script setup lang="ts">
import { DAY_S, HOUR_S, type TimeDay } from '@baseline/shared'

/**
 * One day on the clock, from midnight to midnight: a row for each thing the day has, all on the same
 * hours. A row is named on the line above its marks, so its colour is never the only sign of what it
 * is. Colour only fills the marks, as in LineChart; pointing at the chart (or tapping it) shows what
 * the day had at that moment, and the same is there as tables.
 */
const props = defineProps<{
  day: TimeDay
  /** The day after, when it is known: its night began on the evening of this one. */
  next: TimeDay | null
  /** What the chart shows, for people who cannot see it. */
  label: string
}>()

const { t } = useI18n()
const said = useTimeText()

const frame = ref<HTMLElement | null>(null)
const { width: measured } = useElementSize(frame)
const width = computed(() => Math.max(240, measured.value || 320))

/** The line a row is named on, the height of its marks, the height of a row of columns, the room between rows, and the line of the hours. */
const [NAME, MARK, COLUMNS, BETWEEN, HOURS] = [18, 14, 32, 8, 22]
/** A look at the phone is thinner than a pixel, and still has to be seen. What is in outline needs room for its inside. */
const [THIN, HOLLOW] = [1.5, 5]
/** Room for an hour under the axis. */
const TICK = 44

const TONES: Record<TimeTone, string> = { mind: areaColor('mind'), strength: areaColor('strength'), organisation: areaColor('organisation'), neutral: 'var(--ui-text-muted)' }

const x = computed(() => linearScale([0, DAY_S], [0, width.value]))
const rows = computed(() => timeRows(props.day, props.next))

/** Where each row is, from the top. */
const placed = computed(() => {
  let at = 0
  return rows.value.map((row) => {
    const mark = ROW_MARKS[row.kind]
    const top = at + NAME
    const bottom = top + (mark === 'columns' ? COLUMNS : MARK)
    at = bottom + BETWEEN
    return { key: `${row.kind} ${row.project ?? ''}`, row, top, bottom, mark, name: said(rowName(row)), color: TONES[ROW_TONES[row.kind]] }
  })
})
const plotBottom = computed(() => placed.value.at(-1)?.bottom ?? 0)
const height = computed(() => plotBottom.value + HOURS)

const drawn = computed(() =>
  placed.value.map((lane) => {
    const { row, top, bottom, mark } = lane
    const blocks = row.stretches.map(({ from, to }, index) => {
      const left = x.value(from)
      return { key: index, left, wide: Math.max(mark === 'outlined' ? HOLLOW : THIN, x.value(to) - left) }
    })
    // The tallest column fills its row: the columns of a day are compared with each other, not with another day.
    const y = linearScale([0, Math.max(1, ...row.hours.map(value => value ?? 0))], [bottom, top + 2])
    const hour = x.value(HOUR_S) - x.value(0)
    const columns = row.hours.flatMap((value, index) => (value ? [{ key: index, path: barPath(x.value(index * HOUR_S) + 1, y(value), hour - 2, bottom) }] : []))
    const unread = row.unreadFrom === null ? null : { left: x.value(row.unreadFrom), wide: width.value - x.value(row.unreadFrom) }
    return { ...lane, blocks, columns, unread, dots: row.points.map(({ at }, index) => ({ key: index, x: x.value(at) })) }
  })
)

const ticks = computed(() =>
  dayTicks(Math.floor(width.value / TICK)).map(hour => ({ hour, x: x.value(hour * HOUR_S), text: clockOf(hour * HOUR_S), anchor: hour === 0 ? 'start' as const : hour === 24 ? 'end' as const : 'middle' as const }))
)

const summary = computed(() => [props.label, ...placed.value.map(({ name, row }) => (row.total ? `${name}, ${row.total}` : name))].join('. '))

// ---- pointing at a moment ---------------------------------------------------------------------

/** Seconds since midnight, and how far down the chart the pointer is. */
const pointed = ref<number | null>(null)
const pointedDown = ref(0)
/** How many pixels from the moment a thing may lie and still be meant: a finger is wider than a minute of the axis. */
const REACH = 6

function onPointer(event: PointerEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect()
  pointed.value = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 1) * DAY_S
  pointedDown.value = event.clientY - box.top
}

const tip = ref<HTMLElement | null>(null)
const { height: tipTall } = useElementSize(tip, { width: 0, height: 0 }, { box: 'border-box' })
/** Room between the box and the row it is about. */
const APART = 4

/** What a line says after the name of its row: when a stretch was, or what was counted in the hour. */
function lineText({ label, done, span, amount, unlocks }: TimeReadoutLine): string {
  if (amount === null) return [label, span, ...(done ? [t('time.done')] : [])].filter(Boolean).join(', ')
  return `${[amount, ...(unlocks === null ? [] : [t('time.unlocks', { n: unlocks }, unlocks)])].join(', ')} (${span})`
}

const readout = computed(() => {
  const second = pointed.value
  if (second === null) return null
  const lines = timeAt(rows.value, props.day, second, (REACH / width.value) * DAY_S).map((line, index) => ({ key: index, lane: placed.value[line.row]!, text: lineText(line) }))
  // The box never lies on the row that is pointed at. It stands over the name of that row, as over a finger, and under its marks where there is no room above.
  const lane = placed.value.findLast(({ top }) => pointedDown.value >= top - NAME) ?? placed.value[0]!
  const over = lane.top - NAME - APART - tipTall.value
  return { x: x.value(second), top: over >= 0 ? over : lane.bottom + APART, share: second / DAY_S, time: clockOf(second), lines }
})

// ---- the same as tables -----------------------------------------------------------------------

const showTable = ref(false)
const stretches = computed(() =>
  stretchTable(rows.value).map((row, index) => ({ key: index, span: row.span, length: row.length, what: [[placed.value[row.row]!.name, row.label].filter(Boolean).join(': '), ...(row.done ? [t('time.done')] : [])].join(', ') }))
)
const hours = computed(() => hourTable(props.day))
</script>

<template>
  <div v-if="placed.length > 0">
    <div
      ref="frame"
      class="relative"
    >
      <svg
        :viewBox="`0 0 ${width} ${height}`"
        :width="width"
        :height="height"
        role="img"
        :aria-label="summary"
        class="block touch-pan-y select-none"
        @pointermove="onPointer"
        @pointerdown="onPointer"
        @pointerleave="pointed = null"
      >
        <g
          v-for="lane in drawn"
          :key="lane.key"
        >
          <rect
            x="0"
            :y="lane.top"
            :width="width"
            :height="lane.bottom - lane.top"
            rx="2"
            fill="var(--ui-bg-elevated)"
          />
          <rect
            v-if="lane.unread"
            :x="lane.unread.left"
            :y="lane.top"
            :width="lane.unread.wide"
            :height="lane.bottom - lane.top"
            rx="2"
            fill="var(--ui-bg-accented)"
          />
          <!-- The hours, through every row. The first and the last are its ends. -->
          <line
            v-for="tick in ticks.slice(1, -1)"
            :key="tick.hour"
            :x1="tick.x"
            :x2="tick.x"
            :y1="lane.top"
            :y2="lane.bottom"
            stroke="var(--ui-border-accented)"
            stroke-width="1"
          />

          <template v-if="lane.mark === 'outlined'">
            <rect
              v-for="block in lane.blocks"
              :key="block.key"
              :x="block.left + 0.75"
              :y="lane.top + 0.75"
              :width="block.wide - 1.5"
              :height="MARK - 1.5"
              rx="2"
              fill="var(--ui-bg)"
              :stroke="lane.color"
              stroke-width="1.5"
            />
            <circle
              v-for="dot in lane.dots"
              :key="dot.key"
              :cx="dot.x"
              :cy="(lane.top + lane.bottom) / 2"
              r="3.5"
              fill="var(--ui-bg)"
              :stroke="lane.color"
              stroke-width="1.5"
            />
          </template>
          <template v-else>
            <rect
              v-for="block in lane.blocks"
              :key="block.key"
              :x="block.left"
              :y="lane.top"
              :width="block.wide"
              :height="MARK"
              :rx="Math.min(2, block.wide / 2)"
              :fill="lane.color"
            />
          </template>
          <path
            v-for="column in lane.columns"
            :key="column.key"
            :d="column.path"
            :fill="lane.color"
          />
        </g>

        <text
          v-for="tick in ticks"
          :key="tick.hour"
          :x="tick.x"
          :y="height - 6"
          :text-anchor="tick.anchor"
          fill="var(--ui-text-muted)"
          font-size="11"
        >{{ tick.text }}</text>

        <line
          v-if="readout"
          :x1="readout.x"
          :x2="readout.x"
          :y1="NAME"
          :y2="plotBottom"
          stroke="var(--ui-text-dimmed)"
          stroke-width="1"
        />
      </svg>

      <!-- The names are text of the page, so a long one is cut and not drawn over its neighbour. The chart says them in its label. -->
      <div
        v-for="lane in placed"
        :key="lane.key"
        class="pointer-events-none absolute inset-x-0 flex items-end justify-between gap-3 pb-0.5 text-xs leading-tight"
        :style="{ top: `${lane.top - NAME}px`, height: `${NAME}px` }"
        aria-hidden="true"
      >
        <span class="min-w-0 truncate text-muted">{{ lane.name }}</span>
        <span
          v-if="lane.row.total"
          class="shrink-0 text-highlighted tabular-nums"
        >{{ lane.row.total }}</span>
      </div>

      <!-- The box slides with the moment from one edge to the other, so it never leaves the chart sideways. -->
      <div
        v-if="readout"
        ref="tip"
        class="pointer-events-none absolute z-10 w-max max-w-full rounded-md border border-default bg-default px-2.5 py-1.5 text-xs shadow-md"
        :style="{ left: `${readout.x}px`, top: `${readout.top}px`, transform: `translateX(-${readout.share * 100}%)` }"
      >
        <p class="text-muted tabular-nums">
          {{ readout.time }}
        </p>
        <p
          v-for="line in readout.lines"
          :key="line.key"
          class="mt-0.5 flex items-baseline gap-1.5 text-default"
        >
          <span
            class="size-2 shrink-0 self-center rounded-full"
            :class="line.lane.mark === 'outlined' ? 'border-[1.5px]' : ''"
            :style="line.lane.mark === 'outlined' ? { borderColor: line.lane.color } : { background: line.lane.color }"
          />
          <span class="min-w-0 wrap-anywhere">{{ line.lane.name }}: <span class="font-medium text-highlighted tabular-nums">{{ line.text }}</span></span>
        </p>
      </div>
    </div>

    <div class="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <ul
        v-if="drawn.some(lane => lane.unread)"
        class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
      >
        <li class="flex items-center gap-1.5">
          <span class="h-2.5 w-4 shrink-0 rounded-sm bg-accented" />
          {{ t('time.chart.unread') }}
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
      class="mt-2 grid gap-4"
    >
      <div
        v-if="stretches.length > 0"
        class="max-h-64 overflow-y-auto"
      >
        <table class="w-full text-sm">
          <thead class="text-left text-muted">
            <tr>
              <th class="py-1 pr-3 font-normal">
                {{ t('chart.time') }}
              </th>
              <th class="py-1 pr-3 font-normal">
                {{ t('time.chart.what') }}
              </th>
              <th class="py-1 pr-3 text-right font-normal">
                {{ t('time.chart.length') }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="row in stretches"
              :key="row.key"
            >
              <td class="py-1 pr-3 whitespace-nowrap text-default tabular-nums">
                {{ row.span }}
              </td>
              <td class="py-1 pr-3 wrap-anywhere text-default">
                {{ row.what }}
              </td>
              <td class="py-1 pr-3 text-right whitespace-nowrap text-default tabular-nums">
                {{ row.length ?? '–' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        v-if="hours.length > 0"
        class="max-h-64 overflow-y-auto"
      >
        <table class="w-full text-sm">
          <thead class="text-left text-muted">
            <tr>
              <th class="py-1 pr-3 font-normal">
                {{ t('chart.time') }}
              </th>
              <template v-if="day.screen">
                <th class="py-1 pr-3 text-right font-normal">
                  {{ t('time.rows.screen') }}
                </th>
                <th class="py-1 pr-3 text-right font-normal">
                  {{ t('time.chart.unlocks') }}
                </th>
              </template>
              <th
                v-if="day.steps"
                class="py-1 pr-3 text-right font-normal"
              >
                {{ t('time.rows.steps') }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="row in hours"
              :key="row.span"
            >
              <td class="py-1 pr-3 text-default tabular-nums">
                {{ row.span }}
              </td>
              <template v-if="day.screen">
                <td class="py-1 pr-3 text-right text-default tabular-nums">
                  {{ row.screen ?? '–' }}
                </td>
                <td class="py-1 pr-3 text-right text-default tabular-nums">
                  {{ row.unlocks ?? '–' }}
                </td>
              </template>
              <td
                v-if="day.steps"
                class="py-1 pr-3 text-right text-default tabular-nums"
              >
                {{ row.steps ?? '–' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
