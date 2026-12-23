<script setup lang="ts">
import { BARRETT_2024, FOOD_SCORE_EVIDENCE, MONTEIRO_2019 } from '@baseline/shared'

/** How the score is counted, what in it is ours, how sure it is and where it is from: folded until somebody asks. */
defineProps<{
  /** Of a dish: what is counted is what its ingredients have together. */
  dish?: boolean
}>()

const { t } = useI18n()

const sources = [BARRETT_2024, MONTEIRO_2019]
</script>

<template>
  <details class="text-sm text-muted">
    <summary class="cursor-pointer">
      {{ t('foodScore.how') }}
    </summary>
    <div class="mt-2 grid gap-2">
      <p>{{ dish ? t('dishScore.howBody') : t('foodScore.howBody') }}</p>
      <p>{{ t('foodScore.howBands') }}</p>
      <p>{{ dish ? t('dishScore.howOurs') : t('foodScore.howOurs') }}</p>
      <p v-if="dish">
        {{ t('dishScore.howNames') }}
      </p>
      <p>
        <EvidenceBadge :grade="FOOD_SCORE_EVIDENCE" />
        {{ t('foodScore.howSure') }}
      </p>
      <p>{{ dish ? t('dishScore.howWhole') : t('foodScore.howWhole') }}</p>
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
