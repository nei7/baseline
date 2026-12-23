<script setup lang="ts">
import { PIECE_MIN, STRESS_MOST } from '@baseline/shared'

/**
 * The level of the stress of the body through one day: a thin bar for every five minutes spent awake
 * and still, on the whole of its scale from 0 to 3, in the colour of its band. Where the body moved
 * or slept, or nothing measured it, there is no bar: a gap is not a calm stretch. The legend of the
 * bands stands under the chart, with the time at each (LevelBar). Pointing at the chart (or tapping
 * it) shows the nearest piece, and the same is there as a table, hour by hour.
 */
const props = withDefaults(
  defineProps<{
    /** One level for each piece of the day, from midnight. null: it has none. */
    levels: readonly (number | null)[]
    /** What the chart shows, for people who cannot see it. */
    label: string
    height?: number
  }>(),
  { height: 168 }
)

const { t } = useI18n()

const frame = ref<HTMLElement | null>(null)
const { width: measured } = useElementSize(frame)
const width = computed(() => Math.max(240, measured.value || 320))

const PAD = { left: 28, right: 14, top: 12, bottom: 26 }
/** A bar is never lower than this, so that a level of zero is told from a gap. */
const LEAST = 2
const TICKS = Array.from({ length: STRESS_MOST + 1 }, (_, level) => level)
const bottom = computed(() => props.height - PAD.bottom)

const length = computed(() => props.levels.length * PIECE_MIN)
const x = computed(() => linearScale([0, length.value], [PAD.left, width.value - PAD.right]))
const y = computed(() => linearScale([0, STRESS_MOST], [bottom.value, PAD.top]))
const middleOf = (piece: number) => x.value((piece + 0.5) * PIECE_MIN)

const marks = computed(() => levelBars(props.levels))
const bars = computed(() => {
  const room = x.value(PIECE_MIN) - x.value(0)
  // A day has 288 pieces: on a phone a bar is a pixel wide and they touch, and only a wide screen has room between them.
  const wide = room >= 4 ? room - 2 : Math.max(1, room)
  return marks.value.map((mark) => {
    const top = Math.min(y.value(mark.level), bottom.value - LEAST)
    return { ...mark, left: middleOf(mark.piece) - wide / 2, top, wide, tall: bottom.value - top, color: levelColor(mark.band) }
  })
})

/** The hours under the axis: every sixth, and every twelfth where they would not fit. */
const timeTicks = computed(() => {
  const every = width.value >= 300 ? 360 : 720
  const found: { minute: number, x: number, anchor: 'start' | 'middle' | 'end' }[] = []
  for (let minute = 0; minute <= length.value; minute += every) found.push({ minute, x: x.value(minute), anchor: minute === 0 ? 'start' : minute + every > length.value ? 'end' : 'middle' })
  return found
})

const levelText = (level: number) => scoreText('stress', level)
const spanText = (from: number, to: number) => `${minuteText(from)}–${minuteText(Math.min(to, length.value))}`

// ---- pointing at a moment ---------------------------------------------------------------------

const pointed = ref<number | null>(null)

function onPointer(event: PointerEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect()
  pointed.value = marks.value[nearestIndex(marks.value.map(({ piece }) => middleOf(piece)), event.clientX - box.left)]?.piece ?? null
}

const readout = computed(() => {
  const bar = bars.value.find(({ piece }) => piece === pointed.value)
  if (!bar) return null
  const at = middleOf(bar.piece)
  return { ...bar, x: at, left: Math.min(Math.max(at, 70), width.value - 70), time: spanText(bar.piece * PIECE_MIN, (bar.piece + 1) * PIECE_MIN) }
})

const showTable = ref(false)
/** An hour to a row: the lowest and the highest level it had. */
const rows = computed(() => {
  const hour = 60 / PIECE_MIN
  const found: { time: string, text: string }[] = []
  for (let from = 0; from < props.levels.length; from += hour) {
    const there = props.levels.slice(from, from + hour).filter(level => level !== null)
    if (there.length === 0) continue
    const [low, high] = [Math.min(...there), Math.max(...there)]
    found.push({ time: spanText(from * PIECE_MIN, (from + hour) * PIECE_MIN), text: low === high ? levelText(low) : `${levelText(low)}–${levelText(high)}` })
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
        <g
          v-for="tick in TICKS"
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
          v-for="tick in timeTicks"
          :key="tick.minute"
          :x="tick.x"
          :y="height - 6"
          :text-anchor="tick.anchor"
          fill="var(--ui-text-muted)"
          font-size="11"
        >{{ minuteText(tick.minute) }}</text>

        <line
          v-if="readout"
          :x1="readout.x"
          :x2="readout.x"
          :y1="PAD.top"
          :y2="bottom"
          stroke="var(--ui-border-accented)"
          stroke-width="1"
        />
        <rect
          v-for="bar in bars"
          :key="bar.piece"
          :x="bar.left"
          :y="bar.top"
          :width="bar.wide"
          :height="bar.tall"
          :fill="bar.color"
          :fill-opacity="pointed === null || pointed === bar.piece ? 1 : 0.55"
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
        <p class="mt-0.5 flex items-center gap-1.5 text-default">
          <span
            class="size-2 shrink-0 rounded-full"
            :style="{ background: readout.color }"
          />
          <span class="font-medium text-highlighted tabular-nums">{{ t('scores.outOf', { value: levelText(readout.level), most: STRESS_MOST }) }}</span>
          <span class="text-muted">{{ t(`scores.bands.stress.${readout.band}`) }}</span>
        </p>
      </div>
    </div>

    <div class="mt-1 flex justify-end">
      <UButton
        :label="showTable ? t('chart.hideTable') : t('chart.showTable')"
        color="neutral"
        variant="link"
        size="xs"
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
              {{ t('chart.time') }}
            </th>
            <th class="py-1 pr-3 text-right font-normal">
              {{ t('signals.arousal.level') }}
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
