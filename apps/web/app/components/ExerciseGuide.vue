<script setup lang="ts">
import { EXERCISE_DRAWINGS, type Exercise, exerciseFilmSearch, exerciseGuide } from '@baseline/shared'

/** How an exercise of the catalogue is done: drawings, steps, and a way to a film. All but the film works offline. */
const props = defineProps<{ exercise: Exercise }>()
const { t } = useI18n()

const guide = computed(() => exerciseGuide(props.exercise.sourceKey))
const pictures = computed(() => {
  const names = guide.value?.pictures ?? []
  return names.map((name, at) => ({
    src: `/exercises/${name}.webp`,
    caption: names.length === 1 ? t('training.guide.hold') : at === 0 ? t('training.guide.start') : t('training.guide.end')
  }))
})
</script>

<template>
  <UCard>
    <h2 class="font-medium text-highlighted">
      {{ t('training.guide.title') }}
    </h2>
    <div
      v-if="pictures.length > 0"
      class="mt-3 flex justify-center gap-4"
    >
      <figure
        v-for="picture in pictures"
        :key="picture.src"
        class="w-full max-w-64 min-w-0"
      >
        <!-- Black lines on nothing: turned white where the background is dark. -->
        <img
          :src="picture.src"
          :alt="`${exerciseName(exercise)}: ${picture.caption}`"
          width="440"
          height="440"
          class="h-auto w-full dark:invert"
        >
        <figcaption class="mt-1 text-center text-sm text-muted">
          {{ picture.caption }}
        </figcaption>
      </figure>
    </div>
    <ol
      v-if="guide"
      class="mt-4 grid list-decimal gap-2 pl-5 text-default"
    >
      <li
        v-for="step in guide.steps.pl"
        :key="step"
      >
        {{ step }}
      </li>
    </ol>
    <p
      v-else
      class="mt-2 text-sm text-muted"
    >
      {{ t('training.guide.none') }}
    </p>
    <UButton
      :to="exerciseFilmSearch(exercise.name)"
      target="_blank"
      rel="noopener noreferrer"
      :label="t('training.guide.film')"
      icon="i-lucide-external-link"
      color="neutral"
      variant="outline"
      class="mt-4"
    />
    <p
      v-if="pictures.length > 0"
      class="mt-4 text-xs text-muted"
    >
      {{ t('training.guide.drawings') }}
      <template
        v-for="(link, at) in [...EXERCISE_DRAWINGS.authors, EXERCISE_DRAWINGS.license]"
        :key="link.url"
      >
        <template v-if="at > 0">
          ·
        </template>
        <a
          :href="link.url"
          target="_blank"
          rel="noopener noreferrer"
          class="underline decoration-1 underline-offset-2"
        >{{ link.name }}</a>
      </template>
    </p>
  </UCard>
</template>
