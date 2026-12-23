<script setup lang="ts">
import { type DishScore, kitchenName } from '@baseline/shared'

/**
 * How good a dish is for health, counted from what goes into it: the score, what raises and lowers
 * it, which ingredients do, and which were left out. It is of the dish, never of who eats it.
 */
const props = defineProps<{
  /** null: too little is known of what goes in. */
  score: DishScore | null
}>()

const { t } = useI18n()

/** Names of the catalogue have commas in them: "Soczewica czerwona, sucha". In a line they go as a cook says them. */
const names = (all: string[]) => [...new Set(all.map(kitchenName))].join('; ')
const ingredients = computed(() =>
  (['raisedBy', 'loweredBy'] as const)
    .map(sign => ({ sign, words: names(props.score?.[sign] ?? []) }))
    .filter(({ words }) => words !== '')
)
</script>

<template>
  <section :aria-label="t('foodScore.title')">
    <h2 class="font-medium text-highlighted">
      {{ t('foodScore.title') }}
    </h2>
    <template v-if="score">
      <ScoreLine
        :score="score"
        class="mt-2"
      />
      <ScoreReasons
        :score="score"
        dish
        class="mt-2"
      >
        <p
          v-for="{ sign, words } in ingredients"
          :key="sign"
        >
          <span class="text-muted">{{ t(`dishScore.${sign}`) }}</span>
          {{ words }}
        </p>
      </ScoreReasons>
      <p
        v-if="score.leftOut.length > 0"
        class="mt-2 text-sm text-muted"
      >
        {{ t('dishScore.leftOut', { names: names(score.leftOut) }) }}
      </p>
      <p
        v-else-if="score.basis !== 'counted'"
        class="mt-2 text-sm text-muted"
      >
        {{ t('dishScore.estimated') }}
      </p>
    </template>
    <p
      v-else
      class="mt-1 text-sm text-muted"
    >
      {{ t('dishScore.none') }}
    </p>
    <ScoreHow
      dish
      class="mt-2"
    />
  </section>
</template>
