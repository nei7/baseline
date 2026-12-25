<script setup lang="ts">
import { type RecipeIngredient, kitchenName, scaleAmount } from '@baseline/shared'

/** The ingredients of a recipe for a number of portions; with `checkable`, to tick off while getting them out. */
const props = defineProps<{ ingredients: RecipeIngredient[], factor: number, checkable?: boolean }>()
const checked = defineModel<number[]>('checked', { default: () => [] })

const { amountText } = useKitchenText()
const products = useProductsStore()

// One that a shop sells leads to its page.
watch(() => props.ingredients, all => void products.askFoods(all.map(({ foodId }) => foodId)), { immediate: true })

const rows = computed(() => props.ingredients.map(ingredient => ({ name: kitchenName(ingredient.name), food: ingredient.name, foodId: ingredient.foodId, amount: amountText(scaleAmount(ingredient, props.factor)) })))

function toggle(index: number, on: boolean) {
  checked.value = on ? [...checked.value, index] : checked.value.filter(other => other !== index)
}
</script>

<template>
  <ul class="divide-y divide-default">
    <li
      v-for="(row, index) in rows"
      :key="index"
      class="py-2.5"
    >
      <UCheckbox
        v-if="checkable"
        :model-value="checked.includes(index)"
        :label="row.name"
        :description="row.amount"
        size="xl"
        @update:model-value="toggle(index, $event === true)"
      />
      <template v-else>
        <div class="flex items-baseline justify-between gap-3">
          <span class="min-w-0 text-default">{{ row.name }}</span>
          <span class="shrink-0 text-right text-sm text-muted tabular-nums">{{ row.amount }}</span>
        </div>
        <OfferMatches
          :name="row.food"
          :food-id="row.foodId"
          class="mt-1"
        />
      </template>
    </li>
  </ul>
</template>
