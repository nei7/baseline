<script setup lang="ts">
import { type HabitKind, type HabitRule, type HabitSchedule, type HabitTry, type LocalDate, TRY_DAYS, sourceOf } from '@baseline/shared'

/**
 * What a rule would have said of the days already lived, before the habit is saved: which of them
 * it would have kept, the number of each, and between which values it mostly lay. The server is
 * asked a moment after the rule stops changing. Nothing is saved by asking, and the habit can be
 * saved without the answer.
 *
 * A day stands as high as its number, under a line at what is asked, so whether it was kept shows
 * in where its bar ends as well as in its colour. A day with nothing to go by is a dot, not a zero.
 */
interface Tried {
  kind: HabitKind
  rule: HabitRule
  target: number | null
  minimalTarget: number | null
  schedule: HabitSchedule
}

const props = defineProps<{
  /** The habit as it would be saved, as far as a rule needs it. null: it makes no sense yet, so there is nothing to ask. */
  habit: Tried | null
}>()

const { t, d } = useI18n()
const api = useApi()
const today = useTodayStore()

/** The answer of the server, with the habit and the day it is about: the fields may have moved on since. */
const answer = ref<{ habit: Tried, date: LocalDate, tried: HabitTry } | null>(null)
const asking = ref(false)
let asked = 0

const ask = useDebounceFn(async () => {
  const mine = ++asked
  const habit = props.habit
  if (habit === null) return
  const date = today.currentDate()
  const tried = await unwrap(api.POST('/api/v1/habits/try', { body: { ...habit, date } })).catch(() => null)
  if (mine !== asked) return
  answer.value = tried === null ? null : { habit, date, tried }
  asking.value = false
}, 600)

watch(
  () => JSON.stringify(props.habit),
  () => {
    // An answer on its way is about a rule that is no longer the one in the form.
    asked++
    answer.value = null
    asking.value = props.habit !== null
    if (props.habit !== null) void ask()
  },
  { immediate: true }
)

const title = computed(() => t('habits.rule.preview.title', { n: TRY_DAYS }))
const days = computed(() => answer.value?.tried.days ?? [])
/** What has to be recorded first, when not one day had everything the rule goes by. */
const needs = computed(() => (answer.value && answer.value.tried.known === 0 ? ruleNeeds(answer.value.habit.rule, days.value) : []))

// ---- the chart --------------------------------------------------------------------------------

const frame = ref<HTMLElement | null>(null)
const { width: measured } = useElementSize(frame)
const width = computed(() => Math.max(240, measured.value || 320))
const HEIGHT = 112
const PAD = { left: 2, right: 2, top: 10, bottom: 22 }
/** A bar is never lower than this, so that a day with a zero is told from a day with nothing to go by. */
const LEAST = 3
const bottom = HEIGHT - PAD.bottom

const threshold = computed(() => (answer.value ? ruleThreshold(answer.value.habit) : null))
const chart = computed(() => tryChart(days.value, threshold.value?.amount ?? null))
const x = computed(() => linearScale([0, Math.max(1, days.value.length)], [PAD.left, width.value - PAD.right]))
const y = linearScale([0, 1], [bottom, PAD.top])
const middleOf = (index: number) => x.value(index + 0.5)

const drawn = computed(() => {
  // Two pixels of the surface between neighbours, and never a slab.
  const wide = Math.min(18, Math.max(2, x.value(1) - x.value(0) - 2))
  return chart.value.bars.map((bar, index) => ({
    ...bar,
    index,
    // A week adds up also over a day with nothing to go by, so such a day can still have a number.
    empty: !bar.known && bar.share === 0,
    path: barPath(middleOf(index) - wide / 2, Math.min(y(bar.share), bottom - LEAST), wide, bottom)
  }))
})
const lineY = computed(() => (chart.value.line === null ? null : y(chart.value.line)))
const lineWords = computed(() => (threshold.value ? t('habits.rule.preview.line', { limit: t(`habits.rule.limits.${threshold.value.limit}`), amount: ruleAmountText(threshold.value.unit, threshold.value.amount) }) : null))

const noon = (date: LocalDate) => new Date(`${date}T12:00:00Z`)
const shortDate = (date: LocalDate) => d(noon(date), { day: 'numeric', month: 'short', timeZone: 'UTC' })
const longDate = (date: LocalDate) => d(noon(date), { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

/** What the rule counted on a day, in words: a line for each condition. Of today it is said as of a day that is still going. */
function linesOf(index: number): string[] {
  const day = days.value[index]
  if (!answer.value || !day) return []
  return countedWords(answer.value.habit, day, day.date !== answer.value.date).map(words => wordsText(words, t))
}

// ---- pointing at a day ------------------------------------------------------------------------

const pointed = ref<number | null>(null)

function onPointer(event: PointerEvent) {
  const box = (event.currentTarget as SVGElement).getBoundingClientRect()
  const index = nearestIndex(drawn.value.map(bar => middleOf(bar.index)), event.clientX - box.left)
  pointed.value = index < 0 ? null : index
}

const readout = computed(() => {
  const bar = pointed.value === null ? undefined : drawn.value[pointed.value]
  if (!bar) return null
  const half = 110
  return { ...bar, lines: linesOf(bar.index).join(' · '), left: Math.max(Math.min(middleOf(bar.index), width.value - half), Math.min(half, width.value / 2)) }
})

const showTable = ref(false)
const rows = computed(() => drawn.value.map(bar => ({ date: bar.date, kept: bar.kept, lines: linesOf(bar.index) })).reverse())

// ---- in words ---------------------------------------------------------------------------------

const someUnknown = computed(() => drawn.value.some(bar => bar.empty))
const usual = computed(() => {
  const found = answer.value
  const unit = found?.habit.rule.all.length === 1 ? sourceOf(found.habit.rule.all[0]!.of)?.unit : undefined
  // What is so or is not on a day has no range to speak of.
  if (!found?.tried.usual || unit === undefined || (unit === 'yes' && !found.habit.rule.weekly)) return null
  return t('habits.rule.preview.usual', { low: ruleUsualText(unit, found.tried.usual.low), high: ruleUsualText(unit, found.tried.usual.high) })
})
</script>

<template>
  <section
    v-if="habit"
    class="min-w-0 rounded-lg border border-default p-4"
    :aria-label="title"
    :aria-busy="asking"
  >
    <p class="text-sm font-medium text-highlighted">
      {{ title }}
    </p>

    <USkeleton
      v-if="asking"
      class="mt-3 h-28 rounded-md"
    />
    <p
      v-else-if="!answer"
      class="mt-2 text-sm text-muted"
    >
      {{ t('habits.rule.preview.failed') }}
    </p>
    <template v-else-if="needs.length > 0">
      <p class="mt-2 text-sm text-muted">
        {{ t('habits.rule.preview.needsTitle') }}
      </p>
      <ul class="mt-1 list-disc pl-5 text-sm text-default">
        <li
          v-for="need in needs"
          :key="need"
        >
          {{ t(`habits.rule.preview.needs.${need}`) }}
        </li>
      </ul>
    </template>
    <template v-else>
      <div
        ref="frame"
        class="relative mt-3"
      >
        <svg
          :viewBox="`0 0 ${width} ${HEIGHT}`"
          :width="width"
          :height="HEIGHT"
          role="img"
          :aria-label="t('chart.summary', { label: title, from: longDate(days[0]?.date ?? answer.date), to: longDate(answer.date) })"
          class="block max-w-full touch-pan-y select-none"
          @pointermove="onPointer"
          @pointerdown="onPointer"
          @pointerleave="pointed = null"
        >
          <line
            :x1="PAD.left"
            :x2="width - PAD.right"
            :y1="bottom + 0.5"
            :y2="bottom + 0.5"
            stroke="var(--ui-border)"
            stroke-width="1"
          />
          <template
            v-for="bar in drawn"
            :key="bar.date"
          >
            <circle
              v-if="bar.empty"
              :cx="middleOf(bar.index)"
              :cy="bottom - 4"
              r="1.5"
              fill="var(--ui-text-dimmed)"
            />
            <path
              v-else
              :d="bar.path"
              :fill="bar.kept ? 'var(--ui-primary)' : 'var(--ui-bg-accented)'"
              :fill-opacity="pointed === null || pointed === bar.index ? 1 : 0.55"
            />
          </template>
          <line
            v-if="lineY !== null"
            :x1="PAD.left"
            :x2="width - PAD.right"
            :y1="lineY"
            :y2="lineY"
            stroke="var(--ui-text-muted)"
            stroke-width="1"
            stroke-dasharray="4 3"
          />
          <text
            v-if="days.length > 0"
            :x="PAD.left"
            :y="HEIGHT - 6"
            text-anchor="start"
            fill="var(--ui-text-muted)"
            font-size="11"
          >{{ shortDate(days[0]!.date) }}</text>
          <text
            v-if="days.length > 1"
            :x="width - PAD.right"
            :y="HEIGHT - 6"
            text-anchor="end"
            fill="var(--ui-text-muted)"
            font-size="11"
          >{{ shortDate(days[days.length - 1]!.date) }}</text>
        </svg>

        <div
          v-if="readout"
          class="pointer-events-none absolute top-0 z-10 max-w-56 -translate-x-1/2 rounded-md border border-default bg-default px-2.5 py-1.5 text-xs shadow-md"
          :style="{ left: `${readout.left}px` }"
        >
          <p class="font-medium text-highlighted">
            {{ longDate(readout.date) }}
          </p>
          <p class="mt-0.5 text-default tabular-nums">
            {{ readout.lines }}
          </p>
          <p
            v-if="readout.kept"
            class="mt-0.5 text-muted"
          >
            {{ t('habits.status.done') }}
          </p>
        </div>
      </div>

      <div class="mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <li class="flex items-center gap-1.5">
            <span class="size-2.5 shrink-0 rounded-sm bg-primary" />{{ t('habits.status.done') }}
          </li>
          <li class="flex items-center gap-1.5">
            <span class="size-2.5 shrink-0 rounded-sm bg-accented" />{{ t('habits.rule.preview.other') }}
          </li>
          <li
            v-if="someUnknown"
            class="flex items-center gap-1.5"
          >
            <span class="size-1 shrink-0 rounded-full bg-current text-dimmed" />{{ t('habits.rule.preview.unknown') }}
          </li>
          <li
            v-if="lineWords && lineY !== null"
            class="flex items-center gap-1.5"
          >
            <span class="w-4 shrink-0 border-t border-dashed border-current" />{{ lineWords }}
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
                {{ t('habits.rule.preview.counted') }}
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-default">
            <tr
              v-for="row in rows"
              :key="row.date"
            >
              <td class="py-1 pr-3 text-default">
                {{ longDate(row.date) }}
              </td>
              <!-- Each thing said is a piece of its own, so a narrow column breaks between them and not inside a number. -->
              <td class="py-1 pr-3 text-right text-default tabular-nums">
                <div class="flex flex-wrap justify-end gap-x-1">
                  <span
                    v-for="(line, at) in row.lines"
                    :key="at"
                  >{{ at > 0 ? '· ' : '' }}{{ line }}</span>
                  <span
                    v-if="row.kept"
                    class="text-muted"
                  >· {{ t('habits.status.done') }}</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="mt-3 grid gap-1 text-sm text-default">
        <p>{{ answer.tried.kept > 0 ? t('habits.rule.preview.kept', { n: answer.tried.kept }, answer.tried.kept) : t('habits.rule.preview.keptNone') }}</p>
        <!-- Under a line a bar reads as the number of its day, which over a week it is not. -->
        <p
          v-if="answer.habit.rule.weekly && lineY !== null"
          class="text-muted"
        >
          {{ t('habits.rule.preview.weekly') }}
        </p>
        <p
          v-if="answer.tried.known < days.length"
          class="text-muted"
        >
          {{ t('habits.rule.preview.known', { known: answer.tried.known, n: days.length }) }}
        </p>
        <p
          v-if="usual"
          class="text-muted"
        >
          {{ usual }}
        </p>
      </div>
    </template>
  </section>
</template>
