<script setup lang="ts">
import { AREAS, type Habit, type HabitInput, type HabitKind, type HabitSchedule, type HabitTemplate, habitTargetProblem } from '@baseline/shared'
import type { FormError } from '@nuxt/ui'

/**
 * A habit, for creating and for editing. Besides what and how often, it asks for the two things
 * that make a habit stick: after what and where it happens, and its smallest version.
 */
const props = defineProps<{
  /** Editing: the habit as it is. Its kind cannot change. */
  habit?: Habit | null
  /** Creating from the library: what the fields start with. */
  template?: HabitTemplate | null
  submitLabel: string
  loading?: boolean
}>()

const emit = defineEmits<{ submit: [habit: Omit<HabitInput, 'effectiveFrom'>] }>()

const { t } = useI18n()

const source = props.habit ?? null
const template = props.template ?? null
const schedule = source?.schedule ?? template?.schedule ?? { type: 'daily' as const }

const state = reactive({
  name: source?.name ?? template?.name.pl ?? '',
  kind: (source?.kind ?? template?.kind ?? 'boolean') as HabitKind,
  area: source?.area ?? template?.area ?? 'mind',
  unit: source?.unit ?? template?.unit?.pl ?? '',
  target: formatDecimal(source?.target ?? template?.target),
  minimalTarget: formatDecimal(source?.minimalTarget ?? template?.minimalTarget),
  scheduleType: schedule.type,
  days: schedule.type === 'weekdays' ? [...schedule.days] : [1, 3, 5],
  times: schedule.type === 'timesPerWeek' ? schedule.times : 3,
  time: source?.time ?? '',
  cue: source?.cue ?? '',
  minimalLabel: source?.minimalLabel ?? template?.minimalLabel.pl ?? '',
  // Kept by what is recorded elsewhere in the app, so it is not ticked twice.
  autoType: ((source ? source.auto?.type : template?.auto?.type) ?? 'none') as 'none' | 'workout' | 'sleep' | 'journal',
  sleepHours: formatDecimal((source ? source.auto : template?.auto)?.type === 'sleep' ? ((source ? source.auto : template?.auto) as { type: 'sleep', hours: number }).hours : 7)
})

const counted = computed(() => state.kind !== 'boolean')
const hasMinimalTarget = computed(() => state.kind === 'quantity' || state.kind === 'duration')

const kindItems = computed(() => (['boolean', 'quantity', 'duration', 'limit'] as const).map(kind => ({ label: t(`habits.kinds.${kind}`), value: kind })))
const areaItems = computed(() => AREAS.map(area => ({ label: t(`areas.${area}`), value: area })))
const scheduleItems = computed(() => (['daily', 'weekdays', 'timesPerWeek'] as const).map(type => ({ label: t(`habits.schedules.${type}`), value: type })))
const autoItems = computed(() => (['none', 'workout', 'sleep', 'journal'] as const).map(type => ({ label: t(`habits.auto.${type}`), value: type })))
/** A habit made from the library may be kept by one kind of entry; one set up here by any kind. */
const journalKind = (source ? (source.auto?.type === 'journal' ? source.auto.kind : null) : template?.auto?.type === 'journal' ? template.auto.kind : null) ?? null
const timesItems = computed(() => [1, 2, 3, 4, 5, 6].map(n => ({ label: t('habits.form.timesOption', { n }, n), value: n })))

// 2026-12-14 is a Monday; the names come out in the person's language.
const weekdayNames = [1, 2, 3, 4, 5, 6, 7].map(day => ({
  day,
  short: new Intl.DateTimeFormat('pl-PL', { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 11, 13 + day))),
  long: new Intl.DateTimeFormat('pl-PL', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 11, 13 + day)))
}))

function toggleDay(day: number) {
  state.days = state.days.includes(day) ? state.days.filter(other => other !== day) : [...state.days, day].sort((a, b) => a - b)
}

watch(
  () => state.kind,
  (kind) => {
    // A walk is counted in minutes; saves typing the obvious.
    if (kind === 'duration' && state.unit.trim() === '') state.unit = t('habits.form.minutes')
  }
)

function build(): Omit<HabitInput, 'effectiveFrom'> {
  const scheduleValue: HabitSchedule
    = state.scheduleType === 'weekdays' ? { type: 'weekdays', days: state.days } : state.scheduleType === 'timesPerWeek' ? { type: 'timesPerWeek', times: state.times } : { type: 'daily' }
  return {
    name: state.name.trim(),
    kind: state.kind,
    area: state.area,
    unit: counted.value ? state.unit.trim() || null : null,
    target: counted.value ? parseDecimal(state.target) : null,
    minimalTarget: hasMinimalTarget.value ? parseDecimal(state.minimalTarget) : null,
    schedule: scheduleValue,
    time: state.time.slice(0, 5) || null,
    cue: state.cue.trim() || null,
    minimalLabel: state.minimalLabel.trim() || null,
    templateId: source?.templateId ?? template?.id ?? null,
    auto: counted.value || state.autoType === 'none'
      ? null
      : state.autoType === 'workout'
        ? { type: 'workout' }
        : state.autoType === 'journal'
          ? { type: 'journal', kind: journalKind }
          : { type: 'sleep', hours: parseDecimal(state.sleepHours) ?? Number.NaN },
    archived: source?.archivedAt != null
  }
}

const TARGET_MESSAGES: Record<string, string> = { target: 'habits.form.targetInvalid', minimalTarget: 'habits.form.minimalTargetInvalid' }

function validate(): FormError[] {
  const errors: FormError[] = []
  const habit = build()
  if (habit.name === '') errors.push({ name: 'name', message: t('habits.form.nameRequired') })
  if (counted.value && habit.unit === null) errors.push({ name: 'unit', message: t('habits.form.unitRequired') })
  if (Number.isNaN(habit.target)) errors.push({ name: 'target', message: t('habits.form.targetInvalid') })
  else if (Number.isNaN(habit.minimalTarget)) errors.push({ name: 'minimalTarget', message: t('habits.form.minimalTargetInvalid') })
  else {
    const problem = habitTargetProblem({ kind: habit.kind, unit: habit.unit ?? null, target: habit.target ?? null, minimalTarget: habit.minimalTarget ?? null })
    if (problem) errors.push({ name: problem.path, message: t(TARGET_MESSAGES[problem.path] ?? 'habits.form.targetInvalid') })
  }
  if (state.scheduleType === 'weekdays' && state.days.length === 0) errors.push({ name: 'days', message: t('habits.form.daysRequired') })
  if (habit.auto?.type === 'sleep' && !(habit.auto.hours >= 1 && habit.auto.hours <= 14)) errors.push({ name: 'sleepHours', message: t('habits.form.sleepHoursInvalid') })
  return errors
}

function onSubmit() {
  if (validate().length === 0) emit('submit', build())
}
</script>

<template>
  <UForm
    :state="state"
    :validate="validate"
    class="grid gap-5"
    @submit="onSubmit"
  >
    <UFormField
      name="name"
      :label="t('habits.form.name')"
      required
    >
      <UInput
        v-model="state.name"
        :placeholder="t('habits.form.namePlaceholder')"
        maxlength="80"
        class="w-full"
      />
    </UFormField>

    <div class="grid gap-5 sm:grid-cols-2">
      <UFormField
        name="kind"
        :label="t('habits.form.kind')"
        :help="habit ? t('habits.form.kindLocked') : undefined"
      >
        <USelect
          v-model="state.kind"
          :items="kindItems"
          :disabled="!!habit"
          class="w-full"
        />
      </UFormField>
      <UFormField
        name="area"
        :label="t('habits.form.area')"
      >
        <USelect
          v-model="state.area"
          :items="areaItems"
          class="w-full"
        />
      </UFormField>
    </div>

    <div
      v-if="counted"
      class="grid gap-5 sm:grid-cols-3"
    >
      <UFormField
        name="target"
        :label="state.kind === 'limit' ? t('habits.form.limit') : t('habits.form.target')"
        required
      >
        <UInput
          v-model="state.target"
          inputmode="decimal"
          autocomplete="off"
          class="w-full"
        />
      </UFormField>
      <UFormField
        name="unit"
        :label="t('habits.form.unit')"
        required
      >
        <UInput
          v-model="state.unit"
          :placeholder="t('habits.form.unitPlaceholder')"
          maxlength="20"
          class="w-full"
        />
      </UFormField>
      <UFormField
        v-if="hasMinimalTarget"
        name="minimalTarget"
        :label="t('habits.form.minimalTarget')"
        :hint="t('common.optional')"
      >
        <UInput
          v-model="state.minimalTarget"
          inputmode="decimal"
          autocomplete="off"
          class="w-full"
        />
      </UFormField>
    </div>

    <UFormField
      name="scheduleType"
      :label="t('habits.form.schedule')"
    >
      <USelect
        v-model="state.scheduleType"
        :items="scheduleItems"
        class="w-full sm:w-64"
      />
    </UFormField>

    <UFormField
      v-if="state.scheduleType === 'weekdays'"
      name="days"
      :label="t('habits.form.days')"
    >
      <div class="flex flex-wrap gap-2">
        <button
          v-for="weekday in weekdayNames"
          :key="weekday.day"
          type="button"
          :aria-pressed="state.days.includes(weekday.day)"
          :aria-label="weekday.long"
          class="h-11 min-w-11 rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
          :class="state.days.includes(weekday.day) ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
          @click="toggleDay(weekday.day)"
        >
          {{ weekday.short }}
        </button>
      </div>
    </UFormField>

    <UFormField
      v-if="state.scheduleType === 'timesPerWeek'"
      name="times"
      :label="t('habits.form.times')"
    >
      <USelect
        v-model="state.times"
        :items="timesItems"
        class="w-full sm:w-64"
      />
    </UFormField>

    <UFormField
      name="time"
      :label="t('habits.form.time')"
      :hint="t('common.optional')"
      :help="t('habits.form.timeHelp')"
    >
      <UInput
        v-model="state.time"
        type="time"
        class="w-full sm:w-64"
      />
    </UFormField>

    <div
      v-if="!counted"
      class="grid gap-5 sm:grid-cols-[1fr_10rem]"
    >
      <UFormField
        name="autoType"
        :label="t('habits.form.auto')"
        :help="t('habits.form.autoHelp')"
      >
        <USelect
          v-model="state.autoType"
          :items="autoItems"
          class="w-full"
        />
      </UFormField>
      <UFormField
        v-if="state.autoType === 'sleep'"
        name="sleepHours"
        :label="t('habits.form.sleepHours')"
      >
        <UInput
          v-model="state.sleepHours"
          inputmode="decimal"
          autocomplete="off"
          class="w-full"
        />
      </UFormField>
    </div>

    <fieldset class="grid gap-5 rounded-lg border border-default p-4">
      <legend class="px-1 text-sm font-medium text-highlighted">
        {{ t('habits.form.plan') }}
      </legend>
      <p class="-mt-2 text-sm text-muted">
        {{ t('habits.form.planHint') }}
      </p>
      <UFormField
        name="cue"
        :label="t('habits.form.cue')"
        :hint="t('common.optional')"
        :help="template ? t('habits.form.cueExample', { example: template.cueExample.pl }) : t('habits.form.cueHelp')"
      >
        <UInput
          v-model="state.cue"
          maxlength="160"
          class="w-full"
        />
      </UFormField>
      <UFormField
        name="minimalLabel"
        :label="t('habits.form.minimalLabel')"
        :hint="t('common.optional')"
        :help="t('habits.form.minimalLabelHelp')"
      >
        <UInput
          v-model="state.minimalLabel"
          maxlength="120"
          class="w-full"
        />
      </UFormField>
    </fieldset>

    <div>
      <UButton
        type="submit"
        :label="submitLabel"
        :loading="loading"
        size="lg"
      />
    </div>
  </UForm>
</template>
