<script setup lang="ts">
import { PLAN_SCORE_SOURCES, type PlanScore, kitchenName } from '@baseline/shared'

/** How good a meal plan is for health: the score, what raises and lowers it, what it was counted without and how. It is of the plan, never of who eats it. */
const props = defineProps<{
  /** null: too little is known of what is in it. */
  score: PlanScore | null
}>()

const { t } = useI18n()

const names = (all: string[]) => [...new Set(all.map(kitchenName))].join('; ')
const reasons = computed(() => (['raisedBy', 'loweredBy'] as const).map(sign => ({ sign, words: names(props.score?.[sign] ?? []) })).filter(({ words }) => words !== ''))
const HOW = ['body', 'ours', 'scale', 'sure', 'whole'] as const
</script>

<template>
  <div>
    <template v-if="score">
      <ScoreLine
        :score="{ value: score.value, basis: score.estimated ? 'estimated' : 'counted' }"
        bandless
      />
      <div class="mt-2 grid gap-1 text-sm">
        <p
          v-for="{ sign, words } in reasons"
          :key="sign"
        >
          <span class="text-muted">{{ t(`mealPlans.score.${sign}`) }}</span>
          {{ words }}
        </p>
      </div>
      <p
        v-if="score.leftOut.length > 0"
        class="mt-2 text-sm text-muted"
      >
        {{ t('mealPlans.score.leftOut', { names: names(score.leftOut) }) }}
      </p>
      <p
        v-else-if="score.estimated"
        class="mt-2 text-sm text-muted"
      >
        {{ t('mealPlans.score.estimated') }}
      </p>
    </template>
    <p
      v-else
      class="text-sm text-muted"
    >
      {{ t('mealPlans.score.none') }}
    </p>
    <details class="mt-2 text-sm text-muted">
      <summary class="cursor-pointer">
        {{ t('foodScore.how') }}
      </summary>
      <div class="mt-2 grid gap-2">
        <p
          v-for="part in HOW"
          :key="part"
        >
          {{ t(`mealPlans.score.how.${part}`) }}
        </p>
        <ul class="grid gap-1">
          <li
            v-for="source in PLAN_SCORE_SOURCES"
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
  </div>
</template>
