<script setup lang="ts">
import { AREAS, HABIT_SOURCES, type Habit, type HabitInput, type HabitKind, type HabitSchedule, type HabitTemplate, autoOfRule, habitTargetProblem, isAtMost, ruleOfAuto, ruleProblem } from '@baseline/shared'
import type { FormError } from '@nuxt/ui'

/**
 * A habit, for creating and for editing. Besides what and how often, it asks how the habit gets
 * kept (by hand, or by a rule over what the app already records) and for the two things that make
 * a habit stick: after what and where it happens, and its smallest version.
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
const startKind: HabitKind = source?.kind ?? template?.kind ?? 'boolean'
/** What keeps the habit by itself. One from the library, or saved before rules, has the rule its automatic keeping means. */
const saved = source ? (source.rule ?? ruleOfAuto(source.auto)) : ruleOfAuto(template?.auto)
/** A rule this version of the app cannot read: it is shown as it is and goes back to the server untouched. */
const foreign = saved !== null && !readsRule(saved) ? saved : null

const state = reactive({
  name: source?.name ?? template?.name.pl ?? '',
  kind: startKind,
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
  rule: draftOf(foreign ? null : saved, startKind)
})

const counted = computed(() => state.kind !== 'boolean')

/** The rule the fields stand for, and the numbers in it that are no numbers. */
const drafted = computed(() => readDraft(state.rule, state.kind))
const rule = computed(() => foreign ?? drafted.value.rule)
/** A rule over a week is kept once a week and has no smaller version, so neither is asked for. */
const weekly = computed(() => rule.value?.weekly === true)
/** A habit kept by staying under something has nothing to be reminded of. */
const atMost = computed(() => isAtMost({ kind: state.kind, rule: rule.value }))
const hasMinimalTarget = computed(() => (state.kind === 'quantity' || state.kind === 'duration') && !weekly.value)

/** The form of a unit that goes with a target: that of many ("kroków"). */
const MANY = 5
/** An amount counted by a rule is in the unit of what the rule counts, so the unit is not asked for. */
const ruleUnit = computed(() => {
  const name = counted.value && drafted.value.rule ? state.rule.all[0]!.of : null
  return name === null ? null : t(`habits.rule.units.${ruleUnitOf(name, HABIT_SOURCES[name])}`, MANY)
})

/** The habit as far as its rule needs it, for the rule said in words. A rule with a number that is no number has no words. */
const ruled = computed(() => {
  const target = counted.value ? parseDecimal(state.target) : null
  return { kind: state.kind, target: target === null || Number.isNaN(target) ? null : target, rule: drafted.value.problems.length > 0 ? null : rule.value }
})

const kindItems = computed(() => (['boolean', 'quantity', 'duration', 'limit'] as const).map(kind => ({ label: t(`habits.kinds.${kind}`), value: kind })))
const areaItems = computed(() => AREAS.map(area => ({ label: t(`areas.${area}`), value: area })))
const scheduleItems = computed(() => (['daily', 'weekdays', 'timesPerWeek'] as const).map(type => ({ label: t(`habits.schedules.${type}`), value: type })))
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
    // What the rule counts has to go with the new kind.
    state.rule = fittedDraft(state.rule, kind)
  }
)

function build(): Omit<HabitInput, 'effectiveFrom'> {
  const scheduleValue: HabitSchedule = weekly.value
    ? { type: 'timesPerWeek', times: 1 }
    : state.scheduleType === 'weekdays' ? { type: 'weekdays', days: state.days } : state.scheduleType === 'timesPerWeek' ? { type: 'timesPerWeek', times: state.times } : { type: 'daily' }
  return {
    name: state.name.trim(),
    kind: state.kind,
    area: state.area,
    unit: counted.value ? (ruleUnit.value ?? state.unit.trim()) || null : null,
    target: counted.value ? parseDecimal(state.target) : null,
    minimalTarget: hasMinimalTarget.value ? parseDecimal(state.minimalTarget) : null,
    schedule: scheduleValue,
    time: atMost.value ? null : state.time.slice(0, 5) || null,
    cue: state.cue.trim() || null,
    minimalLabel: state.minimalLabel.trim() || null,
    templateId: source?.templateId ?? template?.id ?? null,
    rule: rule.value,
    // The same thing as an app from before rules reads it.
    auto: foreign ? (source?.auto ?? null) : autoOfRule(state.kind, rule.value),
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
  if (!weekly.value && state.scheduleType === 'weekdays' && state.days.length === 0) errors.push({ name: 'days', message: t('habits.form.daysRequired') })
  for (const problem of drafted.value.problems) errors.push({ name: problem.name, message: t(problem.key, problem.named ?? {}) })
  // A rule of a later version is for the server to judge: this version does not know its sources.
  if (!foreign && habit.rule && drafted.value.problems.length === 0) {
    const problem = ruleProblem({ kind: habit.kind, rule: habit.rule, schedule: habit.schedule, minimalTarget: habit.minimalTarget ?? null })
    const said = problem ? fieldProblem(problem, habit.rule) : null
    if (said) errors.push({ name: said.name, message: t(said.key, said.named ?? {}) })
  }
  return errors
}

/** The habit as the preview asks about it. null while something the rule goes by is still wrong, or the rule is not ours to read. */
const tried = computed(() => {
  const habit = build()
  if (foreign || !habit.rule || drafted.value.problems.length > 0) return null
  const fields = { kind: habit.kind, rule: habit.rule, target: habit.target ?? null, minimalTarget: habit.minimalTarget ?? null, schedule: habit.schedule }
  if (Number.isNaN(fields.target) || Number.isNaN(fields.minimalTarget)) return null
  if (fields.schedule.type === 'weekdays' && fields.schedule.days.length === 0) return null
  return (habitTargetProblem({ ...fields, unit: null }) ?? ruleProblem(fields)) ? null : fields
})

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

    <HabitRuleFields
      v-model="state.rule"
      :kind="state.kind"
      :ruled="ruled"
      :foreign="foreign !== null"
    />

    <div
      v-if="counted"
      class="grid gap-5 sm:grid-cols-3"
    >
      <UFormField
        name="target"
        :label="state.kind === 'limit' ? (weekly ? t('habits.rule.limitWeek') : t('habits.form.limit')) : weekly ? t('habits.rule.targetWeek') : t('habits.form.target')"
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
        :required="ruleUnit === null"
        :help="ruleUnit === null ? undefined : t('habits.rule.unitFromRule')"
      >
        <UInput
          v-if="ruleUnit !== null"
          :model-value="ruleUnit"
          disabled
          class="w-full"
        />
        <UInput
          v-else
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

    <HabitRulePreview :habit="tried" />

    <p
      v-if="weekly"
      class="text-sm text-muted"
    >
      {{ t('habits.rule.onceAWeek') }}
    </p>
    <UFormField
      v-else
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
      v-if="!weekly && state.scheduleType === 'weekdays'"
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
      v-if="!weekly && state.scheduleType === 'timesPerWeek'"
      name="times"
      :label="t('habits.form.times')"
    >
      <USelect
        v-model="state.times"
        :items="timesItems"
        class="w-full sm:w-64"
      />
    </UFormField>

    <p
      v-if="atMost"
      class="text-sm text-muted"
    >
      {{ t('habits.rule.noReminder') }}
    </p>
    <UFormField
      v-else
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
