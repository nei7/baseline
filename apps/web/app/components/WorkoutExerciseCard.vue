<script setup lang="ts">
import { type Exercise, type ExerciseHistory, type LocalDate, SET_TYPES, type SetType, type WorkoutExercise, type WorkoutSet, newId, timedTarget } from '@baseline/shared'
import type { DropdownMenuItem } from '@nuxt/ui'

/**
 * One exercise of a workout: what was done last time, what to aim for today, and a row per set.
 * Ticking a set with empty fields takes the suggested numbers, so a set that went to plan is one
 * tap.
 */
const props = defineProps<{
  entry: WorkoutExercise
  exercise: Exercise | undefined
  history: ExerciseHistory | undefined
  /** The day of the workout. */
  date: LocalDate
  /** The workout is going on, so a set counted by time can have a clock. */
  going?: boolean
  /** The set whose clock runs now. */
  timedSetId?: string | null
}>()

const emit = defineEmits<{
  /** The exercise with a change applied; the parent keeps and sends it. */
  update: [entry: WorkoutExercise]
  /** A set was ticked off: time to rest. */
  done: [entry: WorkoutExercise]
  /** Start the clock of a set, towards so many seconds; null counts up. */
  time: [set: WorkoutSet, targetSec: number | null]
  stopTime: []
  remove: []
  swap: []
  /** How is it done? The answer is shown over the workout. */
  preview: [exercise: Exercise]
}>()

const { t, d } = useI18n()
const toast = useToast()

const tracking = computed(() => props.exercise?.tracking ?? 'weight_reps')
const name = computed(() => exerciseName(props.exercise) || t('training.workout.unknownExercise'))
const guide = computed(() => exerciseGuide(props.entry, tracking.value, props.history, props.date))

const shortDate = (date: string) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** One line on what to aim for, in words that say why. */
const aim = computed(() => {
  const suggestion = guide.value.suggestion
  const plan = props.entry.prescription
  if (!plan) return null
  // A timed exercise has no load to build on; the plan's range is the whole guide.
  if (tracking.value === 'duration') return t('training.aim.seconds', { min: plan.repMin, max: plan.repMax })
  if (!suggestion) return null
  if (suggestion.reason === 'first_time') {
    return t(tracking.value === 'bodyweight_reps' ? 'training.aim.firstTimeBodyweight' : 'training.aim.firstTime', { min: plan.repMin, max: plan.repMax })
  }
  const load = suggestion.weightKg === null ? '' : `${tracking.value === 'bodyweight_reps' ? '+' : ''}${formatDecimal(suggestion.weightKg)} kg × `
  const target = `${load}${suggestion.reps}`
  if (suggestion.reason === 'increase') return t('training.aim.increase', { target, max: plan.repMax })
  if (suggestion.reason === 'spare') return t('training.aim.spare', { target })
  if (suggestion.reason === 'after_lighter') return t('training.aim.afterLighter', { target })
  if (suggestion.reason === 'add_reps') return t('training.aim.addReps', { target })
  return t('training.aim.repeat', { target })
})

/** Sets a lighter session would change; none once the first is ticked off or all are light. */
const toLighten = computed(() => {
  const lighter = guide.value.lighter
  const sets = props.entry.sets.filter(set => set.type !== 'warmup')
  if (!lighter || sets.some(set => set.completedAt !== null)) return []
  return sets.filter(set => set.weightKg !== lighter.weightKg || set.reps !== lighter.reps)
})

function lighten() {
  const { weightKg, reps } = guide.value.lighter!
  const ids = new Set(toLighten.value.map(set => set.id))
  withSets(props.entry.sets.map(set => (ids.has(set.id) ? { ...set, weightKg, reps } : set)))
}

/** What a set would be if it went as suggested, or as last time when the plan says nothing. */
function expected(index: number): { weightKg: number | null, reps: number | null, durationSec: number | null } {
  const suggestion = guide.value.suggestion
  const lastSets = (props.history?.sessions[0]?.sets ?? []).filter(set => set.type !== 'warmup')
  const before = lastSets[Math.min(index, lastSets.length - 1)]
  if (suggestion && suggestion.reason !== 'first_time') return { weightKg: suggestion.weightKg, reps: suggestion.reps, durationSec: null }
  return { weightKg: before?.weightKg ?? null, reps: before?.reps ?? suggestion?.reps ?? null, durationSec: before?.durationSec ?? null }
}

/** How long the clock of a set would run. */
const goal = (index: number) => timedTarget(props.entry.sets[index]!.durationSec, expected(index).durationSec, props.entry.prescription, props.exercise?.category ?? 'strength')

const columns = computed(() => {
  if (tracking.value !== 'duration') return 'grid-cols-[2.25rem_1fr_1fr_3.5rem_2.75rem]'
  return props.going ? 'grid-cols-[2.25rem_1fr_5.5rem_2.75rem]' : 'grid-cols-[2.25rem_1fr_2.75rem]'
})

const text = (value: number | null) => (value === null ? undefined : formatDecimal(value))

/** Working sets are numbered; the other kinds get a letter. */
function badge(index: number): string {
  const set = props.entry.sets[index]!
  if (set.type !== 'working') return t(`training.setTypeShort.${set.type}`)
  return String(props.entry.sets.slice(0, index + 1).filter(other => other.type === 'working').length)
}

function withSets(sets: WorkoutSet[]) {
  emit('update', { ...props.entry, sets })
}

function patchSet(index: number, patch: Partial<WorkoutSet>) {
  withSets(props.entry.sets.map((set, at) => (at === index ? { ...set, ...patch } : set)))
}

function toggle(index: number) {
  const set = props.entry.sets[index]!
  if (set.completedAt !== null) return patchSet(index, { completedAt: null })

  const guess = expected(index)
  const filled: WorkoutSet = {
    ...set,
    weightKg: set.weightKg ?? (tracking.value === 'duration' ? null : guess.weightKg),
    reps: tracking.value === 'duration' ? null : (set.reps ?? guess.reps),
    durationSec: tracking.value === 'duration' ? (set.durationSec ?? guess.durationSec) : null
  }
  // A set with a hole in it would quietly spoil "last time" and every number built on it.
  const missing = tracking.value === 'duration'
    ? ((filled.durationSec ?? 0) > 0 ? null : 'training.workout.needSeconds')
    : (filled.reps ?? 0) <= 0 || (tracking.value === 'weight_reps' && filled.weightKg === null)
        ? (tracking.value === 'weight_reps' ? 'training.workout.needWeightAndReps' : 'training.workout.needReps')
        : null
  if (missing) {
    toast.add({ title: t(missing), color: 'neutral', icon: 'i-lucide-pencil' })
    return
  }
  const entry = { ...props.entry, sets: props.entry.sets.map((other, at) => (at === index ? { ...filled, completedAt: new Date().toISOString() } : other)) }
  emit('update', entry)
  emit('done', entry)
}

function addSet() {
  const last = props.entry.sets.at(-1)
  // The next set starts from the one before it: most sets repeat the load.
  withSets([...props.entry.sets, { id: newId(), type: last?.type === 'warmup' ? 'warmup' : 'working', weightKg: last?.weightKg ?? null, reps: null, rir: null, durationSec: null, completedAt: null }])
}

const setMenu = (index: number): DropdownMenuItem[][] => [
  SET_TYPES.map((type: SetType) => ({
    label: t(`training.setType.${type}`),
    type: 'checkbox' as const,
    checked: props.entry.sets[index]?.type === type,
    onUpdateChecked: () => patchSet(index, { type })
  })),
  [{ label: t('training.workout.removeSet'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => withSets(props.entry.sets.filter((_, at) => at !== index)) }]
]

const menu = computed<DropdownMenuItem[][]>(() => [
  [
    ...(props.exercise ? [{ label: t('training.workout.exerciseHistory'), icon: 'i-lucide-chart-no-axes-column', to: `/training/exercises/${props.exercise.id}` }] : []),
    { label: t('training.workout.swapExercise'), icon: 'i-lucide-replace', onSelect: () => emit('swap') }
  ],
  [{ label: t('training.workout.removeExercise'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => emit('remove') }]
])
</script>

<template>
  <UCard>
    <div class="flex items-start justify-between gap-2">
      <div class="min-w-0">
        <h2 class="font-medium text-highlighted">
          {{ name }}
        </h2>
        <p
          v-if="guide.last"
          class="mt-0.5 text-sm text-muted"
        >
          {{ t('training.workout.last', { date: shortDate(guide.last.date), sets: guide.last.text }) }}
        </p>
        <p
          v-if="aim"
          class="mt-0.5 text-sm text-default"
        >
          {{ aim }}
        </p>
        <div
          v-if="guide.lighter && toLighten.length > 0"
          class="mt-1.5 text-sm text-muted"
        >
          <p>{{ t('training.stall.hint', { date: shortDate(guide.lighter.since) }) }}</p>
          <UButton
            :label="t('training.stall.lighten', { target: `${tracking === 'bodyweight_reps' ? '+' : ''}${formatDecimal(guide.lighter.weightKg)} kg × ${guide.lighter.reps}` })"
            icon="i-lucide-feather"
            color="neutral"
            variant="outline"
            size="sm"
            class="mt-1.5"
            @click="lighten"
          />
        </div>
        <p
          v-if="entry.note"
          class="mt-0.5 text-sm text-muted italic"
        >
          {{ entry.note }}
        </p>
        <UButton
          v-if="exercise"
          :label="t('training.workout.preview')"
          :aria-label="t('training.workout.previewOf', { name })"
          icon="i-lucide-circle-help"
          color="neutral"
          variant="outline"
          class="mt-2"
          @click="emit('preview', exercise)"
        />
      </div>
      <UDropdownMenu :items="menu">
        <UButton
          icon="i-lucide-ellipsis-vertical"
          color="neutral"
          variant="ghost"
          :aria-label="t('training.workout.exerciseMenu', { name })"
        />
      </UDropdownMenu>
    </div>

    <div
      v-if="entry.sets.length > 0"
      class="mt-3 grid gap-1.5"
    >
      <div
        class="grid items-center gap-2 text-xs text-muted"
        :class="columns"
        aria-hidden="true"
      >
        <span />
        <template v-if="tracking === 'duration'">
          <span class="text-center">{{ t('training.workout.seconds') }}</span>
          <span
            v-if="going"
            class="text-center"
          >{{ t('training.setClock.label') }}</span>
        </template>
        <template v-else>
          <span class="text-center">{{ tracking === 'bodyweight_reps' ? t('training.workout.addedKg') : t('training.workout.kg') }}</span>
          <span class="text-center">{{ t('training.workout.reps') }}</span>
          <span class="text-center">{{ t('training.workout.rir') }}</span>
        </template>
        <span />
      </div>

      <div
        v-for="(set, index) in entry.sets"
        :key="set.id"
        class="grid items-center gap-2 rounded-md"
        :class="[columns, set.completedAt ? 'bg-primary/10' : '']"
      >
        <UDropdownMenu :items="setMenu(index)">
          <UButton
            :label="badge(index)"
            color="neutral"
            variant="ghost"
            size="sm"
            class="justify-center tabular-nums"
            :aria-label="t('training.workout.setMenu', { n: index + 1, name })"
          />
        </UDropdownMenu>

        <template v-if="tracking === 'duration'">
          <NumberField
            :model-value="set.durationSec"
            integer
            :max="86400"
            :placeholder="text(expected(index).durationSec)"
            :label="t('training.workout.secondsOf', { n: index + 1, name })"
            @update:model-value="patchSet(index, { durationSec: $event })"
          />
          <template v-if="going">
            <UButton
              v-if="timedSetId === set.id"
              :label="t('training.setClock.stop')"
              :aria-label="t('training.setClock.stopOf', { n: index + 1, name })"
              icon="i-lucide-square"
              size="sm"
              class="justify-center"
              @click="emit('stopTime')"
            />
            <UButton
              v-else-if="set.completedAt === null"
              :label="goal(index) === null ? t('training.setClock.start') : formatClock(goal(index)!)"
              :aria-label="t('training.setClock.startOf', { n: index + 1, name })"
              icon="i-lucide-play"
              color="neutral"
              variant="soft"
              size="sm"
              class="justify-center tabular-nums"
              @click="emit('time', set, goal(index))"
            />
            <span v-else />
          </template>
        </template>
        <template v-else>
          <NumberField
            :model-value="set.weightKg"
            :max="2000"
            :placeholder="text(expected(index).weightKg)"
            :label="t('training.workout.weightOf', { n: index + 1, name })"
            @update:model-value="patchSet(index, { weightKg: $event })"
          />
          <NumberField
            :model-value="set.reps"
            integer
            :max="1000"
            :placeholder="text(expected(index).reps)"
            :label="t('training.workout.repsOf', { n: index + 1, name })"
            @update:model-value="patchSet(index, { reps: $event })"
          />
          <NumberField
            :model-value="set.rir"
            integer
            :max="10"
            :placeholder="text(entry.prescription?.targetRir ?? null)"
            :label="t('training.workout.rirOf', { n: index + 1, name })"
            @update:model-value="patchSet(index, { rir: $event })"
          />
        </template>

        <button
          type="button"
          class="flex size-10 items-center justify-center justify-self-center rounded-full border transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
          :class="set.completedAt ? 'border-primary bg-primary text-inverted' : 'border-accented text-dimmed hover:bg-elevated'"
          :aria-pressed="set.completedAt !== null"
          :aria-label="set.completedAt ? t('training.workout.undoSet', { n: index + 1, name }) : t('training.workout.doSet', { n: index + 1, name })"
          @click="toggle(index)"
        >
          <UIcon
            name="i-lucide-check"
            class="size-5"
          />
        </button>
      </div>
    </div>

    <UButton
      :label="t('training.workout.addSet')"
      icon="i-lucide-plus"
      color="neutral"
      variant="ghost"
      size="sm"
      class="mt-2"
      @click="addSet"
    />
  </UCard>
</template>
