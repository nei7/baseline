<script setup lang="ts">
import { type HabitLogInput, type TodayHabit, isAtMost, isKept } from '@baseline/shared'
import type { DropdownMenuItem } from '@nuxt/ui'

/**
 * One habit on the day's list. The common case is one tap: the round button keeps the habit (or
 * takes that back). Amounts get plus and minus; everything else is behind the menu.
 *
 * A habit kept by a rule says what the rule counted so far next to what it asks for. It can still
 * be ticked by hand, and what is ticked by hand has the last word.
 */
const props = defineProps<{
  item: TodayHabit
  /** A hard day: the tap records the minimal version, and the row shows what that is. */
  hard?: boolean
  /** A notification about this habit led here: the row comes into view and stands out for a moment. */
  marked?: boolean
}>()

const emit = defineEmits<{
  log: [input: HabitLogInput]
  clear: []
}>()

const { t } = useI18n()

const row = useTemplateRef<HTMLElement>('row')
watch(() => props.marked, marked => marked && row.value?.scrollIntoView({ block: 'center' }), { flush: 'post' })

const habit = computed(() => props.item.habit)
const log = computed(() => props.item.log)
const kept = computed(() => isKept(log.value?.status))
const skipped = computed(() => log.value?.status === 'skipped')
/** The day is as the rule of the habit counted it: nothing was logged by hand. */
const automatic = computed(() => log.value?.auto === true)
/** Kept by something recorded elsewhere (a workout, the hours of the phone), not by a tap here. */
const autoKept = computed(() => automatic.value && kept.value)
const byHand = computed(() => log.value !== null && !automatic.value)
const ruled = computed(() => habit.value.rule !== null)
/** A habit that is kept by staying under something: it does not wait to be done. */
const atMost = computed(() => isAtMost(habit.value))
const counted = computed(() => habit.value.kind !== 'boolean')
/** The amount so far: what was logged, or else what the rule counted. */
const value = computed(() => log.value?.value ?? props.item.counted?.value ?? 0)
const step = computed(() => stepFor(habit.value.kind, habit.value.target))

function toggle() {
  // There is no tap to take back: the workout or the check-in keeps it. The menu can still mark a day off.
  if (autoKept.value) return
  if (byHand.value && (kept.value || skipped.value)) return emit('clear')
  // A limit is kept by confirming the count so far; the others by reaching the target.
  if (habit.value.kind === 'limit') return emit('log', { value: value.value })
  emit('log', { status: props.hard ? 'minimal' : 'done' })
}

function add(amount: number) {
  const next = Math.max(0, Math.round((value.value + amount) * 100) / 100)
  if (next === 0 && habit.value.kind !== 'limit') return emit('clear')
  emit('log', { value: next })
}

const subtitle = computed(() => {
  if (skipped.value) return t('habits.row.skipped')
  if (autoKept.value) return t('habits.row.autoKept')
  if (props.hard && habit.value.minimalLabel) return t('habits.row.minimal', { label: habit.value.minimalLabel })
  return habit.value.cue
})

/** What the rule counted, a line for each condition. Not next to a log by hand, which has the last word. */
const countedLines = computed(() => (byHand.value ? [] : countedWords(habit.value, props.item.counted).map(words => wordsText(words, t))))
/** The count can still change, and the day is not settled yet either way. */
const running = computed(() => countedLines.value.length > 0 && props.item.counted?.final === false && !kept.value && log.value?.status !== 'missed')

const amount = computed(() => {
  // What a rule counted is said in its own words.
  if (!counted.value || countedLines.value.length > 0) return ''
  const goal = props.hard && habit.value.minimalTarget !== null ? habit.value.minimalTarget : habit.value.target
  // A rule that has counted nothing yet has no number, which is not a zero.
  const soFar = ruled.value && !log.value ? '–' : formatDecimal(value.value)
  return `${soFar} / ${formatDecimal(goal)} ${habit.value.unit ?? ''}`.trim()
})

const streak = computed(() => {
  const { streak: length, streakUnit } = props.item.stats
  if (length < 2) return null
  return streakUnit === 'weeks' ? t('habits.streakWeeks', { n: length }, length) : t('habits.streakDays', { n: length }, length)
})

const menu = computed<DropdownMenuItem[][]>(() => [
  [
    ...(habit.value.minimalLabel || habit.value.minimalTarget !== null
      ? [{ label: t('habits.row.doMinimal'), icon: 'i-lucide-feather', onSelect: () => emit('log', { status: 'minimal' }) }]
      : []),
    { label: t('habits.row.skip'), icon: 'i-lucide-moon', onSelect: () => emit('log', { status: 'skipped' }) },
    ...(byHand.value ? [{ label: t('habits.row.undo'), icon: 'i-lucide-undo-2', onSelect: () => emit('clear') }] : [])
  ],
  [{ label: t('habits.row.details'), icon: 'i-lucide-chart-no-axes-column', to: `/habits/${habit.value.id}` }]
])

const toggleLabel = computed(() => {
  if (autoKept.value) return t('habits.row.autoKeptNamed', { name: habit.value.name })
  return byHand.value && (kept.value || skipped.value) ? t('habits.row.undoNamed', { name: habit.value.name }) : t('habits.row.keepNamed', { name: habit.value.name })
})
</script>

<template>
  <li
    ref="row"
    class="flex items-center gap-3 py-3 outline-offset-4 outline-primary/60"
    :class="{ 'rounded-lg outline-2': marked }"
    :aria-current="marked ? 'true' : undefined"
  >
    <!-- A habit with "at most" is being counted, not waiting to be done: its button is no empty box to tick. -->
    <button
      type="button"
      :aria-label="toggleLabel"
      :aria-pressed="kept"
      :aria-disabled="autoKept"
      class="flex size-11 shrink-0 items-center justify-center rounded-full border-2 transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
      :class="kept ? 'border-primary bg-primary text-inverted' : skipped ? 'border-default bg-elevated text-muted' : atMost ? 'border-dashed border-accented text-dimmed hover:border-primary' : 'border-accented text-transparent hover:border-primary'"
      @click="toggle"
    >
      <UIcon
        :name="skipped ? 'i-lucide-moon' : log?.status === 'minimal' ? 'i-lucide-feather' : atMost && !kept ? 'i-lucide-gauge' : 'i-lucide-check'"
        class="size-5"
      />
    </button>

    <div class="min-w-0 flex-1">
      <p class="flex items-center gap-2 font-medium text-highlighted">
        <!-- The area is shown by a mark; the name stays in the text colour. -->
        <span
          class="size-2 shrink-0 rounded-full"
          :style="{ background: areaColor(habit.area) }"
          :title="t(`areas.${habit.area}`)"
        />
        <span
          class="truncate"
          :class="{ 'text-muted line-through decoration-1': kept }"
        >{{ habit.name }}</span>
      </p>
      <p
        v-if="subtitle || amount || streak || countedLines.length > 0"
        class="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted"
      >
        <span
          v-if="amount"
          class="tabular-nums"
        >{{ amount }}</span>
        <span
          v-for="(line, index) in countedLines"
          :key="index"
          class="tabular-nums"
        >{{ line }}</span>
        <span v-if="running">{{ t('habits.rule.running') }}</span>
        <span
          v-if="subtitle"
          class="truncate"
        >{{ subtitle }}</span>
        <span
          v-if="streak"
          class="inline-flex items-center gap-1"
        >
          <UIcon
            name="i-lucide-flame"
            class="size-3.5"
          />{{ streak }}
        </span>
      </p>
    </div>

    <!-- An amount a rule counts is not typed in. Once it is logged by hand, it can be changed by hand. -->
    <div
      v-if="counted && !skipped && (!ruled || byHand)"
      class="flex shrink-0 items-center gap-1"
    >
      <UButton
        icon="i-lucide-minus"
        color="neutral"
        variant="soft"
        size="lg"
        :disabled="value <= 0"
        :aria-label="t('habits.row.less', { name: habit.name })"
        @click="add(-step)"
      />
      <UButton
        icon="i-lucide-plus"
        color="neutral"
        variant="soft"
        size="lg"
        :aria-label="t('habits.row.more', { name: habit.name })"
        @click="add(step)"
      />
    </div>

    <UDropdownMenu :items="menu">
      <UButton
        icon="i-lucide-ellipsis-vertical"
        color="neutral"
        variant="ghost"
        :aria-label="t('habits.row.menu', { name: habit.name })"
      />
    </UDropdownMenu>
  </li>
</template>
