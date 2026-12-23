<script setup lang="ts">
import type { FoodScore, ScoreReason } from '@baseline/shared'

/** What raises a score and what lowers it, and what in the food only a factory uses: in words. */
const props = defineProps<{
  score: FoodScore
  /** The words are said of a dish, not of a product. */
  dish?: boolean
}>()

const { t } = useI18n()

/** Said of a dish, these two end differently. */
const OF_DISH: readonly ScoreReason[] = ['simple', 'processed']
const word = (reason: ScoreReason) => (props.dish && OF_DISH.includes(reason) ? t(`dishScore.reasons.${reason}`) : t(`foodScore.reasons.${reason}`))

const reasons = computed(() =>
  (['raises', 'lowers'] as const)
    .map(sign => ({ sign, words: props.score[sign].map(word).join(', ') }))
    .filter(({ words }) => words !== '')
)

/** The names come in small letters: an E number has a large one. */
const industrial = computed(() => props.score.industrial.join(', ').replace(/\be(?= ?\d{3})/g, 'E'))
</script>

<template>
  <div
    v-if="reasons.length > 0 || score.industrial.length > 0 || $slots.default"
    class="grid gap-1 text-sm"
  >
    <p
      v-for="{ sign, words } in reasons"
      :key="sign"
    >
      <span class="text-muted">{{ t(`foodScore.${sign}`) }}</span>
      {{ words }}
    </p>
    <slot />
    <p v-if="score.industrial.length > 0">
      <span class="text-muted">{{ t('foodScore.industrial') }}</span>
      {{ industrial }}
    </p>
  </div>
</template>
