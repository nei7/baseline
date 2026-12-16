<script setup lang="ts">
import { type Exercise, PROGRESSION_TYPES, type Program, type ProgramDay, type ProgramExercise, type ProgramInput, type ProgramTemplate, TEMPLATE_TARGET_RIR, newId } from '@baseline/shared'

/**
 * A training plan, for creating and for editing: its days, and in each day the exercises with
 * sets, a rep range, the rest and how the load grows.
 */
const props = defineProps<{
  program?: Program | null
  /** Creating from a ready-made plan: what the form starts with. */
  template?: ProgramTemplate | null
  submitLabel: string
  loading?: boolean
}>()

const emit = defineEmits<{ submit: [program: ProgramInput] }>()

const { t } = useI18n()
const store = useTrainingStore()

const REST_CHOICES = [45, 60, 90, 120, 150, 180, 240, 300]

function fromTemplate(template: ProgramTemplate): ProgramDay[] {
  const byKey = new Map(store.exercises.filter(exercise => exercise.sourceKey).map(exercise => [exercise.sourceKey, exercise]))
  return template.days.map(day => ({
    id: newId(),
    name: day.name.pl,
    weekdays: [...day.weekdays],
    exercises: day.exercises.flatMap((planned) => {
      const exercise = byKey.get(planned.exercise)
      if (!exercise) return []
      return [{
        id: newId(),
        exerciseId: exercise.id,
        supersetGroup: null,
        note: null,
        sets: planned.sets,
        repMin: planned.repMin,
        repMax: planned.repMax,
        targetRir: exercise.tracking === 'duration' ? null : TEMPLATE_TARGET_RIR,
        restSec: planned.restSec,
        progression: { type: planned.progression, incrementKg: planned.incrementKg }
      }]
    })
  }))
}

const emptyDay = (name: string): ProgramDay => ({ id: newId(), name, weekdays: [], exercises: [] })

const state = reactive({
  name: props.program?.name ?? props.template?.name.pl ?? '',
  active: props.program?.active ?? true,
  days: (props.program ? JSON.parse(JSON.stringify(props.program.days)) : props.template ? fromTemplate(props.template) : [emptyDay(t('training.programForm.dayName', { n: 1 }))]) as ProgramDay[]
})

const problem = ref<string | null>(null)

// 2026-12-14 is a Monday; the names come out in the person's language.
const weekdayNames = [1, 2, 3, 4, 5, 6, 7].map(day => ({
  day,
  short: new Intl.DateTimeFormat('pl-PL', { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 11, 13 + day))),
  long: new Intl.DateTimeFormat('pl-PL', { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 11, 13 + day)))
}))

function toggleWeekday(day: ProgramDay, weekday: number) {
  day.weekdays = day.weekdays.includes(weekday) ? day.weekdays.filter(other => other !== weekday) : [...day.weekdays, weekday].sort((a, b) => a - b)
}

const exerciseOf = (planned: ProgramExercise): Exercise | undefined => store.exerciseById.get(planned.exerciseId)
const timed = (planned: ProgramExercise) => exerciseOf(planned)?.tracking === 'duration'

function describe(planned: ProgramExercise): string {
  const range = planned.repMin === planned.repMax ? String(planned.repMin) : `${planned.repMin}–${planned.repMax}`
  const parts = [`${planned.sets} × ${range}${timed(planned) ? ' s' : ''}`]
  if (planned.restSec) parts.push(t('training.programForm.restShort', { time: formatClock(planned.restSec) }))
  if (!timed(planned) && planned.progression.type !== 'none' && planned.progression.incrementKg > 0) parts.push(`+${formatDecimal(planned.progression.incrementKg)} kg`)
  return parts.join(' · ')
}

function move<T>(list: T[], index: number, by: number) {
  const target = index + by
  if (target < 0 || target >= list.length) return
  const [item] = list.splice(index, 1)
  if (item !== undefined) list.splice(target, 0, item)
}

// ---- choosing an exercise ---------------------------------------------------------------------

const picking = ref(false)
const pickingFor = ref<ProgramDay | null>(null)

function pick(day: ProgramDay) {
  pickingFor.value = day
  picking.value = true
}

function onPicked(exercise: Exercise) {
  const isTimed = exercise.tracking === 'duration'
  pickingFor.value?.exercises.push({
    id: newId(),
    exerciseId: exercise.id,
    supersetGroup: null,
    note: null,
    sets: 3,
    repMin: isTimed ? 30 : 8,
    repMax: isTimed ? 60 : 12,
    targetRir: isTimed ? null : TEMPLATE_TARGET_RIR,
    restSec: 120,
    progression: { type: 'double', incrementKg: 2.5 }
  })
}

// ---- the numbers of one exercise --------------------------------------------------------------

const editing = ref<ProgramExercise | null>(null)
const editOpen = computed({
  get: () => editing.value !== null,
  set: (open) => {
    if (!open) closeEditor()
  }
})

const restItems = computed(() => REST_CHOICES.map(value => ({ label: formatClock(value), value })))
const progressionItems = computed(() => PROGRESSION_TYPES.map(value => ({ label: t(`training.progression.${value}`), value })))

function closeEditor() {
  const planned = editing.value
  // An upside-down range is turned the right way up rather than refused.
  if (planned && planned.repMin > planned.repMax) [planned.repMin, planned.repMax] = [planned.repMax, planned.repMin]
  editing.value = null
}

function validate(): string | null {
  if (state.name.trim() === '') return t('training.programForm.nameRequired')
  if (state.days.some(day => day.name.trim() === '')) return t('training.programForm.dayNameRequired')
  if (state.days.some(day => day.exercises.length === 0)) return t('training.programForm.dayEmpty')
  return null
}

function onSubmit() {
  problem.value = validate()
  if (problem.value) return
  emit('submit', {
    name: state.name.trim(),
    note: props.program?.note ?? null,
    active: state.active,
    templateKey: props.program?.templateKey ?? props.template?.key ?? null,
    days: state.days.map(day => ({ ...day, name: day.name.trim(), exercises: day.exercises.map(exercise => ({ ...exercise, note: exercise.note?.trim() || null })) }))
  })
}
</script>

<template>
  <form
    class="grid gap-6"
    novalidate
    @submit.prevent="onSubmit"
  >
    <UCard>
      <div class="grid gap-5">
        <UFormField
          :label="t('training.programForm.name')"
          required
        >
          <UInput
            v-model="state.name"
            maxlength="80"
            class="w-full"
          />
        </UFormField>
        <USwitch
          v-model="state.active"
          :label="t('training.programForm.active')"
          :description="t('training.programForm.activeHelp')"
        />
      </div>
    </UCard>

    <UCard
      v-for="(day, dayIndex) in state.days"
      :key="day.id"
    >
      <div class="flex items-end gap-2">
        <UFormField
          :label="t('training.programForm.day', { n: dayIndex + 1 })"
          class="min-w-0 flex-1"
        >
          <UInput
            v-model="day.name"
            maxlength="60"
            class="w-full"
          />
        </UFormField>
        <UButton
          v-if="state.days.length > 1"
          icon="i-lucide-trash-2"
          color="neutral"
          variant="ghost"
          :aria-label="t('training.programForm.removeDay', { name: day.name })"
          @click="state.days.splice(dayIndex, 1)"
        />
      </div>

      <div
        class="mt-4"
        role="group"
        :aria-label="t('training.programForm.weekdays')"
      >
        <p class="text-sm text-muted">
          {{ t('training.programForm.weekdays') }}
        </p>
        <div class="mt-2 grid max-w-md grid-cols-7 gap-1">
          <button
            v-for="weekday in weekdayNames"
            :key="weekday.day"
            type="button"
            class="h-9 rounded-md border text-xs transition-colors focus-visible:outline-3 focus-visible:outline-primary/40 sm:text-sm"
            :class="day.weekdays.includes(weekday.day) ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
            :aria-pressed="day.weekdays.includes(weekday.day)"
            :aria-label="weekday.long"
            @click="toggleWeekday(day, weekday.day)"
          >
            {{ weekday.short }}
          </button>
        </div>
      </div>

      <ul class="mt-4 divide-y divide-default">
        <li
          v-for="(planned, index) in day.exercises"
          :key="planned.id"
          class="flex items-center gap-1 py-2.5"
        >
          <button
            type="button"
            class="min-w-0 flex-1 text-left focus-visible:outline-3 focus-visible:outline-primary/40"
            :aria-label="t('training.programForm.editExercise', { name: exerciseName(exerciseOf(planned)) })"
            @click="editing = planned"
          >
            <span class="block truncate font-medium text-highlighted">{{ exerciseName(exerciseOf(planned)) }}</span>
            <span class="block truncate text-sm text-muted">{{ describe(planned) }}</span>
          </button>
          <UButton
            icon="i-lucide-arrow-up"
            color="neutral"
            variant="ghost"
            size="sm"
            :disabled="index === 0"
            :aria-label="t('training.programForm.moveUp', { name: exerciseName(exerciseOf(planned)) })"
            @click="move(day.exercises, index, -1)"
          />
          <UButton
            icon="i-lucide-arrow-down"
            color="neutral"
            variant="ghost"
            size="sm"
            :disabled="index === day.exercises.length - 1"
            :aria-label="t('training.programForm.moveDown', { name: exerciseName(exerciseOf(planned)) })"
            @click="move(day.exercises, index, 1)"
          />
          <UButton
            icon="i-lucide-x"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('training.programForm.removeExercise', { name: exerciseName(exerciseOf(planned)) })"
            @click="day.exercises.splice(index, 1)"
          />
        </li>
      </ul>

      <UButton
        :label="t('training.workout.addExercise')"
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        size="sm"
        class="mt-3"
        @click="pick(day)"
      />
    </UCard>

    <div class="flex flex-wrap items-center justify-between gap-3">
      <UButton
        v-if="state.days.length < 10"
        :label="t('training.programForm.addDay')"
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        @click="state.days.push(emptyDay(t('training.programForm.dayName', { n: state.days.length + 1 })))"
      />
      <UButton
        type="submit"
        :label="submitLabel"
        :loading="loading"
      />
    </div>
    <UAlert
      v-if="problem"
      color="warning"
      variant="subtle"
      icon="i-lucide-circle-alert"
      :title="problem"
    />

    <ExercisePicker
      v-model:open="picking"
      @select="onPicked"
    />

    <UModal
      v-model:open="editOpen"
      :title="editing ? exerciseName(exerciseOf(editing)) : ''"
      :description="t('training.programForm.editLead')"
    >
      <template #body>
        <div
          v-if="editing"
          class="grid gap-5"
        >
          <div class="grid grid-cols-3 gap-3">
            <UFormField :label="t('training.programForm.sets')">
              <NumberField
                :model-value="editing.sets"
                integer
                :min="1"
                :max="12"
                :label="t('training.programForm.sets')"
                @update:model-value="editing.sets = $event ?? 3"
              />
            </UFormField>
            <UFormField :label="timed(editing) ? t('training.programForm.secondsFrom') : t('training.programForm.repsFrom')">
              <NumberField
                :model-value="editing.repMin"
                integer
                :min="1"
                :max="600"
                :label="timed(editing) ? t('training.programForm.secondsFrom') : t('training.programForm.repsFrom')"
                @update:model-value="editing.repMin = $event ?? 1"
              />
            </UFormField>
            <UFormField :label="timed(editing) ? t('training.programForm.secondsTo') : t('training.programForm.repsTo')">
              <NumberField
                :model-value="editing.repMax"
                integer
                :min="1"
                :max="600"
                :label="timed(editing) ? t('training.programForm.secondsTo') : t('training.programForm.repsTo')"
                @update:model-value="editing.repMax = $event ?? editing.repMin"
              />
            </UFormField>
          </div>

          <div class="grid grid-cols-2 gap-3">
            <UFormField :label="t('training.programForm.rest')">
              <USelect
                :model-value="editing.restSec ?? 120"
                :items="restItems"
                class="w-full"
                @update:model-value="editing.restSec = Number($event)"
              />
            </UFormField>
            <UFormField
              v-if="!timed(editing)"
              :label="t('training.programForm.rir')"
              :help="t('training.programForm.rirHelp')"
            >
              <NumberField
                v-model="editing.targetRir"
                integer
                :max="6"
                :label="t('training.programForm.rir')"
              />
            </UFormField>
          </div>

          <div
            v-if="!timed(editing)"
            class="grid grid-cols-2 gap-3"
          >
            <UFormField :label="t('training.programForm.progression')">
              <USelect
                v-model="editing.progression.type"
                :items="progressionItems"
                class="w-full"
              />
            </UFormField>
            <UFormField :label="t('training.programForm.increment')">
              <NumberField
                :model-value="editing.progression.incrementKg"
                :max="50"
                :label="t('training.programForm.increment')"
                @update:model-value="editing.progression.incrementKg = $event ?? 0"
              />
            </UFormField>
          </div>
          <p
            v-if="!timed(editing)"
            class="text-sm text-muted"
          >
            {{ t(`training.progressionHelp.${editing.progression.type}`) }}
          </p>

          <UFormField :label="t('training.programForm.note')">
            <UInput
              :model-value="editing.note ?? ''"
              maxlength="200"
              class="w-full"
              @update:model-value="editing.note = String($event)"
            />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex w-full justify-end">
          <UButton
            :label="t('training.programForm.editDone')"
            @click="closeEditor"
          />
        </div>
      </template>
    </UModal>
  </form>
</template>
