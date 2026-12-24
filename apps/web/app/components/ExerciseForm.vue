<script setup lang="ts">
import { EQUIPMENT, type Exercise, type ExerciseInput, MUSCLES, type Muscle, type MusclePart, OWN_EXERCISE_CATEGORIES, TRACKING, exerciseKind, partsOfMuscle, partsWithin, stepLines, youtubeLink } from '@baseline/shared'
import type { FormError, FormErrorEvent } from '@nuxt/ui'

/**
 * One of the person's own exercises: for the machine at their gym that no catalogue knows. How it
 * is done can be shown and written down too, and none of that has to be.
 */
const props = defineProps<{
  exercise?: Exercise | null
  /** What the name starts with, for example what was typed into the search. */
  suggestedName?: string
  /** Opened to say how it is done: the form starts there. What the exercise is was said before. */
  describing?: boolean
  submitLabel: string
  loading?: boolean
}>()

const emit = defineEmits<{ submit: [exercise: ExerciseInput], cancel: [] }>()

const { t } = useI18n()

const state = reactive({
  name: props.exercise?.name ?? props.suggestedName ?? '',
  category: (OWN_EXERCISE_CATEGORIES.find(value => value === props.exercise?.category) ?? 'strength') as (typeof OWN_EXERCISE_CATEGORIES)[number],
  equipment: props.exercise?.equipment ?? 'machine',
  tracking: props.exercise?.tracking ?? 'weight_reps',
  primary: (props.exercise?.primaryMuscles[0] ?? 'chest') as Muscle,
  secondary: [...(props.exercise?.secondaryMuscles ?? [])] as Muscle[],
  parts: [...(props.exercise?.muscleParts ?? [])] as MusclePart[],
  // An exercise the device kept before there were these three has none of them.
  pictureId: props.exercise?.pictureId ?? null,
  steps: (props.exercise?.steps ?? []).join('\n'),
  film: props.exercise?.filmUrl ?? ''
})
/** The photograph is on its way: saved now, the exercise would be left without it. */
const sending = ref(false)

const description = useTemplateRef('description')
onMounted(() => {
  if (props.describing) description.value?.scrollIntoView()
})

const categoryItems = computed(() => OWN_EXERCISE_CATEGORIES.map(value => ({ label: t(`training.kind.${exerciseKind({ name: '', category: value, equipment: 'other' })}`), value })))
const equipmentItems = computed(() => EQUIPMENT.map(value => ({ label: t(`equipment.${value}`), value })))
const trackingItems = computed(() => TRACKING.map(value => ({ label: t(`training.tracking.${value}`), value })))
const muscleItems = computed(() => MUSCLES.map(value => ({ label: t(`muscles.${value}`), value })))
const others = computed(() => MUSCLES.filter(muscle => muscle !== state.primary))

function toggleSecondary(muscle: Muscle) {
  state.secondary = state.secondary.includes(muscle) ? state.secondary.filter(other => other !== muscle) : [...state.secondary, muscle]
}

const working = computed(() => [state.primary, ...state.secondary.filter(muscle => muscle !== state.primary)])
/** Only of the muscles chosen above. One chosen and then hidden with its muscle is not sent. */
const parts = computed(() => working.value.flatMap(partsOfMuscle))

function togglePart(part: MusclePart) {
  state.parts = state.parts.includes(part) ? state.parts.filter(other => other !== part) : [...state.parts, part]
}

function validate(): FormError[] {
  const errors: FormError[] = []
  if (state.name.trim() === '') errors.push({ name: 'name', message: t('training.exerciseForm.nameRequired') })
  const problem = stepsProblem(stepLines(state.steps))
  if (problem) errors.push({ name: 'steps', message: t(problem.key, { n: problem.n }) })
  if (state.film.trim() !== '' && !youtubeLink(state.film)) errors.push({ name: 'film', message: t('training.exerciseForm.filmWrong') })
  return errors
}

/** The form is longer than a phone: a field that needs a change may be out of sight. */
function showProblem({ errors }: FormErrorEvent) {
  document.getElementById(errors[0]?.id ?? '')?.focus()
}

function onSubmit() {
  if (sending.value || validate().length > 0) return
  emit('submit', {
    name: state.name.trim(),
    category: state.category,
    equipment: state.equipment,
    tracking: state.tracking,
    primaryMuscles: [state.primary],
    secondaryMuscles: state.secondary.filter(muscle => muscle !== state.primary),
    muscleParts: partsWithin(state.parts, working.value),
    pictureId: state.pictureId,
    steps: stepLines(state.steps),
    filmUrl: youtubeLink(state.film)
  })
}
</script>

<template>
  <!-- Not locked while it is checked, which takes no time: a locked field could not get the cursor. -->
  <UForm
    :state="state"
    :validate="validate"
    :loading-auto="false"
    class="grid gap-5"
    @submit="onSubmit"
    @error="showProblem"
  >
    <UFormField
      name="name"
      :label="t('training.exerciseForm.name')"
      required
    >
      <UInput
        v-model="state.name"
        maxlength="80"
        class="w-full"
      />
    </UFormField>

    <UFormField
      name="category"
      :label="t('training.kind.label')"
      :help="state.category === 'stretching' ? t('training.exerciseForm.rollingHelp') : undefined"
    >
      <USelect
        v-model="state.category"
        :items="categoryItems"
        class="w-full"
      />
    </UFormField>

    <div class="grid gap-5 sm:grid-cols-2">
      <UFormField
        name="equipment"
        :label="t('training.exerciseForm.equipment')"
      >
        <USelect
          v-model="state.equipment"
          :items="equipmentItems"
          class="w-full"
        />
      </UFormField>
      <UFormField
        name="tracking"
        :label="t('training.exerciseForm.tracking')"
        :help="exercise ? t('training.exerciseForm.trackingLocked') : undefined"
      >
        <USelect
          v-model="state.tracking"
          :items="trackingItems"
          :disabled="!!exercise"
          class="w-full"
        />
      </UFormField>
    </div>

    <UFormField
      name="primary"
      :label="t('training.exerciseForm.primary')"
    >
      <USelect
        v-model="state.primary"
        :items="muscleItems"
        class="w-full"
      />
    </UFormField>

    <UFormField
      name="secondary"
      :label="t('training.exerciseForm.secondary')"
      :help="t('training.exerciseForm.secondaryHelp')"
    >
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="muscle in others"
          :key="muscle"
          type="button"
          class="rounded-full border px-3 py-1.5 text-sm transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
          :class="state.secondary.includes(muscle) ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
          :aria-pressed="state.secondary.includes(muscle)"
          @click="toggleSecondary(muscle)"
        >
          {{ t(`muscles.${muscle}`) }}
        </button>
      </div>
    </UFormField>

    <UFormField
      v-if="parts.length > 0"
      name="parts"
      :label="t('training.exerciseForm.parts')"
      :hint="t('common.optional')"
      :help="t('training.exerciseForm.partsHelp')"
    >
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="part in parts"
          :key="part"
          type="button"
          class="rounded-full border px-3 py-1.5 text-sm transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
          :class="state.parts.includes(part) ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
          :aria-pressed="state.parts.includes(part)"
          @click="togglePart(part)"
        >
          {{ t(`muscleParts.${part}`) }}
        </button>
      </div>
    </UFormField>

    <div
      ref="description"
      class="grid gap-5"
    >
      <UFormField
        name="photo"
        :label="t('training.exerciseForm.photo')"
        :hint="t('common.optional')"
      >
        <PicturePicker
          v-model="state.pictureId"
          v-model:sending="sending"
          :what="state.name.trim() || t('training.picker.ownTitle')"
        />
      </UFormField>

      <UFormField
        name="steps"
        :label="t('training.exerciseForm.steps')"
        :hint="t('common.optional')"
        :help="t('training.exerciseForm.stepsHelp')"
      >
        <UTextarea
          v-model="state.steps"
          :rows="3"
          autoresize
          :placeholder="t('training.exerciseForm.stepsPlaceholder')"
          class="w-full"
        />
      </UFormField>

      <UFormField
        name="film"
        :label="t('training.exerciseForm.film')"
        :hint="t('common.optional')"
        :help="t('training.exerciseForm.filmHelp')"
      >
        <UInput
          v-model="state.film"
          inputmode="url"
          autocomplete="off"
          class="w-full"
        />
      </UFormField>
    </div>

    <div class="flex justify-end gap-2">
      <UButton
        :label="t('common.cancel')"
        color="neutral"
        variant="ghost"
        @click="emit('cancel')"
      />
      <UButton
        type="submit"
        :label="submitLabel"
        :loading="loading"
        :disabled="sending"
      />
    </div>
  </UForm>
</template>
