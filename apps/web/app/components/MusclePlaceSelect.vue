<script setup lang="ts">
import { MUSCLE_PLACES, type MusclePlace } from '@baseline/shared'

/** What part of the body to look for: a group of muscles, one muscle, or a part of it, one under the other. */
const place = defineModel<MusclePlace | null>({ required: true })

const { t } = useI18n()

const INDENT = ['font-medium', 'ps-6', 'ps-10']
const items = computed(() => [
  { label: t('training.picker.allMuscles'), value: 'all' as const },
  ...MUSCLE_PLACES.map(({ place: value, depth }) => ({ label: t(placeKey(value)), value, class: INDENT[depth] }))
])
const chosen = computed({
  get: () => place.value ?? 'all',
  set: (value: MusclePlace | 'all') => {
    place.value = value === 'all' ? null : value
  }
})
</script>

<template>
  <USelect
    v-model="chosen"
    :items="items"
    :aria-label="t('training.picker.muscle')"
  />
</template>
