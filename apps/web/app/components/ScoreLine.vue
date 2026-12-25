<script setup lang="ts">
import type { FoodScore } from '@baseline/shared'

/**
 * How good a food is for health, as a bar and in words. One hue, that of nutrition: the bar shows
 * how much, and never turns red.
 */
defineProps<{
  score: Pick<FoodScore, 'value' | 'basis'>
  /** Without the words for a single food: they are not for days of eating. */
  bandless?: boolean
}>()

const { t } = useI18n()
const { scoreText, bandText } = useProductText()

const color = areaColor('nutrition')
const track = `color-mix(in oklab, ${color} 22%, transparent)`
</script>

<template>
  <span class="flex items-center gap-2 text-sm">
    <span
      class="h-2 w-16 shrink-0 rounded-full"
      :style="{ background: track }"
      aria-hidden="true"
    >
      <span
        class="block h-full rounded-full"
        :style="{ width: `${score.value}%`, background: color }"
      />
    </span>
    <span class="min-w-0 tabular-nums">
      <span class="sr-only">{{ t('foodScore.title') }}: </span>
      <span class="font-medium text-highlighted">{{ scoreText(score) }}</span>
      <span
        v-if="!bandless"
        class="text-muted"
      > · {{ bandText(score) }}</span>
    </span>
  </span>
</template>
