<script setup lang="ts">
import { BODY_SIDES, type BodySide, type Exercise, MUSCLE_SIDES, PART_SIDES, PELLAND_2026, REMMERT_2026, VIGOTSKY_2018, musclesAtWork, partsAtWork } from '@baseline/shared'

/**
 * Which muscles an exercise uses and how much: on a drawing of the body, and as a list that says the
 * same in words. There are two degrees, the ones the sets of a week are counted with. Percentages
 * would look more exact, but nobody has measured them for these exercises.
 */
const props = defineProps<{ exercise: Exercise }>()
const { t } = useI18n()

const stretch = computed(() => props.exercise.category === 'stretching')
const muscles = computed(() => musclesAtWork(props.exercise).map(row => ({ ...row, parts: partsAtWork(props.exercise, row.muscle) })))
const sources = [VIGOTSKY_2018, PELLAND_2026, REMMERT_2026]

/** A file says only where the ink is, so it is a mask over a colour. */
const layer = (name: string, side: BodySide, color: string, opacity = 1) => {
  const mask = `url(/muscles/${name}-${side}.webp) center / contain no-repeat`
  return { mask, WebkitMask: mask, background: color, opacity }
}
/** A muscle that helps is paler, yet still clearly coloured. */
const strength = (share: number) => (share === 1 ? 1 : 0.45)
/** The rest of a muscle whose parts are drawn over it: there, and clearly behind them. */
const REST = 0.3

/** What is drawn on one side of the body: the muscles, then the parts an exercise loads most. */
const layersOf = (side: BodySide) => muscles.value.flatMap(({ muscle, share, parts }) => [
  ...(MUSCLE_SIDES[muscle].includes(side) ? [{ name: muscle, opacity: strength(share) * (parts.length > 0 ? REST : 1) }] : []),
  ...parts.filter(part => PART_SIDES[part].includes(side)).map(part => ({ name: part, opacity: strength(share) }))
])
</script>

<template>
  <UCard
    v-if="muscles.length > 0"
    as="section"
    aria-labelledby="muscles-title"
  >
    <h2
      id="muscles-title"
      class="font-medium text-highlighted"
    >
      {{ stretch ? t('training.muscleMap.stretchTitle') : t('training.muscleMap.title') }}
    </h2>
    <div class="mt-4 grid items-center gap-6 sm:grid-cols-2">
      <!-- The list says the same, so the drawing is not read out. -->
      <div
        class="flex justify-center gap-6"
        aria-hidden="true"
      >
        <div
          v-for="side in BODY_SIDES"
          :key="side"
          class="w-32"
        >
          <div class="relative aspect-[25/44]">
            <div
              class="absolute inset-0"
              :style="layer('body', side, 'var(--ui-bg-accented)')"
            />
            <div
              v-for="{ name, opacity } in layersOf(side)"
              :key="name"
              class="absolute inset-0"
              :style="layer(name, side, areaColor('strength'), opacity)"
            />
          </div>
          <p class="mt-1 text-center text-sm text-muted">
            {{ t(`training.muscleMap.${side}`) }}
          </p>
        </div>
      </div>
      <ul class="grid gap-3">
        <li
          v-for="{ muscle, share, parts } in muscles"
          :key="muscle"
          class="text-sm"
        >
          <span class="flex justify-between gap-3">
            <span class="text-default">{{ t(`muscles.${muscle}`) }}</span>
            <span class="text-muted">{{ share === 1 ? t('training.muscleMap.main') : stretch ? t('training.muscleMap.also') : t('training.muscleMap.helps') }}</span>
          </span>
          <span
            v-if="parts.length > 0"
            class="block text-muted"
          >{{ parts.map(part => t(`muscleParts.${part}`)).join(', ') }}</span>
          <span class="mt-1 block h-2 rounded-full bg-elevated">
            <span
              class="block h-full rounded-full"
              :style="{ width: `${share * 100}%`, background: areaColor('strength'), opacity: strength(share) }"
            />
          </span>
        </li>
      </ul>
    </div>
    <p
      v-if="muscles.some(({ parts }) => parts.length > 0)"
      class="mt-4 text-sm text-muted"
    >
      {{ t('training.muscleMap.parts') }}
    </p>
    <template v-if="!stretch">
      <p class="mt-4 text-sm text-muted">
        {{ t('training.muscleMap.note') }}
      </p>
      <details class="mt-3 text-sm text-muted">
        <summary class="cursor-pointer">
          {{ t('training.muscleMap.evidence') }}
        </summary>
        <div class="mt-2 grid gap-2">
          <p>{{ t('training.muscleMap.evidenceSignal') }}</p>
          <p>{{ t('training.muscleMap.evidenceHalf') }}</p>
          <ul class="grid gap-1">
            <li
              v-for="source in sources"
              :key="source.url"
            >
              <a
                :href="source.url"
                target="_blank"
                rel="noopener noreferrer"
                class="underline decoration-1 underline-offset-2"
              >{{ source.citation }}</a>
            </li>
          </ul>
        </div>
      </details>
    </template>
  </UCard>
</template>
