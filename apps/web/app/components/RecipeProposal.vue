<script setup lang="ts">
import { type ProposedRecipe, kitchenName } from '@baseline/shared'

/**
 * A recipe nobody has saved yet, without its name: how long it takes and what a portion has, then
 * what goes in, with what is on offer, and what to do.
 */
const props = defineProps<{
  recipe: Pick<ProposedRecipe, 'ingredients' | 'steps' | 'minutes' | 'servings' | 'portion'>
  /** Shows only the first lines, to choose by. */
  folded?: boolean
}>()

const { t } = useI18n()
const { amountText, timeText } = useKitchenText()

const line = computed(() => {
  const { minutes, servings } = props.recipe
  return [minutes === null ? null : timeText(minutes), t('recipes.portions', { n: servings }, servings)].filter(Boolean).join(' · ')
})
const portion = computed(() => {
  const { kcal, proteinG, fatG, carbsG } = props.recipe.portion
  return t('nutrition.add.portion', { kcal: formatDecimal(kcal, 0), protein: formatDecimal(proteinG, 0), fat: formatDecimal(fatG, 0), carbs: formatDecimal(carbsG, 0) })
})
</script>

<template>
  <div class="grid gap-4">
    <div>
      <p class="text-sm text-muted tabular-nums">
        {{ line }}
      </p>
      <p class="text-sm text-muted tabular-nums">
        {{ t('recipes.portion') }} {{ portion }}
      </p>
      <slot />
    </div>
    <template v-if="!folded">
      <div>
        <h4 class="text-sm font-medium text-highlighted">
          {{ t('recipes.ingredients') }}
        </h4>
        <ul class="mt-1 grid gap-1">
          <li
            v-for="(ingredient, index) in recipe.ingredients"
            :key="index"
          >
            <div class="flex flex-wrap justify-between gap-x-3">
              <span class="text-default">{{ kitchenName(ingredient.name) }}</span>
              <span class="text-sm text-muted tabular-nums">{{ amountText(ingredient) }}</span>
            </div>
            <OfferMatches
              :name="ingredient.name"
              class="mt-1"
            />
          </li>
        </ul>
      </div>
      <div v-if="recipe.steps.length > 0">
        <h4 class="text-sm font-medium text-highlighted">
          {{ t('recipes.steps') }}
        </h4>
        <ol class="mt-1 grid list-decimal gap-1 pl-5">
          <li
            v-for="(step, index) in recipe.steps"
            :key="index"
          >
            {{ step.text }}
          </li>
        </ol>
      </div>
    </template>
  </div>
</template>
