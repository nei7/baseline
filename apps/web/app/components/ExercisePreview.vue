<script setup lang="ts">
import type { Exercise } from '@baseline/shared'

/**
 * How an exercise is done and which muscles it works, over a workout: a look between two sets, not
 * another screen. What was typed stays as it was, and the rest goes on in sight.
 */
const props = defineProps<{ exercise: Exercise }>()
const open = defineModel<boolean>('open', { required: true })

const { t } = useI18n()
const phone = useMediaQuery('(max-width: 639px)')
const { running, remaining } = useRestTimer()

const description = computed(() => `${mainPlaces(props.exercise).map(place => t(placeKey(place))).join(', ')} · ${t(`equipment.${props.exercise.equipment}`)}`)

/** Both parts are cards on the page of the exercise. The window is one already. */
const plain = { root: 'rounded-none ring-0', body: 'p-0 sm:p-0' }
</script>

<template>
  <UModal
    v-model:open="open"
    :title="exerciseName(exercise)"
    :description="description"
    :fullscreen="phone"
  >
    <template #body>
      <div class="grid gap-8">
        <ExerciseGuide
          :exercise="exercise"
          :ui="plain"
        />
        <ExerciseMuscles
          :exercise="exercise"
          :ui="plain"
        />
      </div>
    </template>
    <template
      v-if="running"
      #footer
    >
      <p
        role="timer"
        :aria-label="t('training.rest.label')"
        class="flex flex-1 items-baseline justify-between text-muted"
      >
        {{ t('training.rest.label') }}
        <span class="text-2xl leading-tight font-semibold text-highlighted tabular-nums">{{ formatClock(remaining) }}</span>
      </p>
    </template>
  </UModal>
</template>
