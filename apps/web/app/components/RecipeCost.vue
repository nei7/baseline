<script setup lang="ts">
import { type RecipeIngredient, recipeCost, scaleAmount } from '@baseline/shared'

/** What the ingredients that go into a dish cost in the shops a person goes to, each at its lowest price. */
const props = defineProps<{ ingredients: RecipeIngredient[], factor: number, portions: number }>()

const { t } = useI18n()
const prices = usePricesStore()

const cost = useCost(
  () => props.ingredients.map(({ name }) => name),
  () => recipeCost(
    props.ingredients.map(ingredient => ({ name: ingredient.name, ...scaleAmount(ingredient, props.factor) })),
    props.portions,
    prices.chains,
    prices.find
  )
)
</script>

<template>
  <div
    v-if="prices.chains.length > 0"
    class="grid gap-0.5 text-sm tabular-nums"
  >
    <p
      v-if="!cost"
      class="text-muted"
    >
      {{ t('costs.counting') }}
    </p>
    <template v-else-if="cost.priced > 0">
      <p class="text-default">
        {{ t('costs.recipe', { price: t('costs.about', { price: formatPrice(cost.gr) }), portion: formatPrice(cost.perServingGr) }) }}
      </p>
      <p class="text-muted">
        {{ [t('costs.recipePriced', { n: cost.priced, all: cost.bought }), cost.onOffer > 0 ? t('costs.recipeOnOffer', { n: cost.onOffer }) : null].filter(Boolean).join(' · ') }}
      </p>
    </template>
    <p
      v-else
      class="text-muted"
    >
      {{ t('costs.recipeNone') }}
    </p>
  </div>
</template>
