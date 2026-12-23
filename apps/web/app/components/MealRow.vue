<script setup lang="ts">
import type { RecipeRow } from '~/utils/recipes'

/** A recipe that can be cooked of what somebody has: whose it is, how long it takes, what a portion gives, and what else it needs. */
const props = defineProps<{
  recipe: RecipeRow
  /** Empty where it goes without saying. */
  uses: string[]
  needs: string[]
}>()

const { t } = useI18n()
const { timeText } = useKitchenText()

const line = computed(() => {
  const { own, minutes, kcal, proteinG } = props.recipe
  return [own && t('mealCreator.own'), minutes && timeText(minutes), t('mealCreator.perPortion', { kcal: formatDecimal(kcal, 0), protein: formatDecimal(proteinG, 0) })].filter(Boolean).join(' · ')
})
</script>

<template>
  <li class="py-3">
    <NuxtLink
      :to="`/nutrition/recipes/${recipe.id}`"
      class="flex items-center justify-between gap-3 focus-visible:outline-3 focus-visible:outline-primary/40"
    >
      <span class="min-w-0">
        <span class="block font-medium text-highlighted">{{ recipe.name }}</span>
        <span class="block text-sm text-muted tabular-nums">{{ line }}</span>
        <ScoreLine
          v-if="recipe.score"
          :score="recipe.score"
          class="mt-0.5"
        />
      </span>
      <UIcon
        name="i-lucide-chevron-right"
        class="size-5 shrink-0 text-dimmed"
      />
    </NuxtLink>
    <MealUses
      :uses="uses"
      :needs="needs"
      class="mt-1"
    />
  </li>
</template>
