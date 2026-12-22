<script setup lang="ts">
import { type NightHeart, STAGES, STAGE_SEC, stageRuns } from '@baseline/shared'

/**
 * One night on the clock of the person: the stages as rows, and under them the pulse as a line and
 * its variability as dots. Each of the three has a panel and a scale of its own, and all share the
 * hours. Colour only fills the marks, as in LineChart; pointing at the chart (or tapping it) shows
 * what was measured at that moment, and the same is there as tables.
 */
const props = defineProps<{
  startedAt: string
  endedAt: string
  /** A letter for each half minute since the beginning. null: the tracker sent none. */
  stages: string | null
  heart: NightHeart | null
  timeZone: string
  /** What the chart shows, for people who cannot see it. */
  label: string
}>()

const { t, d } = useI18n()

const frame = ref<HTMLElement | null>(null)
const { width: measured } = useElementSize(frame)
const width = computed(() => Math.max(240, measured.value || 320))

/** The left side has room for the name of a row. */
const PAD = { left: 60, right: 12, top: 4, bottom: 24 }
/** A row of the stages and the mark in it, the line a panel is named in, and the room between panels. */
const [ROW, MARK, NAME, BETWEEN] = [22, 14, 18, 10]
const [PULSE, HRV] = [84, 56]

const start = computed(() => Date.parse(props.startedAt))
const end = computed(() => Date.parse(props.endedAt))
const x = computed(() => linearScale([start.value, end.value], [PAD.left, width.value - PAD.right]))
const clock = (moment: number) => d(new Date(moment), { hour: '2-digit', minute: '2-digit', timeZone: props.timeZone })

// ---- the stages -------------------------------------------------------------------------------

const STEP = STAGE_SEC * 1000
const rows = computed(() => (props.stages ? stageRows(props.stages) : []))
/** The timeline to the end of the night: where it stops more than a minute short, nothing was recorded. */
const letters = computed(() => {
  const whole = Math.floor((end.value - start.value) / STEP)
  const stages = props.stages ?? ''
  return stages === '' || stages.length >= whole - 2 ? stages : stages.padEnd(whole, STAGES.missing)
})
/** Its stretches as moments. The last letter may reach past the end of the night. */
const runs = computed(() => stageRuns(letters.value).map(({ stage, from, to }) => ({ stage, from: start.value + from * STEP, to: Math.min(end.value, start.value + to * STEP) })))
const nameOf = (letter: string) => rows.value.find(row => row.letter === letter)?.name ?? 'missing'
const blocks = computed(() =>
  runs.value.flatMap((run) => {
    const row = rows.value.findIndex(({ letter }) => letter === run.stage)
    const left = x.value(run.from)
    // Half a minute is thinner than a pixel, and still has to be seen.
    return row === -1 ? [] : [{ key: run.from, row, left, wide: Math.max(1, x.value(run.to) - left), color: rows.value[row]!.color }]
  })
)
const missing = computed(() => runs.value.filter(run => run.stage === STAGES.missing).map(run => ({ key: run.from, left: x.value(run.from), wide: Math.max(1, x.value(run.to) - x.value(run.from)) })))

// ---- the pulse --------------------------------------------------------------------------------

/** The pieces the pulse was measured in. The first begins before the night and the last ends after it. */
const pieces = computed(() => {
  const heart = props.heart
  if (!heart) return []
  const [first, every] = [Date.parse(heart.startedAt), heart.everyMin * 60_000]
  return heart.beats.map((beats, index) => {
    const [from, to] = [first + index * every, first + (index + 1) * every]
    return { from, to, x: x.value((Math.max(from, start.value) + Math.min(to, end.value)) / 2), beats, hrv: heart.hrv[index] ?? null }
  })
})
const beats = computed(() => pieces.value.flatMap(piece => piece.beats ?? []))
const hrvs = computed(() => pieces.value.flatMap(piece => piece.hrv ?? []))

// ---- where everything is ----------------------------------------------------------------------

const layout = computed(() => {
  let at = PAD.top
  const panel = (height: number, named: boolean) => {
    const top = at + (named ? NAME : 0)
    at = top + height + BETWEEN
    return { top, bottom: top + height }
  }
  const stages = rows.value.length > 0 ? panel(rows.value.length * ROW, false) : null
  const pulse = beats.value.length > 0 ? panel(PULSE, true) : null
  const hrv = hrvs.value.length > 0 ? panel(HRV, true) : null
  return { stages, pulse, hrv, height: at - BETWEEN + PAD.bottom }
})
const panels = computed(() => [layout.value.stages, layout.value.pulse, layout.value.hrv].flatMap(panel => panel ?? []))

/** A scale of its own for one panel, with whole numbers on it. */
function scaleOf(values: readonly number[], panel: { top: number, bottom: number } | null, count: number) {
  if (!panel) return null
  const { domain, ticks } = niceAxis(Math.min(...values), Math.max(...values), count)
  const y = linearScale(domain, [panel.bottom, panel.top])
  return { ...panel, y, ticks: ticks.filter(tick => Number.isInteger(tick)) }
}
const pulse = computed(() => scaleOf(beats.value, layout.value.pulse, 3))
const hrv = computed(() => scaleOf(hrvs.value, layout.value.hrv, 2))

const pulsePath = computed(() => {
  const { y } = pulse.value ?? {}
  return y ? brokenPath(pieces.value.map(piece => (piece.beats === null ? null : { x: piece.x, y: y(piece.beats) }))) : ''
})
/** Dots that are close together are small, so that each is still one. */
const dotRadius = computed(() => Math.min(3.5, Math.max(1.5, (x.value(5 * 60_000) - x.value(0)) / 2 - 0.5)))
const dots = computed(() => {
  const { y } = hrv.value ?? {}
  return y ? pieces.value.flatMap(piece => (piece.hrv === null ? [] : [{ key: piece.from, x: piece.x, y: y(piece.hrv) }])) : []
})

const marks = computed(() =>
  hourMarks(start.value, end.value, props.timeZone, Math.floor((width.value - PAD.left - PAD.right) / 52)).map((at) => {
    const left = x.value(at)
    return { at, x: left, anchor: left > width.value - PAD.right - 16 ? 'end' as const : 'middle' as const }
  })
)

// ---- pointing at a moment ---------------------------------------------------------------------

const pointed = ref<number | null>(null)

function onPointer(event: PointerEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect()
  const [left, right] = [PAD.left, width.value - PAD.right]
  const share = (Math.min(Math.max(event.clientX - box.left, left), right) - left) / (right - left)
  pointed.value = start.value + share * (end.value - start.value)
}

const readout = computed(() => {
  const at = pointed.value
  if (at === null) return null
  const letter = letters.value[Math.floor((at - start.value) / STEP)]
  const piece = pieces.value.find(({ from, to }) => at >= from && at < to) ?? null
  const left = x.value(at)
  return {
    x: left,
    // Next to the line and not on it: on the side that has more room.
    side: left < width.value / 2 ? 'right' as const : 'left' as const,
    time: clock(at),
    stage: letter === undefined ? null : { name: nameOf(letter), color: rows.value.find(row => row.letter === letter)?.color ?? null },
    beats: piece?.beats ?? null,
    hrv: piece?.hrv ?? null,
    pulseAt: piece && piece.beats !== null && pulse.value ? { x: piece.x, y: pulse.value.y(piece.beats) } : null,
    hrvAt: piece && piece.hrv !== null && hrv.value ? { x: piece.x, y: hrv.value.y(piece.hrv) } : null
  }
})

// ---- the same as tables -----------------------------------------------------------------------

const showTable = ref(false)

/** `25 min`, `0,5 min`, `1 h 5 min`. */
const lengthText = (minutes: number) => (minutes < 60 ? `${formatDecimal(minutes, 1)} min` : formatMinutes(Math.round(minutes)))
const stretches = computed(() => runs.value.map(run => ({ key: run.from, time: `${clock(run.from)}–${clock(run.to)}`, name: nameOf(run.stage), length: lengthText((run.to - run.from) / 60_000) })))

/** How many pieces of the pulse a row of its table covers: half an hour. */
const PER_ROW = 6
const between = (values: readonly number[]) => {
  if (values.length === 0) return '–'
  const [low, high] = [Math.min(...values), Math.max(...values)]
  return low === high ? `${low}` : `${low}–${high}`
}
const halfHours = computed(() => {
  const found: { key: number, time: string, beats: string, hrv: string }[] = []
  for (let from = 0; from < pieces.value.length; from += PER_ROW) {
    const group = pieces.value.slice(from, from + PER_ROW)
    const [pulses, calm] = [group.flatMap(piece => piece.beats ?? []), group.flatMap(piece => piece.hrv ?? [])]
    if (pulses.length + calm.length === 0) continue
    found.push({ key: from, time: `${clock(Math.max(start.value, group[0]!.from))}–${clock(Math.min(end.value, group.at(-1)!.to))}`, beats: between(pulses), hrv: between(calm) })
  }
  return found
})
</script>

<template>
  <div v-if="panels.length > 0">
    <div
      ref="frame"
      class="relative"
    >
      <svg
        :viewBox="`0 0 ${width} ${layout.height}`"
        :width="width"
        :height="layout.height"
        role="img"
        :aria-label="label"
        class="block touch-pan-y select-none"
        @pointermove="onPointer"
        @pointerdown="onPointer"
        @pointerleave="pointed = null"
      >
        <!-- The hours, through every panel. -->
        <g
          v-for="mark in marks"
          :key="mark.at"
        >
          <line
            v-for="panel in panels"
            :key="panel.top"
            :x1="mark.x"
            :x2="mark.x"
            :y1="panel.top"
            :y2="panel.bottom"
            stroke="var(--ui-border)"
            stroke-width="1"
          />
          <text
            :x="mark.x"
            :y="layout.height - 6"
            :text-anchor="mark.anchor"
            fill="var(--ui-text-muted)"
            font-size="11"
          >{{ clock(mark.at) }}</text>
        </g>

        <template v-if="layout.stages">
          <rect
            v-for="gap in missing"
            :key="gap.key"
            :x="gap.left"
            :y="layout.stages.top"
            :width="gap.wide"
            :height="layout.stages.bottom - layout.stages.top"
            fill="var(--ui-bg-accented)"
          />
          <text
            v-for="(row, index) in rows"
            :key="row.name"
            :x="PAD.left - 8"
            :y="layout.stages.top + (index + 0.5) * ROW"
            text-anchor="end"
            dominant-baseline="middle"
            fill="var(--ui-text-muted)"
            font-size="11"
          >{{ t(`nights.stages.${row.name}`) }}</text>
          <rect
            v-for="block in blocks"
            :key="block.key"
            :x="block.left"
            :y="layout.stages.top + block.row * ROW + (ROW - MARK) / 2"
            :width="block.wide"
            :height="MARK"
            :rx="Math.min(2, block.wide / 2)"
            :fill="block.color"
          />
        </template>

        <template
          v-for="panel in [{ scale: pulse, name: t('nights.chart.pulse') }, { scale: hrv, name: t('nights.chart.hrv') }]"
          :key="panel.name"
        >
          <template v-if="panel.scale">
            <text
              :x="PAD.left"
              :y="panel.scale.top - 6"
              fill="var(--ui-text-muted)"
              font-size="11"
            >{{ panel.name }}</text>
            <g
              v-for="tick in panel.scale.ticks"
              :key="tick"
            >
              <line
                :x1="PAD.left"
                :x2="width - PAD.right"
                :y1="panel.scale.y(tick)"
                :y2="panel.scale.y(tick)"
                stroke="var(--ui-border)"
                stroke-width="1"
              />
              <text
                :x="PAD.left - 8"
                :y="panel.scale.y(tick)"
                text-anchor="end"
                dominant-baseline="middle"
                fill="var(--ui-text-muted)"
                font-size="11"
              >{{ tick }}</text>
            </g>
          </template>
        </template>

        <line
          v-for="panel in readout ? panels : []"
          :key="panel.top"
          :x1="readout?.x"
          :x2="readout?.x"
          :y1="panel.top"
          :y2="panel.bottom"
          stroke="var(--ui-border-accented)"
          stroke-width="1"
        />

        <path
          v-if="pulsePath"
          :d="pulsePath"
          fill="none"
          :stroke="areaColor('mind')"
          stroke-width="2"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <!-- A ring in the colour of the surface keeps the dots apart where there is room for one. -->
        <circle
          v-for="dot in dots"
          :key="dot.key"
          :cx="dot.x"
          :cy="dot.y"
          :r="dotRadius"
          :fill="areaColor('mind')"
          stroke="var(--ui-bg)"
          :stroke-width="dotRadius >= 2.5 ? 1 : 0"
        />
        <circle
          v-for="(at, index) in [readout?.pulseAt, readout?.hrvAt].flatMap(point => point ?? [])"
          :key="index"
          :cx="at.x"
          :cy="at.y"
          r="4.5"
          :fill="areaColor('mind')"
          stroke="var(--ui-bg)"
          stroke-width="2"
        />
      </svg>

      <div
        v-if="readout"
        class="pointer-events-none absolute top-0 z-10 rounded-md border border-default bg-default px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md"
        :class="readout.side === 'left' ? '-translate-x-full' : ''"
        :style="{ left: `${readout.x + (readout.side === 'left' ? -10 : 10)}px` }"
      >
        <p class="text-muted tabular-nums">
          {{ readout.time }}
        </p>
        <p
          v-if="readout.stage"
          class="mt-0.5 flex items-center gap-1.5 font-medium text-highlighted"
        >
          <span
            v-if="readout.stage.color"
            class="size-2 rounded-full"
            :style="{ background: readout.stage.color }"
          />
          {{ t(`nights.stages.${readout.stage.name}`) }}
        </p>
        <p
          v-if="readout.beats !== null"
          class="mt-0.5 text-default"
        >
          {{ t('nights.short.restingHr') }}: <span class="font-medium text-highlighted tabular-nums">{{ nightText('restingHr', readout.beats) }}</span>
        </p>
        <p
          v-if="readout.hrv !== null"
          class="mt-0.5 text-default"
        >
          {{ t('nights.short.hrv') }}: <span class="font-medium text-highlighted tabular-nums">{{ nightText('hrv', readout.hrv) }}</span>
        </p>
      </div>
    </div>

    <div class="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <ul
        v-if="rows.length > 0"
        class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"
      >
        <li
          v-for="row in rows"
          :key="row.name"
          class="flex items-center gap-1.5"
        >
          <span
            class="h-2.5 w-4 shrink-0 rounded-sm"
            :style="{ background: row.color }"
          />
          {{ t(`nights.stages.${row.name}`) }}
        </li>
        <li
          v-if="missing.length > 0"
          class="flex items-center gap-1.5"
        >
          <span class="h-2.5 w-4 shrink-0 rounded-sm bg-accented" />
          {{ t('nights.stages.missing') }}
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
                {{ t('nights.chart.stage') }}
              </th>
              <th class="py-1 pr-3 text-right font-normal">
                {{ t('nights.chart.length') }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="row in stretches"
              :key="row.key"
            >
              <td class="py-1 pr-3 text-default tabular-nums">
                {{ row.time }}
              </td>
              <td class="py-1 pr-3 text-default">
                {{ t(`nights.stages.${row.name}`) }}
              </td>
              <td class="py-1 pr-3 text-right text-default tabular-nums">
                {{ row.length }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        v-if="halfHours.length > 0"
        class="max-h-64 overflow-y-auto"
      >
        <table class="w-full text-sm">
          <thead class="text-left text-muted">
            <tr>
              <th class="py-1 pr-3 font-normal">
                {{ t('chart.time') }}
              </th>
              <th class="py-1 pr-3 text-right font-normal">
                {{ t('nights.chart.pulse') }}
              </th>
              <th class="py-1 pr-3 text-right font-normal">
                {{ t('nights.chart.hrv') }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="row in halfHours"
              :key="row.key"
            >
              <td class="py-1 pr-3 text-default tabular-nums">
                {{ row.time }}
              </td>
              <td class="py-1 pr-3 text-right text-default tabular-nums">
                {{ row.beats }}
              </td>
              <td class="py-1 pr-3 text-right text-default tabular-nums">
                {{ row.hrv }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>
