<script setup lang="ts">
import { EXERCISE_KINDS, type ExerciseKind } from '@baseline/shared'

/** The kinds of exercises, one touch each. A second touch shows all of them again. */
const kind = defineModel<ExerciseKind | null>({ required: true })

const { t } = useI18n()
</script>

<template>
  <div
    class="flex flex-wrap gap-1.5"
    role="group"
    :aria-label="t('training.kind.label')"
  >
    <button
      v-for="value in EXERCISE_KINDS"
      :key="value"
      type="button"
      class="rounded-full border px-3 py-1.5 text-sm transition-colors focus-visible:outline-3 focus-visible:outline-primary/40"
      :class="kind === value ? 'border-primary bg-primary text-inverted' : 'border-default text-default hover:bg-elevated'"
      :aria-pressed="kind === value"
      @click="kind = kind === value ? null : value"
    >
      {{ t(`training.kind.${value}`) }}
    </button>
  </div>
</template>
