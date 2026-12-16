<script setup lang="ts">
import { EQUIPMENT, type Exercise, type ExerciseInput, MUSCLES, type Muscle, TRACKING } from '@baseline/shared'
import type { FormError } from '@nuxt/ui'

/** One of the person's own exercises: for the machine at their gym that no catalogue knows. */
const props = defineProps<{
  exercise?: Exercise | null
  /** What the name starts with, for example what was typed into the search. */
  suggestedName?: string
  submitLabel: string
  loading?: boolean
}>()

const emit = defineEmits<{ submit: [exercise: ExerciseInput], cancel: [] }>()

const { t } = useI18n()

const state = reactive({
  name: props.exercise?.name ?? props.suggestedName ?? '',
  equipment: props.exercise?.equipment ?? 'machine',
  tracking: props.exercise?.tracking ?? 'weight_reps',
  primary: (props.exercise?.primaryMuscles[0] ?? 'chest') as Muscle,
  secondary: [...(props.exercise?.secondaryMuscles ?? [])] as Muscle[]
})

const equipmentItems = computed(() => EQUIPMENT.map(value => ({ label: t(`equipment.${value}`), value })))
const trackingItems = computed(() => TRACKING.map(value => ({ label: t(`training.tracking.${value}`), value })))
const muscleItems = computed(() => MUSCLES.map(value => ({ label: t(`muscles.${value}`), value })))
const others = computed(() => MUSCLES.filter(muscle => muscle !== state.primary))

function toggleSecondary(muscle: Muscle) {
  state.secondary = state.secondary.includes(muscle) ? state.secondary.filter(other => other !== muscle) : [...state.secondary, muscle]
}

function validate(): FormError[] {
  return state.name.trim() === '' ? [{ name: 'name', message: t('training.exerciseForm.nameRequired') }] : []
}

function onSubmit() {
  if (validate().length > 0) return
  emit('submit', {
    name: state.name.trim(),
    equipment: state.equipment,
    tracking: state.tracking,
    primaryMuscles: [state.primary],
    secondaryMuscles: state.secondary.filter(muscle => muscle !== state.primary)
  })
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
      :label="t('training.exerciseForm.name')"
      required
    >
      <UInput
        v-model="state.name"
        maxlength="80"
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
      />
    </div>
  </UForm>
</template>
