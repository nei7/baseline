<script setup lang="ts">
import { EXERCISE_DRAWINGS, type Exercise, exerciseFilmSearch, exerciseGuide } from '@baseline/shared'

/**
 * How an exercise is done: drawings and steps for one of the catalogue, the person's own photograph
 * and steps for one of theirs, and a way to a film. All but the film works offline, a photograph
 * once it was seen.
 */
const props = defineProps<{
  exercise: Exercise
  /** The person can describe it from here. */
  editable?: boolean
}>()
const emit = defineEmits<{ describe: [] }>()
const { t } = useI18n()

const guide = computed(() => exerciseGuide(props.exercise.sourceKey))
// An exercise the device kept before there were steps, films and photographs lacks all three.
const steps = computed(() => guide.value?.steps.pl ?? props.exercise.steps ?? [])
const photos = computed(() => (props.exercise.pictureId ? [photoPath(props.exercise.pictureId)] : []))
const { src: photo, onError: photoFailed } = usePicture(photos)
const described = computed(() => steps.value.length > 0 || photos.value.length > 0 || !!props.exercise.filmUrl)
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
    <img
      v-if="photo"
      :key="photo"
      :src="photo"
      :alt="t('training.guide.photoOf', { name: exerciseName(exercise) })"
      class="mx-auto mt-3 max-h-112 rounded-lg"
      @error="photoFailed"
    >
    <p
      v-else-if="photos.length > 0"
      class="mt-2 text-sm text-muted"
    >
      {{ t('training.guide.photoMissing') }}
    </p>
    <ol
      v-if="steps.length > 0"
      class="mt-4 grid list-decimal gap-2 pl-5 text-default"
    >
      <li
        v-for="(step, at) in steps"
        :key="at"
        class="wrap-anywhere"
      >
        {{ step }}
      </li>
    </ol>
    <p
      v-if="!described"
      class="mt-2 text-sm text-muted"
    >
      {{ exercise.custom ? t('training.guide.ownNone') : t('training.guide.none') }}
      <template v-if="editable">
        {{ t('training.guide.ownCan') }}
      </template>
    </p>
    <div class="mt-4 flex flex-wrap gap-2">
      <UButton
        v-if="editable && !described"
        :label="t('training.guide.addOwn')"
        icon="i-lucide-pencil"
        @click="emit('describe')"
      />
      <UButton
        :to="exercise.filmUrl ?? exerciseFilmSearch(exercise.name)"
        target="_blank"
        rel="noopener noreferrer"
        :label="exercise.filmUrl ? t('training.guide.ownFilm') : t('training.guide.film')"
        icon="i-lucide-external-link"
        color="neutral"
        variant="outline"
      />
    </div>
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
