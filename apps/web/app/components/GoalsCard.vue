<script setup lang="ts">
import type { Exercise, ProgressGoal } from '@baseline/shared'

/** Goals with a number: the way from the start to the target, and where the present pace leads. */
defineProps<{ goals: ProgressGoal[] }>()

const { t, d } = useI18n()
const toast = useToast()
const store = useProgressStore()
const training = useTrainingStore()

const when = (date: string) => d(new Date(`${date}T12:00:00Z`), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const nameOf = (goal: ProgressGoal) => (goal.kind === 'weight' ? t('progress.goals.weight') : (goal.exerciseName ?? t('progress.goals.lift')))
const signed = (value: number) => `${value > 0 ? '+' : ''}${formatDecimal(value)}`

/** Where the pace leads, in one sentence, with no promise in it. */
function outlook(goal: ProgressGoal): string {
  if (goal.reached) return t('progress.goals.reached')
  if (goal.perWeekKg === null) return t('progress.goals.tooEarly')
  if (goal.forecast === null) return t('progress.goals.noForecast', { pace: signed(goal.perWeekKg) })
  return t('progress.goals.forecast', { pace: signed(goal.perWeekKg), date: when(goal.forecast) })
}

// ---- setting one ------------------------------------------------------------------------------

const open = ref(false)
const picking = ref(false)
const saving = ref(false)
const problem = ref<string | null>(null)
const form = reactive<{ id: string | null, kind: ProgressGoal['kind'], exerciseId: string | null, exerciseName: string, targetKg: number | null }>({ id: null, kind: 'weight', exerciseId: null, exerciseName: '', targetKg: null })

function start(goal: ProgressGoal | null) {
  Object.assign(form, goal ? { id: goal.id, kind: goal.kind, exerciseId: goal.exerciseId, exerciseName: goal.exerciseName ?? '', targetKg: goal.targetKg } : { id: null, kind: 'weight', exerciseId: null, exerciseName: '', targetKg: null })
  problem.value = null
  open.value = true
  if (training.exercises.length === 0) void training.load()
}

function onPicked(exercise: Exercise) {
  form.exerciseId = exercise.id
  form.exerciseName = exerciseName(exercise)
}

async function save() {
  if (form.kind === 'lift' && form.exerciseId === null) {
    problem.value = t('progress.goals.needsLift')
    return
  }
  if (form.targetKg === null || form.targetKg <= 0) {
    problem.value = t('progress.goals.needsTarget')
    return
  }
  saving.value = true
  try {
    await store.saveGoal(form.id, { kind: form.kind, exerciseId: form.kind === 'lift' ? form.exerciseId : null, targetKg: form.targetKg })
    open.value = false
  } catch (error) {
    const issue = error instanceof ApiProblem ? error.issues[0]?.message : undefined
    problem.value = issue === 'underweight' ? t('progress.goals.underweight') : issue === 'Nothing recorded yet' ? t(`progress.goals.nothingYet.${form.kind}`) : t(problemMessageKey(error))
  } finally {
    saving.value = false
  }
}

async function remove() {
  if (!form.id) return
  try {
    await store.removeGoal(form.id)
    open.value = false
  } catch (error) {
    toast.add({ title: t(problemMessageKey(error)), color: 'error' })
  }
}
</script>

<template>
  <UCard
    as="section"
    :aria-label="t('progress.goals.title')"
  >
    <div class="flex items-center justify-between gap-3">
      <h2 class="font-medium text-highlighted">
        {{ t('progress.goals.title') }}
      </h2>
      <UButton
        :label="t('progress.goals.add')"
        icon="i-lucide-plus"
        color="neutral"
        variant="outline"
        size="sm"
        @click="start(null)"
      />
    </div>

    <p
      v-if="goals.length === 0"
      class="mt-2 text-sm text-muted"
    >
      {{ t('progress.goals.empty') }}
    </p>
    <ul
      v-else
      class="mt-3 grid gap-5"
    >
      <li
        v-for="goal in goals"
        :key="goal.id"
      >
        <div class="flex items-center justify-between gap-2">
          <p class="min-w-0 truncate text-default">
            {{ nameOf(goal) }}
          </p>
          <UButton
            icon="i-lucide-pencil"
            color="neutral"
            variant="ghost"
            size="sm"
            :aria-label="t('progress.goals.edit', { name: nameOf(goal) })"
            @click="start(goal)"
          />
        </div>
        <p class="text-2xl font-semibold text-highlighted tabular-nums">
          {{ formatDecimal(goal.currentKg, 1) }} <span class="text-base font-normal text-muted">{{ t('progress.goals.ofTarget', { target: formatDecimal(goal.targetKg, 1) }) }}</span>
        </p>
        <div
          role="meter"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="Math.round(goal.fraction * 100)"
          :aria-label="nameOf(goal)"
          class="mt-2 h-2 rounded-full bg-primary/20"
        >
          <div
            class="h-full rounded-full bg-primary transition-[width] duration-500"
            :style="{ width: `${Math.round(goal.fraction * 100)}%` }"
          />
        </div>
        <p class="mt-1.5 text-sm text-muted tabular-nums">
          {{ t('progress.goals.since', { start: formatDecimal(goal.startKg, 1), date: when(goal.startDate) }) }}
        </p>
        <p class="text-sm text-muted">
          {{ outlook(goal) }}
        </p>
      </li>
    </ul>

    <UModal
      v-model:open="open"
      :title="form.id ? t('progress.goals.editTitle') : t('progress.goals.newTitle')"
      :description="t('progress.goals.formLead')"
    >
      <template #body>
        <form
          class="grid gap-4"
          novalidate
          @submit.prevent="save"
        >
          <div
            v-if="!form.id"
            role="radiogroup"
            :aria-label="t('progress.goals.kind')"
            class="grid grid-cols-2 gap-2"
          >
            <button
              v-for="kind in (['weight', 'lift'] as const)"
              :key="kind"
              type="button"
              role="radio"
              :aria-checked="form.kind === kind"
              class="flex min-h-11 items-center justify-center rounded-md border px-3 text-sm font-medium transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
              :class="form.kind === kind ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
              @click="form.kind = kind; problem = null"
            >
              {{ t(`progress.goals.${kind}`) }}
            </button>
          </div>

          <div v-if="form.kind === 'lift'">
            <p class="text-sm text-muted">
              {{ t('progress.goals.liftLead') }}
            </p>
            <UButton
              v-if="!form.id"
              :label="form.exerciseName || t('progress.goals.chooseLift')"
              icon="i-lucide-dumbbell"
              color="neutral"
              variant="outline"
              class="mt-2"
              @click="picking = true"
            />
          </div>

          <UFormField
            :label="t('progress.goals.target')"
            class="w-40"
          >
            <NumberField
              v-model="form.targetKg"
              :max="500"
              :label="t('progress.goals.target')"
            />
          </UFormField>

          <UAlert
            v-if="problem"
            color="warning"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :title="problem"
          />

          <div class="flex flex-wrap justify-between gap-2">
            <UButton
              v-if="form.id"
              :label="t('progress.goals.remove')"
              icon="i-lucide-trash-2"
              color="error"
              variant="ghost"
              @click="remove"
            />
            <span v-else />
            <UButton
              type="submit"
              :label="t('common.save')"
              :loading="saving"
            />
          </div>
        </form>
      </template>
    </UModal>
    <ExercisePicker
      v-model:open="picking"
      @select="onPicked"
    />
  </UCard>
</template>
